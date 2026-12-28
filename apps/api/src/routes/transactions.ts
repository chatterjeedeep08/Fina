import {
  NewTransaction,
  Transaction,
  TransactionChange,
  TransactionPage,
  TransactionQuery,
  TRANSACTIONS_PAGE,
} from '@fina/contracts';
import { and, desc, eq, gte, lte, schema, sql, type Tx } from '@fina/db';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '../auth/plugin';
import { accountNotFound, idParams, toCurrency, wrongCurrency } from './accounts';
import { requireConsent } from './consents';

const { moneyAccounts, transactions } = schema;

type Row = typeof transactions.$inferSelect;

const notFound = { code: 'TRANSACTION_NOT_FOUND', message: 'No such transaction' };

/** Where a page ended: the columns lists are ordered by. */
const Cursor = z.tuple([z.iso.date(), z.iso.datetime(), z.uuid()]);
const toCursor = (t: Row) => [t.bookedOn, t.createdAt.toISOString(), t.id].join('_');

const withCurrency = { transaction: transactions, currency: moneyAccounts.currency };

function toBody({
  transaction: t,
  currency,
}: {
  transaction: Row;
  currency: string;
}): z.infer<typeof Transaction> {
  return {
    id: t.id,
    accountId: t.accountId,
    bookedOn: t.bookedOn,
    amount: { amountMinor: t.amountMinor, currency: toCurrency(currency) },
    description: t.description,
    notes: t.notes,
  };
}

async function readTransaction(tx: Tx, id: string) {
  const [found] = await tx
    .select(withCurrency)
    .from(transactions)
    .innerJoin(moneyAccounts, eq(moneyAccounts.id, transactions.accountId))
    .where(eq(transactions.id, id));
  return found && toBody(found);
}

/**
 * What stops a transaction from being in its account, if anything. Holds the
 * account until the end of the database transaction, so its opening date
 * cannot move past this one meanwhile.
 */
async function problemWith(
  tx: Tx,
  t: Pick<z.infer<typeof NewTransaction>, 'accountId' | 'bookedOn' | 'amount'>,
) {
  const [account] = await tx
    .select({ currency: moneyAccounts.currency, openingDate: moneyAccounts.openingDate })
    .from(moneyAccounts)
    .where(eq(moneyAccounts.id, t.accountId))
    .for('share');
  if (!account) return { status: 404, body: accountNotFound } as const;
  if (t.amount.currency !== account.currency) return { status: 400, body: wrongCurrency } as const;
  if (t.bookedOn < account.openingDate) {
    return {
      status: 409,
      body: { code: 'BEFORE_OPENING_DATE', message: 'The account starts after this date' },
    } as const;
  }
  return undefined;
}

