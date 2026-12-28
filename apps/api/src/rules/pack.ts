import { eq, schema, type Tx } from '@fina/db';
import {
  jurisdictions,
  rulesOn,
  type Jurisdiction,
  type RuleParam,
  type RulesOnDate,
} from '@fina/jurisdictions';

const { ruleParams, users } = schema;

export interface JurisdictionPack extends Omit<Jurisdiction, 'rules'> {
  /** The rules in force on the day asked about. */
  rules: RulesOnDate;
}

/** Rules change only with a deploy, which starts a new process. */
const cache = new Map<string, RuleParam[]>();

async function rulesFor(tx: Tx, countryCode: string): Promise<RuleParam[]> {
  const cached = cache.get(countryCode);
  if (cached) return cached;
  const rows = await tx.select().from(ruleParams).where(eq(ruleParams.countryCode, countryCode));
  if (rows.length === 0) {
    throw new Error(`rule_params has no rows for ${countryCode}: run the migrate script`);
  }
  // Only seedRules() writes this table, from values of this type.
  const rules = rows.map(({ countryCode: _, ...rule }) => rule as RuleParam);
  cache.set(countryCode, rules);
  return rules;
}

/** YYYY-MM-DD where the user is. The Swedish locale writes dates that way. */
const dayIn = (timeZone: string, at: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone }).format(at);

/**
 * Everything that depends on the user's country, with the rules in force at
 * `at`. Null until they have chosen a country.
 */
export async function jurisdictionPack(
  tx: Tx,
  userId: string,
  at: Date = new Date(),
): Promise<JurisdictionPack | null> {
  const [user] = await tx
    .select({ countryCode: users.countryCode })
    .from(users)
    .where(eq(users.id, userId));
  const jurisdiction = jurisdictions.find((j) => j.countryCode === user?.countryCode);
  if (!jurisdiction) return null;
  const rules = await rulesFor(tx, jurisdiction.countryCode);
  return { ...jurisdiction, rules: rulesOn(rules, dayIn(jurisdiction.timeZone, at)) };
}
