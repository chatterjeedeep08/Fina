import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createAuthDb, createDb, type DbHandle } from './client';
import {
  categoryRules,
  consents,
  importBatches,
  moneyAccounts,
  profiles,
  sessions,
  transactions,
  userSettings,
  users,
} from './schema';
import { appUrl } from './test/env';
import { withUser, type Tx } from './with-user';

let app: DbHandle;
let auth: DbHandle;

async function createUser(tx: Tx, id: string): Promise<void> {
  await tx.insert(users).values({
    id,
    email: `${id}@example.test`,
    countryCode: 'IN',
    dataRegion: 'in',
  });
  await tx.insert(userSettings).values({ userId: id, locale: 'en-IN', currency: 'INR' });
}

const userA = randomUUID();
const userB = randomUUID();

beforeAll(async () => {
  // One connection, so every test reuses the same pooled session.
  app = createDb(appUrl, { max: 1 });
  auth = createAuthDb(appUrl, { max: 1 });
  await withUser(app.db, userA, (tx) => createUser(tx, userA));
  await withUser(app.db, userB, (tx) => createUser(tx, userB));
});

afterAll(async () => {
  await auth.db.delete(users).where(inArray(users.id, [userA, userB]));
  await auth.close();
  await app.close();
});

describe('connected as fina_app', () => {
  test('the role cannot bypass row-level security', async () => {
    const { rows } = await app.pool.query<{ rolbypassrls: boolean; rolsuper: boolean }>(
      'select rolbypassrls, rolsuper from pg_roles where rolname = current_user',
    );
    expect(rows).toEqual([{ rolbypassrls: false, rolsuper: false }]);
  });

  test('with no user id set, every user-owned table returns zero rows', async () => {
    // Discovered from the catalog, so a new table without a policy fails here.
    const { rows: tables } = await app.pool.query<{ table_name: string }>(`
      select distinct c.table_name
      from information_schema.columns c
      join information_schema.tables t
        on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = 'public'
        and t.table_type = 'BASE TABLE'
        and (c.column_name = 'user_id' or c.table_name = 'users')
      order by 1`);
    expect(tables.map((t) => t.table_name)).toEqual(
      expect.arrayContaining(['user_settings', 'users']),
    );

    for (const { table_name } of tables) {
      const { rows } = await app.pool.query<{ count: string }>(
        `select count(*)::text as count from public.${pg_ident(table_name)}`,
      );
      expect({ table_name, count: rows[0]?.count }).toEqual({ table_name, count: '0' });
    }
  });

  test('every user-owned table has row-level security enabled and forced', async () => {
    const { rows } = await app.pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(`
      select c.relname, c.relrowsecurity, c.relforcerowsecurity
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and (c.relname = 'users' or exists (
          select 1 from pg_attribute a
          where a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped))`);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      expect(row).toEqual({
        relname: row.relname,
        relrowsecurity: true,
        relforcerowsecurity: true,
      });
    }
  });

  test('a user sees only their own rows', async () => {
    const seen = await withUser(app.db, userA, (tx) => tx.select().from(userSettings));
    expect(seen.map((r) => r.userId)).toEqual([userA]);
  });

  test("a user cannot update another user's row", async () => {
    const updated = await withUser(app.db, userA, (tx) =>
      tx
        .update(userSettings)
        .set({ locale: 'de-DE' })
        .where(eq(userSettings.userId, userB))
        .returning(),
    );
    expect(updated).toEqual([]);
    const [b] = await withUser(app.db, userB, (tx) => tx.select().from(userSettings));
    expect(b?.locale).toBe('en-IN');
  });

  test("a user cannot delete another user's row", async () => {
    const deleted = await withUser(app.db, userA, (tx) =>
      tx.delete(userSettings).where(eq(userSettings.userId, userB)).returning(),
    );
    expect(deleted).toEqual([]);
  });

  test('a user cannot insert a row owned by someone else', async () => {
    const other = randomUUID();
    await expect(
      withUser(app.db, userA, (tx) =>
        tx.insert(users).values({
          id: other,
          email: `${other}@example.test`,
          countryCode: 'IN',
          dataRegion: 'in',
        }),
      ),
    ).rejects.toThrow();
  });

  test('app.user_id does not leak to the next use of a pooled connection', async () => {
    await withUser(app.db, userA, async (tx) => {
      const r = await tx.execute<{ v: string }>(
        sql`select current_setting('app.user_id', true) as v`,
      );
      expect(r.rows[0]?.v).toBe(userA);
    });
    const { rows } = await app.pool.query<{ v: string | null }>(
      "select nullif(current_setting('app.user_id', true), '') as v",
    );
    expect(rows[0]?.v).toBeNull();
  });

  test('withUser rejects a user id that is not a UUID', async () => {
    await expect(
      withUser(app.db, "x'; drop table users; --", () => Promise.resolve()),
    ).rejects.toThrow(TypeError);
  });
});

