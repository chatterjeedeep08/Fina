import { and, createAuthDb, eq, inArray, schema, sql, withUser, type Tx } from '@fina/db';
import { payeeOf } from './describe';
import { sideOf, sortAll } from './sort';

const { categoryRules, transactions, users } = schema;

/**
 * Bank transfers used to be saved under the bank's code, "citin" for
 * "NEFT-CITIN··1234-NAME", so a remembered category reached everyone who paid
 * through that bank. This gives those transactions their real payee and moves
 * each remembered category to the payees it was picked for.
 *
 * Does nothing where there is nothing to repair. Delete it once every
 * database has been migrated with it. Must connect as fina_owner.
 */
export async function repairPayees(ownerUrl: string): Promise<void> {
  // Row-level security holds for fina_owner too: list the people, then work as each.
  const { db, close } = createAuthDb(ownerUrl, { max: 1 });
  try {
    for (const { id } of await db.select({ id: users.id }).from(users)) {
      await withUser(db, id, (tx) => repairFor(tx, id));
    }
  } finally {
    await close();
  }
}

async function repairFor(tx: Tx, userId: string): Promise<void> {
  const suspects = await tx
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        // Without a payee it is from before categories, and was never sorted.
        sql`${transactions.payee} is not null and ${transactions.description} ~* '[a-z]··[0-9]'`,
      ),
    );
  const wrong = suspects.filter((t) => payeeOf(t.description) !== t.payee);
  if (wrong.length === 0) return;

  const codes = [...new Set(wrong.flatMap((t) => t.payee ?? []))];
  const rules = await tx
    .delete(categoryRules)
    .where(and(eq(categoryRules.userId, userId), inArray(categoryRules.payee, codes)))
    .returning();
  for (const { payee: code, side, category, updatedAt } of rules) {
    for (const t of wrong) {
      const payee = payeeOf(t.description);
      const pickedFor =
        t.categoryChosen &&
        t.payee === code &&
        t.category === category &&
        sideOf(t.amountMinor) === side;
      if (!pickedFor || payee === null) continue;
      await tx
        .insert(categoryRules)
        .values({ userId, payee, side, category, updatedAt })
        .onConflictDoNothing();
    }
  }

  for (const t of await sortAll(tx, wrong)) {
    // sortAll() works out a category for all of them; one picked by hand stays.
    await tx
      .update(transactions)
      .set({ payee: t.payee, ...(!t.categoryChosen && { category: t.category }) })
      .where(eq(transactions.id, t.id));
  }
}
