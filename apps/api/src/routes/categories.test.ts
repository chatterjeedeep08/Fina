import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { startTestApi, type TestApi, type TestUser } from '../test/api';

let api: TestApi;
let user: TestUser;
let accountId: string;

beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.close());

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
const call = (method: Method, url: string, payload?: object, who = user) =>
  api.app.inject({ method, url, headers: { cookie: who.cookie }, ...(payload && { payload }) });

const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' });

async function start(): Promise<[TestUser, string]> {
  const who = await api.signUp();
  await api.agree(who);
  await call('PATCH', '/profile', { step: 'country', answer: { countryCode: 'IN' } }, who);
  const account = {
    type: 'bank',
    name: 'Savings',
    last4: null,
    openingBalance: inr('0'),
    openingDate: '2026-12-01',
  };
  const res = await call('POST', '/accounts', account, who);
  return [who, res.json<{ id: string }>().id];
}

beforeEach(async () => {
  [user, accountId] = await start();
});

interface Sorted {
  id: string;
  description: string;
  category: string | null;
}
const add = async (description: string, amountMinor = '-100') =>
  (
    await call('POST', '/transactions', {
      accountId,
      bookedOn: '2026-12-05',
      amount: inr(amountMinor),
      description,
      notes: null,
    })
  ).json<Sorted>();
const read = async (id: string) =>
  (await call('GET', `/transactions/${id}`)).json<Sorted>().category;
const choose = (id: string, category: string, remember: boolean, who = user) =>
  call('PATCH', `/transactions/${id}/category`, { category, remember }, who);
const alike = async (id: string) => (await call('GET', `/transactions/${id}/alike`)).json<object>();

const lake = (n: number) =>
  `UPI-LAKE TRADERS-LAKE${String(n)}@OKSBI-SBIN0000001-··111${String(n)}-UPI`;

const importFile = () =>
  call('POST', '/imports', {
    accountId,
    fileName: 'a.csv',
    file: Buffer.from(
      `Date,Narration,Debit,Credit\n06/12/2026,${lake(7)},5,\n06/12/2026,POS 4805 DECATHLON,9,\n06/12/2026,UPI-ASHA VERMA-ASHA@OKSBI-X-1-UPI,,3\n`,
    ).toString('base64'),
    columns: {
      date: 0,
      dateOrder: 'dayFirst',
      description: 1,
      amount: { kind: 'two', out: 2, in: 3 },
    },
    includeMatches: false,
  });

describe('sorting', () => {
  test('happens to what is added and imported, and the rest can be counted and listed', async () => {
    expect((await add('Swiggy dinner')).category).toBe('food_delivery');
    expect((await importFile()).statusCode).toBe(201);
    const list = async (category: string) =>
      (await call('GET', `/transactions?category=${category}`)).json<{ transactions: Sorted[] }>()
        .transactions;
    expect(await list('shopping')).toMatchObject([{ description: 'POS 4805 DECATHLON' }]);
    expect(await list('none')).toHaveLength(2);
    expect((await call('GET', '/transactions/unsorted')).json()).toEqual({ count: 2 });
    expect((await call('GET', '/transactions?category=yacht')).statusCode).toBe(400);
  });

  test('follows a changed description, unless the category was picked by hand', async () => {
    const { id } = await add('Lunch box');
    await call('PATCH', `/transactions/${id}`, { description: 'Uber' });
    expect(await read(id)).toBe('cab');
    await choose(id, 'giving', false);
    await call('PATCH', `/transactions/${id}`, { description: 'Swiggy' });
    expect(await read(id)).toBe('giving');
  });
});

describe('a remembered correction', () => {
  test('changes others with the payee, and new ones, but not money the other way', async () => {
    const [one, two, back] = [await add(lake(1)), await add(lake(2)), await add(lake(3), '100')];
    expect(await alike(one.id)).toEqual({ payee: 'lake traders', count: 1 });
    const res = await choose(one.id, 'groceries', true);
    expect(res.json()).toMatchObject({ id: one.id, category: 'groceries' });
    expect([await read(two.id), await read(back.id)]).toEqual(['groceries', null]);
    expect((await add(lake(4))).category).toBe('groceries');
    await importFile();
    const page = await call('GET', '/transactions?category=groceries');
    expect(page.json<{ transactions: Sorted[] }>().transactions).toHaveLength(4);
  });

  test('comes before the merchant list, and the latest one counts', async () => {
    const { id } = await add('Swiggy');
    await choose(id, 'dining', true);
    expect((await add('Swiggy')).category).toBe('dining');
    await choose(id, 'groceries', true);
    expect((await add('Swiggy')).category).toBe('groceries');
  });

  test('leaves alone what was picked by hand', async () => {
    const [one, two] = [await add(lake(1)), await add(lake(2))];
    await choose(one.id, 'giving', false);
    expect(await read(two.id)).toBeNull();
    expect(await alike(two.id)).toMatchObject({ count: 0 });
    await choose(two.id, 'groceries', true);
    expect(await read(one.id)).toBe('giving');
  });

  test("does not reach another person's transactions", async () => {
    const { id } = await add(lake(1));
    await choose(id, 'groceries', true);
    const mine = user;
    [user, accountId] = await start();
    expect((await add(lake(2))).category).toBeNull();
    expect((await choose(id, 'rent', true)).statusCode).toBe(404);
    expect((await call('GET', `/transactions/${id}/alike`)).statusCode).toBe(404);
    user = mine;
    expect(await read(id)).toBe('groceries');
  });

  test('is only made where someone is named', async () => {
    const [one, two] = [await add('12345 2026'), await add('12345 2026')];
    expect(await alike(one.id)).toEqual({ payee: null, count: 0 });
    expect((await choose(one.id, 'other', true)).statusCode).toBe(200);
    expect(await read(two.id)).toBeNull();
  });
});
