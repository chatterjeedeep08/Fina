import { schema, withUser } from '@fina/db';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { startTestApi, type TestApi, type TestUser } from '../test/api';

let api: TestApi;
let user: TestUser;

beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.close());

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
const call = (method: Method, url: string, payload?: object, who = user) =>
  api.app.inject({ method, url, headers: { cookie: who.cookie }, ...(payload && { payload }) });

/** Someone past the consent screen, with India as their country. */
async function signUp(): Promise<TestUser> {
  const who = await api.signUp();
  await api.agree(who);
  await call('PATCH', '/profile', { step: 'country', answer: { countryCode: 'IN' } }, who);
  return who;
}

beforeEach(async () => {
  user = await signUp();
});

const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' });
const savings = {
  type: 'bank',
  name: 'HDFC savings',
  last4: '1234',
  openingBalance: inr('1000050'),
  openingDate: '2026-12-01',
};
const tea = {
  bookedOn: '2026-12-05',
  amount: inr('-2000'),
  description: 'Tea',
  notes: null,
};

const addAccount = async (change: object = {}, who = user) => {
  const res = await call('POST', '/accounts', { ...savings, ...change }, who);
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string }>().id;
};
const add = async (accountId: string, change: object = {}) => {
  const res = await call('POST', '/transactions', { accountId, ...tea, ...change });
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string }>().id;
};
const balances = async () =>
  (await call('GET', '/accounts'))
    .json<{ accounts: { balance: { amountMinor: string } }[] }>()
    .accounts.map((a) => a.balance.amountMinor);

interface Page {
  transactions: { id: string; description: string }[];
  nextCursor: string | null;
}
const list = async (query: Record<string, string> = {}) =>
  (await call('GET', `/transactions?${new URLSearchParams(query).toString()}`)).json<Page>();
const descriptions = async (query: Record<string, string> = {}) =>
  (await list(query)).transactions.map((t) => t.description);

describe('accounts', () => {
  test('a new one reads back with its opening balance as the balance', async () => {
    const id = await addAccount();
    expect((await call('GET', '/accounts')).json()).toEqual({
      accounts: [{ id, ...savings, balance: savings.openingBalance }],
    });
  });

  test('the balance follows every transaction, account by account', async () => {
    const bank = await addAccount();
    await addAccount({ type: 'card', name: 'Card', last4: null, openingBalance: inr('-500') });
    const first = await add(bank);
    await add(bank, { amount: inr('5000000'), description: 'Salary' });
    expect(await balances()).toEqual(['5998050', '-500']);

    await call('PATCH', `/transactions/${first}`, { amount: inr('-3000') });
    expect(await balances()).toEqual(['5997050', '-500']);
    await call('DELETE', `/transactions/${first}`);
    expect(await balances()).toEqual(['6000050', '-500']);
    await call('PATCH', `/accounts/${bank}`, { openingBalance: inr('0') });
    expect(await balances()).toEqual(['5000000', '-500']);
  });

  test('balances stay exact past what a number can hold', async () => {
    const id = await addAccount({ openingBalance: inr('99999999999999') });
    await withUser(api.db, user.id, (tx) =>
      tx.insert(schema.transactions).values(
        [1, 2].map(() => ({
          userId: user.id,
          accountId: id,
          bookedOn: '2026-12-05',
          amountMinor: 9223372036854775807n,
          description: 'Huge',
        })),
      ),
    );
    expect(await balances()).toEqual(['18446844073709551613']);
  });

  test('a change touches only what was sent', async () => {
    const id = await addAccount();
    const res = await call('PATCH', `/accounts/${id}`, { name: '  Joint ', last4: null });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ...savings, name: 'Joint', last4: null });
  });

  test('it cannot start after a transaction it already has', async () => {
    const id = await addAccount();
    await add(id);
    const res = await call('PATCH', `/accounts/${id}`, { openingDate: '2026-12-06' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'EARLIER_TRANSACTIONS' });
    expect((await call('PATCH', `/accounts/${id}`, { openingDate: '2026-12-05' })).statusCode).toBe(
      200,
    );
  });

  test('deleting one deletes its transactions and no others', async () => {
    const gone = await addAccount();
    const kept = await addAccount();
    await add(gone);
    await add(kept, { description: 'Kept' });
    expect((await call('DELETE', `/accounts/${gone}`)).statusCode).toBe(204);
    expect(await descriptions()).toEqual(['Kept']);
    expect((await call('DELETE', `/accounts/${gone}`)).statusCode).toBe(404);
  });

  test.each([
    ['a full account number', { last4: '123456789012' }],
    ['a blank name', { name: '   ' }],
    ['an unknown type', { type: 'crypto' }],
    ['another currency', { openingBalance: { amountMinor: '1', currency: 'USD' } }],
    ['an absurd balance', { openingBalance: inr('-100000000000000') }],
    ['a start in the future', { openingDate: '2999-01-01' }],
    ['a day that does not exist', { openingDate: '2026-02-30' }],
    ['a name Postgres cannot store', { name: 'a\0b' }],
  ])('refuses %s', async (_, change) => {
    expect((await call('POST', '/accounts', { ...savings, ...change })).statusCode).toBe(400);
    expect(await balances()).toEqual([]);
  });

  test('none before a country is chosen', async () => {
    const who = await api.signUp();
    await api.agree(who);
    const res = await call('POST', '/accounts', savings, who);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'COUNTRY_NOT_CHOSEN' });
  });
});

