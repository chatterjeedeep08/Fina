import { eq, schema, withUser } from '@fina/db';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startTestApi, type TestApi } from '../test/api';
import { ownerUrl } from '../test/env';
import { repairPayees } from './repair-payees';

const { categoryRules, moneyAccounts, transactions } = schema;

let api: TestApi;
beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.close());

test('moves transfers and remembered categories from the bank to who paid', async () => {
  const { id: userId } = await api.signUp();
  const as = <T>(fn: Parameters<typeof withUser<T>>[2]) => withUser(api.db, userId, fn);
  // As the version before saved them: LUMEN was corrected, with "remember".
  const saved = [
    ['NEFT-CITIN··1111-LUMEN STUDIO-INVOICE', 'citin', 'business_income', true],
    ['NEFT-CITIN··2222-LUMEN STUDIO-INVOICE', 'citin', 'business_income', false],
    ['NEFT-CITIN··3333-ASHA VERMA-UPI', 'citin', 'business_income', false],
    ['NEFT-CITIN··4444-NIMBUS SOFTWARE-SALARY', 'citin', 'business_income', false],
    ['NEFT-CITIN··5555-RAVI KUMAR-GIFT', 'citin', 'person_transfer', true],
    ['UPI-LAKE TRADERS-LAKE@OKSBI-X-··1111-UPI', 'lake traders', 'other_income', false],
    ['NEFT-HDFCN··6666-OLD ONE', null, null, false],
  ] as const;
  await as(async (tx) => {
    const [account] = await tx
      .insert(moneyAccounts)
      .values({
        userId,
        type: 'bank',
        name: 'Savings',
        currency: 'INR',
        openingBalanceMinor: 0n,
        openingDate: '2026-12-01',
      })
      .returning();
    if (!account) throw new Error('no account');
    await tx.insert(transactions).values(
      saved.map(([description, payee, category, categoryChosen]) => ({
        userId,
        accountId: account.id,
        bookedOn: '2026-12-05',
        amountMinor: 100n,
        description,
        payee,
        category,
        categoryChosen,
      })),
    );
    await tx.insert(categoryRules).values([
      { userId, payee: 'citin', side: 'in', category: 'business_income' },
      { userId, payee: 'lake traders', side: 'in', category: 'other_income' },
    ]);
  });

  const look = () =>
    as(async (tx) => ({
      transactions: (await tx.select().from(transactions).where(eq(transactions.userId, userId)))
        .map((t) => [t.description, t.payee, t.category])
        .sort(),
      rules: (await tx.select().from(categoryRules)).map((r) => [r.payee, r.category]).sort(),
    }));

  const repaired = {
    transactions: [
      ['NEFT-CITIN··1111-LUMEN STUDIO-INVOICE', 'lumen studio', 'business_income'],
      ['NEFT-CITIN··2222-LUMEN STUDIO-INVOICE', 'lumen studio', 'business_income'],
      ['NEFT-CITIN··3333-ASHA VERMA-UPI', 'asha verma', null],
      ['NEFT-CITIN··4444-NIMBUS SOFTWARE-SALARY', 'nimbus software', 'salary'],
      ['NEFT-CITIN··5555-RAVI KUMAR-GIFT', 'ravi kumar', 'person_transfer'],
      ['NEFT-HDFCN··6666-OLD ONE', null, null],
      ['UPI-LAKE TRADERS-LAKE@OKSBI-X-··1111-UPI', 'lake traders', 'other_income'],
    ],
    rules: [
      ['lake traders', 'other_income'],
      ['lumen studio', 'business_income'],
    ],
  };
  await repairPayees(ownerUrl);
  expect(await look()).toEqual(repaired);
  await repairPayees(ownerUrl);
  expect(await look()).toEqual(repaired);
});