describe('consents', () => {
  const agree = (userId: string) => ({
    userId,
    purpose: 'terms' as const,
    version: 'v1',
    granted: true,
    source: 'signup' as const,
  });

  test('a user adds and sees only their own', async () => {
    await withUser(app.db, userA, (tx) => tx.insert(consents).values(agree(userA)));
    expect(await withUser(app.db, userA, (tx) => tx.select().from(consents))).toHaveLength(1);
    expect(await withUser(app.db, userB, (tx) => tx.select().from(consents))).toEqual([]);
    await expect(
      withUser(app.db, userA, (tx) => tx.insert(consents).values(agree(userB))),
    ).rejects.toThrow();
  });

  test('a recorded decision cannot be changed or deleted', async () => {
    await expect(
      withUser(app.db, userA, (tx) => tx.update(consents).set({ granted: false })),
    ).rejects.toThrow();
    await expect(withUser(app.db, userA, (tx) => tx.delete(consents))).rejects.toThrow();
  });

  test('they go when the user is deleted', async () => {
    const id = randomUUID();
    await withUser(app.db, id, async (tx) => {
      await createUser(tx, id);
      await tx.insert(consents).values(agree(id));
    });
    await auth.db.delete(users).where(eq(users.id, id));
    expect(await withUser(app.db, id, (tx) => tx.select().from(consents))).toEqual([]);
  });
});

describe('profiles', () => {
  const start = (userId: string) => ({
    userId,
    onboardingStep: 'income' as const,
    currency: 'INR',
  });

  test("a user cannot see, change or create another's", async () => {
    await withUser(app.db, userA, (tx) => tx.insert(profiles).values(start(userA)));
    await withUser(app.db, userB, async (tx) => {
      expect(await tx.select().from(profiles)).toEqual([]);
      expect(await tx.update(profiles).set({ dependants: 9 }).returning()).toEqual([]);
      expect(await tx.delete(profiles).returning()).toEqual([]);
    });
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(profiles).values(start(userA))),
    ).rejects.toThrow();
    const [mine] = await withUser(app.db, userA, (tx) => tx.select().from(profiles));
    expect(mine).toMatchObject({ userId: userA, dependants: null });
  });
});

describe('accounts and transactions', () => {
  const account = (userId: string) => ({
    userId,
    type: 'bank' as const,
    name: 'Savings',
    currency: 'INR',
    openingBalanceMinor: 100n,
    openingDate: '2026-12-01',
  });
  const spend = (userId: string, accountId: string) => ({
    userId,
    accountId,
    bookedOn: '2026-12-02',
    amountMinor: -5n,
    description: 'Tea',
  });

  test("a user cannot see, change, create or add to another's", async () => {
    const [mine] = await withUser(app.db, userA, async (tx) => {
      const added = await tx.insert(moneyAccounts).values(account(userA)).returning();
      await tx.insert(transactions).values(spend(userA, added[0]?.id ?? ''));
      return added;
    });
    if (!mine) throw new Error('no account');

    await withUser(app.db, userB, async (tx) => {
      for (const table of [moneyAccounts, transactions]) {
        expect(await tx.select().from(table)).toEqual([]);
        expect(await tx.update(table).set({ updatedAt: new Date() }).returning()).toEqual([]);
        expect(await tx.delete(table).returning()).toEqual([]);
      }
    });
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(moneyAccounts).values(account(userA))),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    // The policy stops the first of these, the foreign key the second.
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(transactions).values(spend(userA, mine.id))),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(transactions).values(spend(userB, mine.id))),
    ).rejects.toMatchObject({ cause: { code: '23503' } });

    expect(await withUser(app.db, userA, (tx) => tx.select().from(transactions))).toHaveLength(1);
  });
});