export const transactionRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const preHandler = [app.requireUser, requireConsent];
  const tags = ['transactions'];

  app.get(
    '/transactions',
    {
      preHandler,
      schema: {
        operationId: 'getTransactions',
        summary: "The signed-in user's transactions, newest first, a page at a time",
        tags,
        querystring: TransactionQuery,
        response: {
          200: TransactionPage,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
        },
      },
    },
    async (req, reply) => {
      const { accountId, from, to, minAmount, maxAmount, search, cursor } = req.query;
      const after = cursor === undefined ? undefined : Cursor.safeParse(cursor.split('_'));
      if (after && !after.success) {
        return reply.code(400).send({ code: 'BAD_CURSOR', message: 'Not a cursor from this list' });
      }
      const t = transactions;
      return req.withUser(async (tx) => {
        const rows = await tx
          .select(withCurrency)
          .from(t)
          .innerJoin(moneyAccounts, eq(moneyAccounts.id, t.accountId))
          .where(
            and(
              accountId === undefined ? undefined : eq(t.accountId, accountId),
              from === undefined ? undefined : gte(t.bookedOn, from),
              to === undefined ? undefined : lte(t.bookedOn, to),
              minAmount === undefined
                ? undefined
                : sql`abs(${t.amountMinor}) >= ${minAmount}::bigint`,
              maxAmount === undefined
                ? undefined
                : sql`abs(${t.amountMinor}) <= ${maxAmount}::bigint`,
              // strpos, not like: % and _ are ordinary characters in a search.
              search
                ? sql`strpos(lower(${t.description} || ' ' || coalesce(${t.notes}, '')), lower(${search})) > 0`
                : undefined,
              after
                ? sql`(${t.bookedOn}, ${t.createdAt}, ${t.id}) < (${after.data[0]}::date, ${after.data[1]}::timestamptz, ${after.data[2]}::uuid)`
                : undefined,
            ),
          )
          .orderBy(desc(t.bookedOn), desc(t.createdAt), desc(t.id))
          .limit(TRANSACTIONS_PAGE + 1);
        const page = rows.slice(0, TRANSACTIONS_PAGE);
        const last = page.at(-1);
        return {
          transactions: page.map(toBody),
          nextCursor: last && rows.length > page.length ? toCursor(last.transaction) : null,
        };
      });
    },
  );

  app.get(
    '/transactions/:id',
    {
      preHandler,
      schema: {
        operationId: 'getTransaction',
        summary: 'One transaction',
        tags,
        params: idParams,
        response: { 200: Transaction, 401: errorResponse, 403: errorResponse, 404: errorResponse },
      },
    },
    (req, reply) =>
      req.withUser(
        async (tx) => (await readTransaction(tx, req.params.id)) ?? reply.code(404).send(notFound),
      ),
  );

  app.post(
    '/transactions',
    {
      preHandler,
      schema: {
        operationId: 'addTransaction',
        summary: 'Add a transaction by hand',
        tags,
        body: NewTransaction,
        response: {
          201: Transaction,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          409: errorResponse,
        },
      },
    },
    (req, reply) =>
      req.withUser(async (tx, userId) => {
        const { amount, ...rest } = req.body;
        const problem = await problemWith(tx, req.body);
        if (problem) return reply.code(problem.status).send(problem.body);
        const [added] = await tx
          .insert(transactions)
          .values({ userId, ...rest, amountMinor: amount.amountMinor })
          .returning();
        if (!added) throw new Error('insert returned no row');
        void reply.code(201);
        return toBody({ transaction: added, currency: amount.currency });
      }),
  );

  app.patch(
    '/transactions/:id',
    {
      preHandler,
      schema: {
        operationId: 'changeTransaction',
        summary: 'Change a transaction, or move it to another account',
        tags,
        params: idParams,
        body: TransactionChange,
        response: {
          200: Transaction,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
          409: errorResponse,
        },
      },
    },
    (req, reply) =>
      req.withUser(async (tx) => {
        const { id } = req.params;
        const { accountId, bookedOn, amount, description, notes } = req.body;
        // Locked, so two changes at once cannot combine into a date the account
        // does not cover.
        await tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(eq(transactions.id, id))
          .for('update');
        const before = await readTransaction(tx, id);
        if (!before) return reply.code(404).send(notFound);
        const after = {
          accountId: accountId ?? before.accountId,
          bookedOn: bookedOn ?? before.bookedOn,
          amount: amount ?? before.amount,
        };
        const problem = await problemWith(tx, after);
        if (problem) return reply.code(problem.status).send(problem.body);
        const [changed] = await tx
          .update(transactions)
          .set({
            accountId: after.accountId,
            bookedOn: after.bookedOn,
            amountMinor: after.amount.amountMinor,
            description,
            notes,
            updatedAt: sql`now()`,
          })
          .where(eq(transactions.id, id))
          .returning();
        if (!changed) throw new Error('update returned no row');
        return toBody({ transaction: changed, currency: after.amount.currency });
      }),
  );

  app.delete(
    '/transactions/:id',
    {
      preHandler,
      schema: {
        operationId: 'deleteTransaction',
        summary: 'Delete a transaction',
        tags,
        params: idParams,
        response: {
          204: z.null(),
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    (req, reply) =>
      req.withUser(async (tx) => {
        const deleted = await tx
          .delete(transactions)
          .where(eq(transactions.id, req.params.id))
          .returning({ id: transactions.id });
        if (deleted.length === 0) return reply.code(404).send(notFound);
        void reply.code(204);
        return null;
      }),
  );
  return Promise.resolve();
};
