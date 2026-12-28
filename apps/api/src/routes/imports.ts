import {
  Import,
  ImportList,
  ImportQuery,
  MAX_FILE_TEXT,
  NewImport,
  StatementCheck,
  StatementColumns,
  StatementFile,
  StatementLayout,
  StatementReview,
} from '@fina/contracts';
import type { CurrencyCode } from '@fina/domain';
import { and, desc, eq, gte, inArray, isNull, lte, schema, type Tx } from '@fina/db';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '../auth/plugin';
import { sortAll } from '../categories/sort';
import { FileProblem } from '../imports/problem';
import { readRows } from '../imports/read-file';
import { hideNumbers, readLayout, readLines } from '../imports/statement';
import { accountNotFound, idParams, toCurrency } from './accounts';
import { requireConsent } from './consents';

const { importBatches, moneyAccounts, transactions } = schema;

/** Room for the largest file and the rest of the request. */
const BODY_LIMIT = MAX_FILE_TEXT + 10_000;
const SAMPLE = 10;
/** Rows in one INSERT. Postgres takes 65,535 parameters at most. */
const CHUNK = 1000;

const rowsOf = ({ file, password }: z.infer<typeof StatementFile>) =>
  readRows(Buffer.from(file, 'base64'), password);

async function findAccount(tx: Tx, id: string) {
  const [account] = await tx.select().from(moneyAccounts).where(eq(moneyAccounts.id, id));
  return account;
}

/** What importing the file would do. */
async function plan(
  tx: Tx,
  rows: string[][],
  { accountId, columns, includeMatches }: z.infer<typeof StatementCheck>,
  account: { currency: CurrencyCode; openingDate: string },
) {
  const { lines, unread } = readLines(rows, columns, {
    accountId,
    currency: account.currency,
    // Today in the time zone furthest ahead, as for transactions added by hand.
    lastDay: new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10),
  });

  const imported = new Set(
    (lines.length === 0
      ? []
      : await tx
          .select({ hash: transactions.dedupeHash })
          .from(transactions)
          .where(
            inArray(
              transactions.dedupeHash,
              lines.map((l) => l.hash),
            ),
          )
    ).map((t) => t.hash),
  );
  const fresh = lines.filter((l) => !imported.has(l.hash));

  // Each transaction added by hand stands for one line at most.
  const days = fresh.map((l) => l.bookedOn).sort();
  const [from, to] = [days[0], days.at(-1)];
  const key = (t: { bookedOn: string; amountMinor: bigint }) =>
    `${t.bookedOn} ${String(t.amountMinor)}`;
  const byHand = new Map<string, number>();
  if (from !== undefined && to !== undefined) {
    const rows = await tx
      .select({ bookedOn: transactions.bookedOn, amountMinor: transactions.amountMinor })
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, accountId),
          isNull(transactions.dedupeHash),
          gte(transactions.bookedOn, from),
          lte(transactions.bookedOn, to),
        ),
      );
    for (const t of rows) byHand.set(key(t), (byHand.get(key(t)) ?? 0) + 1);
  }
  const unmatched = fresh.filter((l) => {
    const left = byHand.get(key(l)) ?? 0;
    if (left > 0) byHand.set(key(l), left - 1);
    return left === 0;
  });

  return {
    add: includeMatches ? fresh : unmatched,
    duplicates: lines.length - fresh.length,
    matches: fresh.length - unmatched.length,
    unread,
  };
}

const toBody = (b: typeof importBatches.$inferSelect): z.infer<typeof Import> => ({
  id: b.id,
  accountId: b.accountId,
  fileName: b.fileName,
  count: b.count,
  importedAt: b.createdAt.toISOString(),
});

