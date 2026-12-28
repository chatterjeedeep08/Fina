import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { oneOf } from './types';
import { users } from './users';

const types = ['bank', 'card', 'cash', 'loan', 'wallet'] as const;

/**
 * Where a person keeps or owes money. (The table named accounts is Better
 * Auth's: sign-in providers.)
 *
 * The balance is never stored. It is opening_balance_minor plus every
 * transaction from opening_date on. Earlier ones are history that the opening
 * balance already includes. Money owed is negative.
 */
export const moneyAccounts = pgTable(
  'money_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type', { enum: types }).notNull(),
    name: text('name').notNull(),
    /** ISO 4217. Every transaction in the account is in it. */
    currency: char('currency', { length: 3 }).notNull(),
    /** The balance at the start of opening_date. */
    openingBalanceMinor: bigint('opening_balance_minor', { mode: 'bigint' }).notNull(),
    openingDate: date('opening_date', { mode: 'string' }).notNull(),
    /** The end of the account or card number. Never store more of it. */
    last4: char('last4', { length: 4 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('money_accounts_user_id_idx').on(t.userId),
    // What transactions refer to, so both rows belong to the same person.
    unique('money_accounts_id_user_id_key').on(t.id, t.userId),
    check('money_accounts_type_check', sql`${t.type} in (${oneOf(types)})`),
    check('money_accounts_last4_check', sql`${t.last4} ~ '^[0-9]{4}$'`),
  ],
);

/** One imported statement. Undoing it deletes the row, and its transactions with it. */
export const importBatches = pgTable(
  'import_batches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    accountId: uuid('account_id').notNull(),
    /** Without the long numbers banks put in it. The file itself is not kept. */
    fileName: text('file_name').notNull(),
    /** How many transactions it added. */
    count: integer('count').notNull(),
    /** A hash of the file's headings, to offer the same columns for the next one like it. */
    layout: text('layout'),
    /** StatementColumns in @fina/contracts. */
    columns: jsonb('columns').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'import_batches_account_fk',
      columns: [t.accountId, t.userId],
      foreignColumns: [moneyAccounts.id, moneyAccounts.userId],
    }).onDelete('cascade'),
    index('import_batches_user_idx').on(t.userId, t.createdAt),
    unique('import_batches_id_user_id_key').on(t.id, t.userId),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    accountId: uuid('account_id').notNull(),
    bookedOn: date('booked_on', { mode: 'string' }).notNull(),
    /** Positive is money into the account, negative is money out. In its currency. */
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    description: text('description').notNull(),
    notes: text('notes'),
    /** Who was paid or who paid, from the description, to find others like it. */
    payee: text('payee'),
    /** A CategoryId in @fina/domain. Null when none could be told. */
    category: text('category'),
    /** The person picked the category for this one. Nothing automatic changes it. */
    categoryChosen: boolean('category_chosen').notNull().default(false),
    /** The import that added it. Cleared if it is moved to another account. */
    importBatchId: uuid('import_batch_id'),
    /** Recognises it when a statement is imported again. Null when added by hand. */
    dedupeHash: text('dedupe_hash'),
    /** To the millisecond, so a list's cursor can carry it exactly. */
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Foreign keys are checked without row-level security. With account_id
    // alone, someone could add to another person's account.
    foreignKey({
      name: 'transactions_account_fk',
      columns: [t.accountId, t.userId],
      foreignColumns: [moneyAccounts.id, moneyAccounts.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'transactions_import_batch_fk',
      columns: [t.importBatchId, t.userId],
      foreignColumns: [importBatches.id, importBatches.userId],
    }).onDelete('cascade'),
    index('transactions_import_batch_idx').on(t.importBatchId),
    uniqueIndex('transactions_dedupe_key').on(t.userId, t.dedupeHash),
    // The order lists are shown in, for one account and for all of them.
    index('transactions_account_idx').on(t.accountId, t.bookedOn, t.createdAt, t.id),
    index('transactions_payee_idx').on(t.userId, t.payee),
    index('transactions_user_idx').on(t.userId, t.bookedOn, t.createdAt, t.id),
    check('transactions_amount_check', sql`${t.amountMinor} <> 0`),
  ],
);

const sides = ['in', 'out'] as const;

/**
 * Categories people chose for everything from one payee, one for each way the
 * money can go. They come before Fina's own rules.
 */
export const categoryRules = pgTable(
  'category_rules',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** As in transactions. */
    payee: text('payee').notNull(),
    side: text('side', { enum: sides }).notNull(),
    category: text('category').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.payee, t.side] }),
    check('category_rules_side_check', sql`${t.side} in (${oneOf(sides)})`),
  ],
);
