import { readFileSync } from 'node:fs';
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

async function signUp(): Promise<TestUser> {
  const who = await api.signUp();
  await api.agree(who);
  await call('PATCH', '/profile', { step: 'country', answer: { countryCode: 'IN' } }, who);
  return who;
}

let accountId: string;
const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' });
const addAccount = async (who = user) =>
  (
    await call(
      'POST',
      '/accounts',
      {
        type: 'bank',
        name: 'Savings',
        last4: null,
        openingBalance: inr('100000'),
        openingDate: '2026-12-01',
      },
      who,
    )
  ).json<{ id: string }>().id;

beforeEach(async () => {
  user = await signUp();
  accountId = await addAccount();
});

const statement = `Statement of account,,,
Date,Narration,Withdrawal Amt.,Deposit Amt.
30/11/2026,Rent,"5,000.00",
05/12/2026,UPI-TEA-634512345678,20.00,
05/12/2026,UPI-TEA-634512345678,20.00,
06/12/2026,Salary,,"50,000.00"
07/12/2026,Torn line,abc,
`;
const base64 = (text: string) => Buffer.from(text).toString('base64');
const columns = {
  date: 0,
  dateOrder: 'dayFirst',
  description: 1,
  amount: { kind: 'two', out: 2, in: 3 },
};
const body = (change: object = {}) => ({
  accountId,
  file: base64(statement),
  columns,
  includeMatches: false,
  ...change,
});
const review = async (change?: object) =>
  (await call('POST', '/imports/review', body(change))).json<Record<string, unknown>>();
const importFile = (change: object = {}, who = user) =>
  call('POST', '/imports', body({ fileName: 'Statement 123456789012.csv', ...change }), who);

const list = async () =>
  (await call('GET', '/transactions'))
    .json<{ transactions: { id: string; description: string }[] }>()
    .transactions.map((t) => t.description);
const balances = async () =>
  (await call('GET', '/accounts'))
    .json<{ accounts: { balance: { amountMinor: string } }[] }>()
    .accounts.map((a) => a.balance.amountMinor);

describe('importing', () => {
  test('the columns are found, then remembered as last chosen', async () => {
    const layout = async () =>
      (await call('POST', '/imports/layout', { accountId, file: base64(statement) })).json<{
        columns: object[];
        guess: object;
      }>();
    const first = await layout();
    expect(first.guess).toEqual(columns);
    expect(first.columns[1]).toEqual({
      index: 1,
      name: 'Narration',
      examples: ['Rent', 'UPI-TEA-634512345678', 'Salary'],
    });
    const chosen = { ...columns, description: 2 };
    expect((await importFile({ columns: chosen })).statusCode).toBe(201);
    expect((await layout()).guess).toEqual(chosen);
  });

  test('the review says what the import then does', async () => {
    expect(await review()).toMatchObject({
      count: 4,
      moneyIn: inr('5000000'),
      moneyOut: inr('-504000'),
      from: '2026-11-30',
      to: '2026-12-06',
      beforeStart: 1,
      duplicates: 0,
      matches: 0,
      unreadCount: 1,
      unread: [{ line: 7, reason: 'amount', text: '07/12/2026 · Torn line · abc' }],
    });
    expect(await list()).toEqual([]);

    const res = await importFile();
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ accountId, count: 4, fileName: 'Statement ··9012.csv' });
    expect(await list()).toEqual(['Salary', 'UPI-TEA-··5678', 'UPI-TEA-··5678', 'Rent']);
    // Rent was before the account's start, so the opening balance includes it.
    expect(await balances()).toEqual(['5096000']);
  });

  test('a second import adds only what is new', async () => {
    await importFile();
    expect(await review()).toMatchObject({ count: 0, duplicates: 4, from: null, sample: [] });
    const again = await importFile();
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: 'NOTHING_TO_IMPORT' });

    const longer = { file: base64(`${statement}08/12/2026,Bus,10.00,\n`) };
    expect(await review(longer)).toMatchObject({ count: 1, duplicates: 4 });
    expect((await importFile(longer)).json()).toMatchObject({ count: 1 });
    expect(await list()).toHaveLength(5);
  });

  test('the same file sent twice at once is imported once', async () => {
    const codes = (await Promise.all([importFile(), importFile()])).map((r) => r.statusCode);
    expect(codes.sort()).toEqual([201, 409]);
    expect(await list()).toHaveLength(4);
  });

  test('one added by hand stands for one line, unless asked otherwise', async () => {
    const byHand = { accountId, bookedOn: '2026-12-05', amount: inr('-2000'), notes: null };
    await call('POST', '/transactions', { ...byHand, description: 'Chai' });
    expect(await review()).toMatchObject({ count: 3, matches: 1 });
    expect(await review({ includeMatches: true })).toMatchObject({ count: 4, matches: 1 });
    await importFile();
    expect(await list()).toHaveLength(4);
  });

  test('a changed transaction is still recognised', async () => {
    await importFile();
    const page = await call('GET', '/transactions');
    const [{ id }] = page.json<{ transactions: [{ id: string }] }>().transactions;
    await call('PATCH', `/transactions/${id}`, { description: 'Pay', bookedOn: '2026-12-07' });
    expect(await review()).toMatchObject({ count: 0, duplicates: 4 });
  });

  test('ten thousand lines', { timeout: 20_000 }, async () => {
    const lines = Array.from({ length: 9_998 }, (_, i) => `05/12/2026,Line ${String(i)},1.00,\n`);
    const file = base64(`Date,Narration,Withdrawal,Deposit\n${lines.join('')}`);
    expect((await importFile({ file })).json()).toMatchObject({ count: 9_998 });
    expect(await balances()).toEqual([String(100_000 - 999_800)]);
  });
});

