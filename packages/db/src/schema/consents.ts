import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

const purposes = [
  'terms',
  'privacy',
  'ai_processing',
  'age_18_plus',
  'analytics',
  'marketing',
] as const;
const sources = ['signup', 'settings'] as const;

const oneOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));

/**
 * Every consent decision, one row each. Rows are only ever added: saying no
 * later is a new row with granted = false, and the newest row for a purpose is
 * the one that counts.
 */
export const consents = pgTable(
  'consents',
  {
    /** Rising, so it orders decisions made in the same instant. */
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose', { enum: purposes }).notNull(),
    /** Which wording was on screen, from @fina/jurisdictions. */
    version: text('version').notNull(),
    granted: boolean('granted').notNull(),
    /** Where the person decided. */
    source: text('source', { enum: sources }).notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('consents_latest_idx').on(t.userId, t.purpose, t.id.desc()),
    check('consents_purpose_check', sql`${t.purpose} in (${oneOf(purposes)})`),
    check('consents_source_check', sql`${t.source} in (${oneOf(sources)})`),
  ],
);
