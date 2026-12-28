import { Account, AccountChange, AccountList, NewAccount } from '@fina/contracts';
import { CURRENCY_CODES, type CurrencyCode } from '@fina/domain';
import { asc, eq, schema, sql, type Tx } from '@fina/db';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '../auth/plugin';
import { requireConsent } from './consents';

const { moneyAccounts, profiles, transactions } = schema;

export const idParams = z.object({ id: z.uuid() });

export const accountNotFound = { code: 'ACCOUNT_NOT_FOUND', message: 'No such account' };
export const wrongCurrency = {
  code: 'WRONG_CURRENCY',
  message: "Amounts must be in the account's currency",
};

export function toCurrency(value: string): CurrencyCode {
  const known = CURRENCY_CODES.find((c) => c === value);
  if (!known) throw new Error('account has an unknown currency');
  return known;
}

/** Accounts with their balances, oldest first. */
async function readAccounts(tx: Tx, id?: string): Promise<z.infer<typeof Account>[]> {
  const rows = await tx
    .select({
      account: moneyAccounts,
      // sum() of bigints is numeric, so it cannot overflow. Read as text to stay exact.
      balance: sql<string>`(${moneyAccounts.openingBalanceMinor} + coalesce(sum(${transactions.amountMinor}), 0))::text`,
    })
    .from(moneyAccounts)
    .leftJoin(transactions, eq(transactions.accountId, moneyAccounts.id))
    .where(id === undefined ? undefined : eq(moneyAccounts.id, id))
    .groupBy(moneyAccounts.id)
    .orderBy(asc(moneyAccounts.createdAt), asc(moneyAccounts.id));
  return rows.map(({ account: a, balance }) => {
    const currency = toCurrency(a.currency);
    return {
      id: a.id,
      type: a.type,
      name: a.name,
      last4: a.last4,
      openingBalance: { amountMinor: a.openingBalanceMinor, currency },
      openingDate: a.openingDate,
      balance: { amountMinor: BigInt(balance), currency },
    };
  });
}

async function readAccount(tx: Tx, id: string): Promise<z.infer<typeof Account>> {
  const [account] = await readAccounts(tx, id);
  if (!account) throw new Error('account is gone within its own transaction');
  return account;
}

export const accountRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const preHandler = [app.requireUser, requireConsent];
  const tags = ['accounts'];

  app.get(
    '/accounts',
    {
      preHandler,
      schema: {
        operationId: 'getAccounts',
        summary: "The signed-in user's accounts, with balances",
        tags,
        response: { 200: AccountList, 401: errorResponse, 403: errorResponse },
      },
    },
    (req) => req.withUser(async (tx) => ({ accounts: await readAccounts(tx) })),
  );

  app.post(
    '/accounts',
    {
      preHandler,
      schema: {
        operationId: 'addAccount',
        summary: 'Add an account',
        tags,
        body: NewAccount,
        response: {
          201: Account,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          409: errorResponse,
        },
      },
    },
    (req, reply) =>
      req.withUser(async (tx, userId) => {
        const { type, name, last4, openingBalance, openingDate } = req.body;
        const [profile] = await tx
          .select({ currency: profiles.currency })
          .from(profiles)
          .where(eq(profiles.userId, userId));
        if (!profile) {
          return reply
            .code(409)
            .send({ code: 'COUNTRY_NOT_CHOSEN', message: 'Choose a country first' });
        }
        // Every account is in the person's own currency for now.
        if (openingBalance.currency !== profile.currency) {
          return reply.code(400).send(wrongCurrency);
        }
        const [added] = await tx
          .insert(moneyAccounts)
          .values({
            userId,
            type,
            name,
            last4,
            currency: profile.currency,
            openingBalanceMinor: openingBalance.amountMinor,
            openingDate,
          })
          .returning({ id: moneyAccounts.id });
        if (!added) throw new Error('insert returned no row');
        void reply.code(201);
        return readAccount(tx, added.id);
      }),
  );

  app.patch(
    '/accounts/:id',
    {
      preHandler,
      schema: {
        operationId: 'changeAccount',
        summary: 'Change an account',
        tags,
        params: idParams,
        body: AccountChange,
        response: {
          200: Account,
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
        const { openingBalance, openingDate, name, last4 } = req.body;
        // Locked, so no transaction can be added before the new opening date
        // between the check below and the update.
        const [account] = await tx
          .select({ currency: moneyAccounts.currency })
          .from(moneyAccounts)
          .where(eq(moneyAccounts.id, id))
          .for('update');
        if (!account) return reply.code(404).send(accountNotFound);
        if (openingBalance && openingBalance.currency !== account.currency) {
          return reply.code(400).send(wrongCurrency);
        }
        if (openingDate !== undefined) {
          const [first] = await tx
            .select({ bookedOn: transactions.bookedOn })
            .from(transactions)
            .where(eq(transactions.accountId, id))
            .orderBy(asc(transactions.bookedOn))
            .limit(1);
          if (first && first.bookedOn < openingDate) {
            return reply.code(409).send({
              code: 'EARLIER_TRANSACTIONS',
              message: 'The account has transactions before this date',
            });
          }
        }
        await tx
          .update(moneyAccounts)
          .set({
            name,
            last4,
            openingBalanceMinor: openingBalance?.amountMinor,
            openingDate,
            updatedAt: sql`now()`,
          })
          .where(eq(moneyAccounts.id, id));
        return readAccount(tx, id);
      }),
  );

  app.delete(
    '/accounts/:id',
    {
      preHandler,
      schema: {
        operationId: 'deleteAccount',
        summary: 'Delete an account and every transaction in it',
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
          .delete(moneyAccounts)
          .where(eq(moneyAccounts.id, req.params.id))
          .returning({ id: moneyAccounts.id });
        if (deleted.length === 0) return reply.code(404).send(accountNotFound);
        void reply.code(204);
        return null;
      }),
  );
  return Promise.resolve();
};