describe('transactions', () => {
  test('one reads back as given, and can move to another account', async () => {
    const from = await addAccount();
    const to = await addAccount({ openingBalance: inr('0') });
    const id = await add(from, { notes: 'with Asha' });
    expect((await call('GET', `/transactions/${id}`)).json()).toEqual({
      id,
      accountId: from,
      ...tea,
      notes: 'with Asha',
    });
    const res = await call('PATCH', `/transactions/${id}`, { accountId: to, notes: null });
    expect(res.json()).toEqual({ id, accountId: to, ...tea });
    expect(await balances()).toEqual(['1000050', '-2000']);
  });

  test('none can be dated before the account starts, new, changed or moved', async () => {
    const id = await addAccount();
    const later = await addAccount({ openingDate: '2026-12-10' });
    const existing = await add(id);
    for (const res of [
      await call('POST', '/transactions', { accountId: id, ...tea, bookedOn: '2026-11-30' }),
      await call('PATCH', `/transactions/${existing}`, { bookedOn: '2026-11-30' }),
      await call('PATCH', `/transactions/${existing}`, { accountId: later }),
    ]) {
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: 'BEFORE_OPENING_DATE' });
    }
    expect(await balances()).toEqual(['998050', '1000050']);
  });

  test.each([
    ['nothing at all', { amount: inr('0') }],
    ['another currency', { amount: { amountMinor: '1', currency: 'EUR' } }],
    ['a date in the future', { bookedOn: '2999-01-01' }],
    ['no description', { description: ' ' }],
    ['an absurd amount', { amount: inr('100000000000000') }],
  ])('refuses %s', async (_, change) => {
    const accountId = await addAccount();
    const id = await add(accountId);
    const sent = [
      await call('POST', '/transactions', { accountId, ...tea, ...change }),
      await call('PATCH', `/transactions/${id}`, change),
    ];
    expect(sent.map((r) => r.statusCode)).toEqual([400, 400]);
    expect((await list()).transactions).toHaveLength(1);
  });

  test('filters narrow the list, alone and together', async () => {
    const bank = await addAccount();
    const cash = await addAccount({ type: 'cash', name: 'Cash' });
    await add(bank, { bookedOn: '2026-12-03', description: 'Rent', amount: inr('-2500000') });
    await add(bank, { bookedOn: '2026-12-20', description: 'Salary', amount: inr('5000000') });
    await add(cash, { bookedOn: '2026-12-20', description: 'Tea 100%', notes: 'With Asha' });

    expect(await descriptions()).toEqual(['Tea 100%', 'Salary', 'Rent']);
    expect(await descriptions({ accountId: bank })).toEqual(['Salary', 'Rent']);
    expect(await descriptions({ from: '2026-12-04' })).toEqual(['Tea 100%', 'Salary']);
    expect(await descriptions({ to: '2026-12-03' })).toEqual(['Rent']);
    expect(await descriptions({ minAmount: '2500000' })).toEqual(['Salary', 'Rent']);
    expect(await descriptions({ maxAmount: '2500000' })).toEqual(['Tea 100%', 'Rent']);
    expect(await descriptions({ search: 'asha' })).toEqual(['Tea 100%']);
    expect(await descriptions({ search: '%' })).toEqual(['Tea 100%']);
    expect(await descriptions({ search: 'sal', accountId: cash })).toEqual([]);
  });

  test('pages cover every row once, also within a day and when rows are added meanwhile', async () => {
    const accountId = await addAccount();
    await withUser(api.db, user.id, (tx) =>
      tx.insert(schema.transactions).values(
        Array.from({ length: 120 }, (_, i) => ({
          userId: user.id,
          accountId,
          bookedOn: i < 60 ? '2026-12-05' : '2026-12-06',
          amountMinor: -1n,
          description: String(i),
        })),
      ),
    );
    const seen: string[] = [];
    const sizes: number[] = [];
    let cursor: string | null = null;
    do {
      const page: Page = await list(cursor === null ? {} : { cursor });
      if (cursor === null) await add(accountId, { bookedOn: '2026-12-07' });
      seen.push(...page.transactions.map((t) => t.id));
      sizes.push(page.transactions.length);
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(sizes).toEqual([50, 50, 20]);
    expect(new Set(seen).size).toBe(120);
  });

  test.each(['x', '2026-13-01_2026-12-05T00:00:00.000Z_x', "2026-12-05_now()_'"])(
    'refuses the made-up cursor %s',
    async (cursor) => {
      const query = new URLSearchParams({ cursor }).toString();
      expect((await call('GET', `/transactions?${query}`)).statusCode).toBe(400);
    },
  );
});

