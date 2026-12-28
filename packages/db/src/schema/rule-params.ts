import { sql } from 'drizzle-orm';
import { char, check, date, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { jsonValue } from './types';

/**
 * Tax and savings figures by country, each with its dates and source. A copy
 * of the rules in @fina/jurisdictions, replaced on every migrate run: change
 * them there, not here. The same for everyone, so there is no user_id.
 */
export const ruleParams = pgTable(
  'rule_params',
  {
    /** ISO 3166-1 alpha-2. */
    countryCode: char('country_code', { length: 2 }).notNull(),
    key: text('key').notNull(),
    /** Its shape depends on the key: see RuleValues in @fina/jurisdictions. */
    value: jsonValue('value').notNull(),
    validFrom: date('valid_from').notNull(),
    /** The last day it applies. Null when no end is known. */
    validTo: date('valid_to'),
    sourceUrl: text('source_url').notNull(),
    sourceTitle: text('source_title').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.countryCode, t.key, t.validFrom] }),
    check('rule_params_dates_check', sql`${t.validTo} >= ${t.validFrom}`),
    check('rule_params_source_check', sql`${t.sourceUrl} like 'https://%'`),
  ],
);