export const importRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const preHandler = [app.requireUser, requireConsent];
  const tags = ['imports'];
  const errors = {
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    413: errorResponse,
    422: errorResponse,
  };

  app.setErrorHandler((err, _req, reply) => {
    if (!(err instanceof FileProblem)) throw err;
    return reply.code(422).send({ code: err.code, message: err.message });
  });

  app.post(
    '/imports/layout',
    {
      preHandler,
      bodyLimit: BODY_LIMIT,
      schema: {
        operationId: 'readStatementLayout',
        summary: "A statement's columns, and which is probably which",
        tags,
        body: StatementFile,
        response: { 200: StatementLayout, ...errors },
      },
    },
    async (req, reply) => {
      const rows = await rowsOf(req.body);
      return req.withUser(async (tx) => {
        const account = await findAccount(tx, req.body.accountId);
        if (!account) return reply.code(404).send(accountNotFound);
        const { columns, guess, signature } = readLayout(rows, { card: account.type === 'card' });
        if (columns.length < 3) throw new FileProblem('FILE_NOT_READ');
        // The last import into this account of a file with the same headings.
        const [last] =
          signature === null
            ? []
            : await tx
                .select({ columns: importBatches.columns })
                .from(importBatches)
                .where(
                  and(eq(importBatches.accountId, account.id), eq(importBatches.layout, signature)),
                )
                .orderBy(desc(importBatches.createdAt))
                .limit(1);
        const remembered = StatementColumns.safeParse(last?.columns);
        return { columns, guess: remembered.success ? remembered.data : guess };
      });
    },
  );

  app.post(
    '/imports/review',
    {
      preHandler,
      bodyLimit: BODY_LIMIT,
      schema: {
        operationId: 'reviewStatement',
        summary: 'What importing a statement would add and leave out. Changes nothing',
        tags,
        body: StatementCheck,
        response: { 200: StatementReview, ...errors },
      },
    },
    async (req, reply) => {
      const rows = await rowsOf(req.body);
      return req.withUser(async (tx) => {
        const account = await findAccount(tx, req.body.accountId);
        if (!account) return reply.code(404).send(accountNotFound);
        const currency = toCurrency(account.currency);
        const { openingDate } = account;
        const { add, unread, ...counts } = await plan(tx, rows, req.body, {
          currency,
          openingDate,
        });
        const total = (side: (minor: bigint) => boolean) => ({
          amountMinor: add.reduce((n, l) => (side(l.amountMinor) ? n + l.amountMinor : n), 0n),
          currency,
        });
        const days = add.map((l) => l.bookedOn).sort();
        return {
          count: add.length,
          moneyIn: total((minor) => minor > 0n),
          moneyOut: total((minor) => minor < 0n),
          from: days[0] ?? null,
          to: days.at(-1) ?? null,
          sample: add.slice(0, SAMPLE).map((l) => ({
            bookedOn: l.bookedOn,
            amount: { amountMinor: l.amountMinor, currency },
            description: l.description,
          })),
          beforeStart: add.filter((l) => l.bookedOn < openingDate).length,
          ...counts,
          unreadCount: unread.length,
          unread: unread.slice(0, SAMPLE),
        };
      });
    },
  );

  app.post(
    '/imports',
    {
      preHandler,
      bodyLimit: BODY_LIMIT,
      schema: {
        operationId: 'importStatement',
        summary: "Add a statement's transactions to an account",
        tags,
        body: NewImport,
        response: { 201: Import, ...errors, 409: errorResponse },
      },
    },
    async (req, reply) => {
      const rows = await rowsOf(req.body);
      return req.withUser(async (tx, userId) => {
        const { accountId, columns, fileName } = req.body;
        // Locked, so the same file sent twice at once is imported once.
        const [account] = await tx
          .select()
          .from(moneyAccounts)
          .where(eq(moneyAccounts.id, accountId))
          .for('update');
        if (!account) return reply.code(404).send(accountNotFound);
        const { add } = await plan(tx, rows, req.body, {
          currency: toCurrency(account.currency),
          openingDate: account.openingDate,
        });
        const [first, last] = [add[0], add.at(-1)];
        if (!first || !last) {
          return reply
            .code(409)
            .send({ code: 'NOTHING_TO_IMPORT', message: 'The file has no new transactions' });
        }
        const [batch] = await tx
          .insert(importBatches)
          .values({
            userId,
            accountId,
            fileName: hideNumbers(fileName.replaceAll('\0', '').trim()).slice(0, 100),
            count: add.length,
            layout: readLayout(rows, { card: account.type === 'card' }).signature,
            columns,
          })
          .returning();
        if (!batch) throw new Error('insert returned no row');

        // Lists show the newest first, by created_at within a day. A
        // millisecond apart, the lines keep the statement's order.
        const oldestFirst = first.bookedOn <= last.bookedOn;
        const start = Date.now() - add.length;
        const sorted = await sortAll(tx, add);
        const values = sorted.map(({ hash, ...line }, i) => ({
          userId,
          accountId,
          ...line,
          importBatchId: batch.id,
          dedupeHash: hash,
          createdAt: new Date(start + (oldestFirst ? i : add.length - i)),
        }));
        for (let i = 0; i < values.length; i += CHUNK) {
          await tx.insert(transactions).values(values.slice(i, i + CHUNK));
        }
        void reply.code(201);
        return toBody(batch);
      });
    },
  );

  app.get(
    '/imports',
    {
      preHandler,
      schema: {
        operationId: 'getImports',
        summary: 'Statements imported into an account, newest first',
        tags,
        querystring: ImportQuery,
        response: { 200: ImportList, 400: errorResponse, 401: errorResponse, 403: errorResponse },
      },
    },
    (req) =>
      req.withUser(async (tx) => {
        const batches = await tx
          .select()
          .from(importBatches)
          .where(eq(importBatches.accountId, req.query.accountId))
          .orderBy(desc(importBatches.createdAt));
        return { imports: batches.map(toBody) };
      }),
  );

  app.delete(
    '/imports/:id',
    {
      preHandler,
      schema: {
        operationId: 'undoImport',
        summary: 'Undo an import: delete it and every transaction it added',
        tags,
        params: idParams,
        response: { 204: z.null(), 401: errorResponse, 403: errorResponse, 404: errorResponse },
      },
    },
    (req, reply) =>
      req.withUser(async (tx) => {
        // Its transactions go with it.
        const deleted = await tx
          .delete(importBatches)
          .where(eq(importBatches.id, req.params.id))
          .returning({ id: importBatches.id });
        if (deleted.length === 0) {
          return reply.code(404).send({ code: 'IMPORT_NOT_FOUND', message: 'No such import' });
        }
        void reply.code(204);
        return null;
      }),
  );
  return Promise.resolve();
};