describe('kept apart', () => {
  test("another person's account and transactions do not exist", async () => {
    const accountId = await addAccount();
    const id = await add(accountId);
    const other = await signUp();
    const theirs = await addAccount({}, other);
    for (const res of [
      await call('PATCH', `/accounts/${accountId}`, { name: 'Mine' }, other),
      await call('DELETE', `/accounts/${accountId}`, undefined, other),
      await call('GET', `/transactions/${id}`, undefined, other),
      await call('PATCH', `/transactions/${id}`, { accountId: theirs }, other),
      await call('DELETE', `/transactions/${id}`, undefined, other),
      await call('POST', '/transactions', { accountId, ...tea }, other),
    ]) {
      expect(res.statusCode).toBe(404);
    }
    for (const url of ['/transactions', `/transactions?accountId=${accountId}`]) {
      const res = await call('GET', url, undefined, other);
      expect(res.json()).toEqual({ transactions: [], nextCursor: null });
    }
    expect(await balances()).toEqual(['998050']);
  });

  const id = '00000000-0000-4000-8000-000000000000';
  const routes: [Method, string, object?][] = [
    ['GET', '/accounts'],
    ['POST', '/accounts', savings],
    ['PATCH', `/accounts/${id}`, { name: 'x' }],
    ['DELETE', `/accounts/${id}`],
    ['GET', '/transactions'],
    ['GET', `/transactions/${id}`],
    ['POST', '/transactions', { accountId: id, ...tea }],
    ['PATCH', `/transactions/${id}`, { notes: null }],
    ['DELETE', `/transactions/${id}`],
  ];
  test('every route needs a sign-in and the required consents', async () => {
    const fresh = await api.signUp();
    for (const [method, url, body] of routes) {
      const signedOut = await call(method, url, body, { id: '', cookie: '' });
      const noConsent = await call(method, url, body, fresh);
      expect([method, url, signedOut.statusCode, noConsent.statusCode]).toEqual([
        method,
        url,
        401,
        403,
      ]);
    }
  });
});