describe('a PDF with a password', () => {
  const file = readFileSync(new URL('../test/locked-statement.pdf', import.meta.url)).toString(
    'base64',
  );

  test('is asked for its password, then imported like any other file', async () => {
    const shut = await call('POST', '/imports/layout', { accountId, file });
    expect([shut.statusCode, shut.json()]).toMatchObject([422, { code: 'PDF_LOCKED' }]);

    const open = { accountId, file, password: 'test1234' };
    const layout = await call('POST', '/imports/layout', open);
    const { guess } = layout.json<{ guess: object }>();
    expect(await review({ ...open, columns: guess })).toMatchObject({
      count: 6,
      moneyIn: inr('8500000'),
      moneyOut: inr('-390790'),
      unreadCount: 0,
    });
    expect((await importFile({ ...open, columns: guess })).statusCode).toBe(201);
    expect(await review({ ...open, columns: guess })).toMatchObject({ count: 0, duplicates: 6 });
  });
});

describe('undoing', () => {
  const imports = async () =>
    (await call('GET', `/imports?accountId=${accountId}`)).json<{ imports: { id: string }[] }>()
      .imports;

  test('removes what the import added and nothing else, and it can be imported again', async () => {
    const other = await addAccount();
    await call('POST', '/transactions', {
      accountId,
      bookedOn: '2026-12-02',
      amount: inr('-100'),
      description: 'By hand',
      notes: null,
    });
    await importFile();
    const [batch] = await imports();
    expect(batch).toMatchObject({ count: 4, accountId });
    // Salary is moved to another account, so it stays there.
    const page = await call('GET', '/transactions');
    const [{ id }] = page.json<{ transactions: [{ id: string }] }>().transactions;
    await call('PATCH', `/transactions/${id}`, { accountId: other });

    expect((await call('DELETE', `/imports/${batch?.id ?? ''}`)).statusCode).toBe(204);
    expect(await list()).toEqual(['Salary', 'By hand']);
    expect(await imports()).toEqual([]);
    expect(await balances()).toEqual(['99900', '5100000']);
    expect(await review()).toMatchObject({ count: 3, duplicates: 1 });
  });

  test('deleting the account deletes its imports', async () => {
    await importFile();
    expect((await call('DELETE', `/accounts/${accountId}`)).statusCode).toBe(204);
    expect(await list()).toEqual([]);
  });
});

describe('refusals', () => {
  test.each([
    ['%PDF-1.7', 'FILE_NOT_READ'],
    ['<html></html>', 'FILE_NOT_READ'],
    ['just some words', 'FILE_NOT_READ'],
    ['a,b,c\n'.repeat(10_001), 'FILE_TOO_LONG'],
  ])('a file that cannot be read: %.10s', async (text, code) => {
    const res = await call('POST', '/imports/layout', { accountId, file: base64(text) });
    expect([res.statusCode, res.json<{ code: string }>().code]).toEqual([422, code]);
  });

  test('a file over the limit, and one just under it', async () => {
    const send = (bytes: number) =>
      call('POST', '/imports/layout', { accountId, file: base64('a'.repeat(bytes)) });
    expect((await send(6 * 1024 * 1024)).statusCode).toBe(413);
    expect((await send(5 * 1024 * 1024)).statusCode).toBe(422);
  });

  test("another person's account and import do not exist", async () => {
    const id = (await importFile()).json<{ id: string }>().id;
    const other = await signUp();
    for (const res of [
      await call('POST', '/imports/layout', { accountId, file: base64(statement) }, other),
      await call('POST', '/imports/review', body(), other),
      await importFile({}, other),
      await call('DELETE', `/imports/${id}`, undefined, other),
    ]) {
      expect(res.statusCode).toBe(404);
    }
    const theirs = await call('GET', `/imports?accountId=${accountId}`, undefined, other);
    expect(theirs.json()).toEqual({ imports: [] });
    expect(await list()).toHaveLength(4);
  });

  test('every route needs a sign-in and the required consents', async () => {
    const fresh = await api.signUp();
    const routes: [Method, string, object?][] = [
      ['POST', '/imports/layout', { accountId, file: 'YQ==' }],
      ['POST', '/imports/review', body()],
      ['POST', '/imports', body({ fileName: 'a.csv' })],
      ['GET', `/imports?accountId=${accountId}`],
      ['DELETE', `/imports/${accountId}`],
    ];
    for (const [method, url, payload] of routes) {
      const signedOut = await call(method, url, payload, { id: '', cookie: '' });
      const noConsent = await call(method, url, payload, fresh);
      expect([url, signedOut.statusCode, noConsent.statusCode]).toEqual([url, 401, 403]);
    }
  });
});
