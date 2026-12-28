import { createAuthDb, eq, inArray, schema, withUser, type DbHandle } from '@fina/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { loadConfig } from '../config';
import { appUrl } from '../test/env';
import { assertLocal, createTestAccounts, type CreatedPerson } from './create';
import { monthStart, readLines } from './lines';
import { people } from './people';

const { importBatches, moneyAccounts, profiles, transactions, users } = schema;

describe('assertLocal', () => {
  const here = 'postgres://fina_app:x@localhost:5432/fina';

  test('accepts local development with a database on this computer', () => {
    expect(() => {
      assertLocal({ APP_ENV: 'local', DATABASE_URL: here });
    }).not.toThrow();
  });

  test.each(['test', 'staging', 'production'] as const)('refuses APP_ENV=%s', (APP_ENV) => {
    expect(() => {
      assertLocal({ APP_ENV, DATABASE_URL: here });
    }).toThrow('APP_ENV=local only');
  });

  test.each([
    'postgres://fina_app:x@db.example.com:5432/fina',
    'postgres://fina_app:x@localhost.example.com/fina',
    'postgres://fina_app:x@localhost/fina?host=db.example.com',
  ])('refuses the database %s', (DATABASE_URL) => {
    expect(() => {
      assertLocal({ APP_ENV: 'local', DATABASE_URL });
    }).toThrow('on this computer');
  });
});

describe('readLines', () => {
  test('covers the months up to today and skips the ones marked "-"', () => {
    const lines = readLines(
      `5 | -10 - +20.50 -30 | A {ref}
       28 | -1 | B`,
      '2027-02-10',
    );
    expect(lines.map((l) => [l.bookedOn, l.amountMinor])).toEqual([
      ['2026-11-05', -1000n],
      ['2026-11-28', -100n],
      ['2026-12-28', -100n],
      ['2027-01-05', 2050n],
      ['2027-01-28', -100n],
      ['2027-02-05', -3000n],
    ]);
    expect(lines[0]?.description).toMatch(/^A \d{12}$/);
    expect(monthStart('2027-02-10', 0)).toBe('2026-11-01');
  });
});

describe('createTestAccounts', () => {
  const config = loadConfig({ APP_ENV: 'local', DATABASE_URL: appUrl });
  // Its own domain: a developer's fina.test accounts are in the same database.
  const domain = `${randomUUID()}.test`;
  const emails = people.map((p) => `${p.name}@${domain}`);
  let auth: DbHandle;
  let created: CreatedPerson[];

  beforeAll(async () => {
    auth = createAuthDb(appUrl, { max: 1 });
    // The first of a month, when the current one has the fewest lines.
    created = await createTestAccounts(config, { domain, today: '2026-12-01' });
  });
  afterAll(async () => {
    await auth.db.delete(users).where(inArray(users.email, emails));
    await auth.close();
  });

  async function look(name: string) {
    const [user] = await auth.db
      .select()
      .from(users)
      .where(eq(users.email, `${name}@${domain}`));
    if (!user) throw new Error(`${name} does not exist`);
    return withUser(auth.db, user.id, async (tx) => ({
      id: user.id,
      step: (await tx.select().from(profiles))[0]?.onboardingStep,
      accounts: await tx.$count(moneyAccounts),
      imports: await tx.$count(importBatches),
      transactions: await tx.$count(transactions),
      corrected: await tx.$count(transactions, eq(transactions.category, 'family_support')),
    }));
  }

  test('creates five people at different points', async () => {
    expect(created.map((p) => p.email)).toEqual(emails);
    expect(await look('new')).toMatchObject({ step: undefined, accounts: 0 });
    expect(await look('halfway')).toMatchObject({ step: 'fixed_costs', accounts: 0 });
    expect(await look('salaried')).toMatchObject({ step: 'done', accounts: 3, imports: 1 });
    expect(await look('debt')).toMatchObject({ step: 'done', accounts: 3, imports: 1 });
    const freelancer = await look('freelancer');
    expect(freelancer).toMatchObject({ step: 'done', accounts: 2, imports: 1 });
    // More than one page of the list.
    expect(freelancer.transactions).toBeGreaterThan(50);
    expect(freelancer.corrected).toBeGreaterThan(1);
  });

  test('running it again starts them over', async () => {
    const before = await look('salaried');
    await withUser(auth.db, before.id, (tx) => tx.delete(moneyAccounts));
    await createTestAccounts(config, { domain, today: '2026-12-01' });
    const after = await look('salaried');
    expect(after.id).not.toBe(before.id);
    expect(after.transactions).toBe(before.transactions);
  });
});
