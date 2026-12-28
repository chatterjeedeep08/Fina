import { boolean, char, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { citext } from './types';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: citext('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  /** Display name. Empty until the user gives one. */
  name: text('name').notNull().default(''),
  /** Required by Better Auth. Fina does not collect profile photos. */
  image: text('image'),
  /** ISO 3166-1 alpha-2, e.g. IN. Null until onboarding asks for it. */
  countryCode: char('country_code', { length: 2 }),
  /** Which regional cell holds this user's data, e.g. in or eu. */
  dataRegion: text('data_region').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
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
