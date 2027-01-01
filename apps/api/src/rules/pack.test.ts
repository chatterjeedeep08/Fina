import { eq, schema, withUser } from '@fina/db';
import { india } from '@fina/jurisdictions';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startTestApi, type TestApi, type TestUser } from '../test/api';
import { jurisdictionPack } from './pack';

let api: TestApi;
let user: TestUser;

const packAt = (iso: string) =>
  withUser(api.db, user.id, (tx) => jurisdictionPack(tx, user.id, new Date(iso)));

beforeAll(async () => {
  api = await startTestApi();
  user = await api.signUp();
});

afterAll(() => api.close());

test('there is no pack before a country is chosen, then India gets its own', async () => {
  expect(await packAt('2026-12-28T12:00:00Z')).toBeNull();
  await withUser(api.db, user.id, (tx) =>
    tx.update(schema.users).set({ countryCode: 'IN' }).where(eq(schema.users.id, user.id)),
  );
  expect(await packAt('2026-12-28T12:00:00Z')).toMatchObject({
    currency: 'INR',
    rules: { 'deduction.savings_limit': { value: '15000000', outdated: false } },
  });
});

test('the table holds exactly the rules in @fina/jurisdictions', async () => {
  const rows = await api.db.select().from(schema.ruleParams);
  const sortKey = (r: { key: string; validFrom: string }) => `${r.key} ${r.validFrom}`;
  const byKey = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    sortKey(a) < sortKey(b) ? -1 : 1;
  expect(rows.sort(byKey)).toEqual(
    india.rules.map((r) => ({ countryCode: 'IN', ...r })).sort(byKey),
  );
});

test('the day changes at midnight in India, not in UTC', async () => {
  const rate = async (iso: string) => (await packAt(iso))?.rules['epf.wage_ceiling'];
  expect(await rate('2026-09-16T18:29:59Z')).toBeUndefined();
  expect(await rate('2026-09-16T18:30:00Z')).toMatchObject({ value: '2500000' });
});

test('the table is read once per process', async () => {
  await withUser(api.db, user.id, async (tx) => {
    const select = vi.spyOn(tx, 'select');
    await jurisdictionPack(tx, user.id);
    // The user's country only.
    expect(select).toHaveBeenCalledTimes(1);
  });
});

test('the API cannot change a rule', async () => {
  await expect(api.db.delete(schema.ruleParams)).rejects.toThrow();
  await expect(api.db.update(schema.ruleParams).set({ value: '0' })).rejects.toThrow();
});
