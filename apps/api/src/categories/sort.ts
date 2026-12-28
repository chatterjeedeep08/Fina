import { and, inArray, isNull, schema, eq, sql, type Tx } from '@fina/db';
import { isCategory, type CategoryId } from '@fina/domain';
import { india } from '@fina/jurisdictions';
import { payeeOf } from './describe';
import { categoryGuesser } from './guess';

const { categoryRules, transactions } = schema;

// The only country so far, as for consents.
const guess = categoryGuesser(india);

export const sideOf = (amountMinor: bigint) => (amountMinor > 0n ? 'in' : 'out');

/** For reading the column: a category that has since been removed counts as none. */
export const toCategory = (stored: string | null): CategoryId | null =>
  isCategory(stored) ? stored : null;

interface Sortable {
  description: string;
  amountMinor: bigint;
}

/** Payees in one query. Postgres takes 65,535 parameters at most. */
const CHUNK = 1000;

/** The payee and category of each: what the person chose for that payee before, or else a guess. */
export async function sortAll<T extends Sortable>(
  tx: Tx,
  items: T[],
): Promise<(T & { payee: string | null; category: CategoryId | null })[]> {
  const named = items.map((item) => ({ ...item, payee: payeeOf(item.description) }));
  const payees = [...new Set(named.flatMap(({ payee }) => payee ?? []))];
  const chosen = new Map<string, CategoryId | null>();
  const key = (side: string, payee: string) => `${side} ${payee}`;
  for (let i = 0; i < payees.length; i += CHUNK) {
    const rules = await tx
      .select()
      .from(categoryRules)
      .where(inArray(categoryRules.payee, payees.slice(i, i + CHUNK)));
    for (const r of rules) chosen.set(key(r.side, r.payee), toCategory(r.category));
  }
  return named.map((item) => ({
    ...item,
    category:
      (item.payee === null ? null : chosen.get(key(sideOf(item.amountMinor), item.payee))) ??
      guess(item.description, item.amountMinor),
  }));
}

/** Transactions with the same payee, the money going the same way, that nobody picked a category for. */
export const alike = (payee: string, amountMinor: bigint) =>
  and(
    eq(transactions.payee, payee),
    sql`sign(${transactions.amountMinor}) = ${amountMinor > 0n ? 1 : -1}`,
    eq(transactions.categoryChosen, false),
  );

export const unsorted = isNull(transactions.category);
