import { categoryIds } from '@fina/domain';
import { z } from 'zod';
import { MAX_AMOUNT_MINOR, MoneyJson } from './money';

export const accountTypes = ['bank', 'card', 'cash', 'loan', 'wallet'] as const;
export type AccountType = (typeof accountTypes)[number];

/** Transactions in one page of a list. */
export const TRANSACTIONS_PAGE = 50;

const amount = MoneyJson.refine(
  ({ amountMinor: a }) => a > -MAX_AMOUNT_MINOR && a < MAX_AMOUNT_MINOR,
  { error: 'is beyond the limit' },
);

/** Postgres text cannot hold a NUL character. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !s.includes('\0'), { error: 'has a character that cannot be stored' });

const day = z.iso.date().refine((d) => d >= '1900-01-01', { error: 'is too long ago' });

/** The date in the time zone furthest ahead. A later one is in the future for everybody. */
const lastToday = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
const pastDay = day.refine((d) => d <= lastToday(), { error: 'is in the future' });

const accountFields = {
  name: text(60).min(1),
  /** The last four digits of the account or card number, never more. */
  last4: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
  /** The balance at the start of openingDate. Negative when money is owed. */
  openingBalance: amount,
  /** No transaction can be dated before this. */
  openingDate: pastDay,
};

export const NewAccount = z.object({ type: z.enum(accountTypes), ...accountFields });
/** The type stays: it decides what the sign of a balance means to the person. */
export const AccountChange = z.object(accountFields).partial();

export const Account = z.object({
  id: z.uuid(),
  type: z.enum(accountTypes),
  name: z.string(),
  last4: z.string().nullable(),
  openingBalance: MoneyJson,
  openingDate: z.iso.date(),
  /** The opening balance and every transaction. Negative when money is owed. */
  balance: MoneyJson,
});
export const AccountList = z.object({ accounts: z.array(Account) });

export const NewTransaction = z.object({
  accountId: z.uuid(),
  bookedOn: pastDay,
  /** Positive is money into the account, negative is money out. */
  amount: amount.refine((m) => m.amountMinor !== 0n, { error: 'must not be zero' }),
  description: text(200).min(1),
  notes: text(1000).nullable(),
});
export const TransactionChange = NewTransaction.partial();

export const Transaction = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  bookedOn: z.iso.date(),
  amount: MoneyJson,
  description: z.string(),
  notes: z.string().nullable(),
  /** Null when Fina could not tell and nobody picked one. */
  category: z.enum(categoryIds).nullable(),
});

export const CategoryChoice = z.object({
  category: z.enum(categoryIds),
  /** Use it for others with the same payee too: those there are, and those to come. */
  remember: z.boolean(),
});

export const AlikeTransactions = z.object({
  /** Who was paid or who paid. Null when the description does not say. */
  payee: z.string().nullable(),
  /** Others with that payee, the money going the same way, whose category was not picked by hand. */
  count: z.int(),
});

export const UnsortedCount = z.object({ count: z.int() });

const minorUnits = z.string().regex(/^\d{1,15}$/);

export const TransactionQuery = z.object({
  accountId: z.uuid().optional(),
  from: day.optional(),
  to: day.optional(),
  /** Minor units, whichever way the money went. */
  minAmount: minorUnits.optional(),
  maxAmount: minorUnits.optional(),
  /** "none" for the ones without a category. */
  category: z.enum([...categoryIds, 'none']).optional(),
  /** Looked for in the description and notes, ignoring case. */
  search: text(200).optional(),
  /** nextCursor from the page before. */
  cursor: z.string().max(100).optional(),
});

export const TransactionPage = z.object({
  /** Newest first. */
  transactions: z.array(Transaction),
  /** Null on the last page. */
  nextCursor: z.string().nullable(),
});