describe('remembered categories', () => {
  test("a user cannot see, change or create another's", async () => {
    const rule = (userId: string) => ({
      userId,
      payee: 'lake stores',
      side: 'out' as const,
      category: 'groceries',
    });
    await withUser(app.db, userA, (tx) => tx.insert(categoryRules).values(rule(userA)));
    await withUser(app.db, userB, async (tx) => {
      expect(await tx.select().from(categoryRules)).toEqual([]);
      expect(await tx.update(categoryRules).set({ category: 'rent' }).returning()).toEqual([]);
      expect(await tx.delete(categoryRules).returning()).toEqual([]);
    });
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(categoryRules).values(rule(userA))),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

describe('imports', () => {
  test("a user cannot see, delete or add to another's", async () => {
    const batch = (userId: string, accountId: string) => ({
      userId,
      accountId,
      fileName: 'a.csv',
      count: 1,
      columns: {},
    });
    const start = (userId: string) =>
      withUser(app.db, userId, async (tx) => {
        const [account] = await tx
          .insert(moneyAccounts)
          .values({
            userId,
            type: 'bank',
            name: 'Import',
            currency: 'INR',
            openingBalanceMinor: 0n,
            openingDate: '2026-12-01',
          })
          .returning();
        return account?.id ?? '';
      });
    const [accountA, accountB] = [await start(userA), await start(userB)];
    const [mine] = await withUser(app.db, userA, (tx) =>
      tx.insert(importBatches).values(batch(userA, accountA)).returning(),
    );
    await withUser(app.db, userB, async (tx) => {
      expect(await tx.select().from(importBatches)).toEqual([]);
      expect(await tx.delete(importBatches).returning()).toEqual([]);
    });
    // The foreign keys stop these: another's account, and another's import.
    await expect(
      withUser(app.db, userB, (tx) => tx.insert(importBatches).values(batch(userB, accountA))),
    ).rejects.toMatchObject({ cause: { code: '23503' } });
    await expect(
      withUser(app.db, userB, (tx) =>
        tx.insert(transactions).values({
          userId: userB,
          accountId: accountB,
          bookedOn: '2026-12-02',
          amountMinor: 1n,
          description: 'x',
          importBatchId: mine?.id ?? '',
        }),
      ),
    ).rejects.toMatchObject({ cause: { code: '23503' } });
  });
});

describe('sign-in tables', () => {
  test('only the sign-in pool sees sessions, not even the user who owns one', async () => {
    await auth.db
      .insert(sessions)
      .values({ userId: userA, token: randomUUID(), expiresAt: new Date(Date.now() + 60_000) });
    const own = await auth.db.select().from(sessions).where(eq(sessions.userId, userA));
    expect(own).toHaveLength(1);
    expect(await withUser(app.db, userA, (tx) => tx.select().from(sessions))).toEqual([]);
    await expect(
      withUser(app.db, userA, (tx) =>
        tx.insert(sessions).values({ userId: userA, token: randomUUID(), expiresAt: new Date() }),
      ),
    ).rejects.toThrow();
  });

  test.each(['verifications', 'code_send_limits'])(
    '%s has row-level security enabled and forced',
    async (table) => {
      const { rows } = await app.pool.query(
        'select relrowsecurity, relforcerowsecurity from pg_class where oid = $1::regclass',
        [table],
      );
      expect(rows).toEqual([{ relrowsecurity: true, relforcerowsecurity: true }]);
    },
  );
});

function pg_ident(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}
