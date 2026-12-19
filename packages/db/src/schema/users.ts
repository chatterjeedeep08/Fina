import { char, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { citext } from './types';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: citext('email').notNull().unique(),
  /** ISO 3166-1 alpha-2, e.g. IN. */
  countryCode: char('country_code', { length: 2 }).notNull(),
  /** Which regional cell holds this user's data, e.g. in or eu. */
  dataRegion: text('data_region').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** BCP 47 tag, e.g. en-IN. */
  locale: text('locale').notNull(),
  /** ISO 4217, e.g. INR. */
  currency: char('currency', { length: 3 }).notNull(),
});
