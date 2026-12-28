import { z } from 'zod';
import { MoneyJson } from './money';
import { Transaction } from './ledger';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Lines in one file. A busy account has a few hundred a month. */
export const MAX_FILE_LINES = 10_000;
/** The longest base64 text for a file of that size. */
export const MAX_FILE_TEXT = Math.ceil(MAX_FILE_BYTES / 3) * 4;

/** A position in the file's lines, from 0. */
const column = z.int().min(0).max(199);

/** Which columns of a statement hold what, and how to read them. */
export const StatementColumns = z.object({
  date: column,
  /** Whether 05/12 is 5 December or May 12. Dates with the year first or a month's name need neither. */
  dateOrder: z.enum(['dayFirst', 'monthFirst']),
  description: column,
  amount: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('two'), out: column, in: column }),
    z.object({
      kind: z.literal('one'),
      column,
      /** A column that says Dr or Cr. The amount itself may say so too. */
      direction: column.nullable(),
      /** Where the money goes when an amount has no sign and nothing says Dr or Cr. */
      plain: z.enum(['in', 'out']),
    }),
  ]),
});

const file = {
  accountId: z.uuid(),
  /** The file itself, in base64. It is read and never kept. */
  file: z.string().min(1).max(MAX_FILE_TEXT),
  /** Opens a PDF that has one. Used to read the file and never kept. */
  password: z.string().min(1).max(200).optional(),
};

export const StatementFile = z.object(file);
export const StatementLayout = z.object({
  columns: z.array(
    z.object({
      index: column,
      /** The column's heading. Empty when the file has none. */
      name: z.string(),
      examples: z.array(z.string()),
    }),
  ),
  /** Our reading of the headings, or the columns chosen last time. Null where unsure. */
  guess: z.object({
    date: column.nullable(),
    dateOrder: StatementColumns.shape.dateOrder,
    description: column.nullable(),
    amount: StatementColumns.shape.amount.nullable(),
  }),
});

export const StatementCheck = z.object({
  ...file,
  columns: StatementColumns,
  /** Import lines that have the date and amount of a transaction added by hand. */
  includeMatches: z.boolean(),
});

export const StatementReview = z.object({
  /** What an import would add. */
  count: z.int(),
  moneyIn: MoneyJson,
  moneyOut: MoneyJson,
  /** The first and last day among them. Null when there are none. */
  from: z.iso.date().nullable(),
  to: z.iso.date().nullable(),
  /** Some of them, in the file's order. */
  sample: z.array(Transaction.pick({ bookedOn: true, amount: true, description: true })),
  /** Dated before the account's start date, so they do not move its balance. */
  beforeStart: z.int(),
  /** Left out: imported before. */
  duplicates: z.int(),
  /** Same date and amount as a transaction added by hand. Left out unless includeMatches. */
  matches: z.int(),
  /** Lines that look like transactions but cannot be read. */
  unreadCount: z.int(),
  /** The first of them. */
  unread: z.array(
    z.object({
      line: z.int(),
      text: z.string(),
      reason: z.enum(['date', 'amount', 'future']),
    }),
  ),
});

export const NewImport = z.object({ ...StatementCheck.shape, fileName: z.string().max(500) });

export const Import = z.object({
  id: z.uuid(),
  accountId: z.uuid(),
  /** Long numbers in it are cut to their last four digits. */
  fileName: z.string(),
  /** How many transactions it added. */
  count: z.int(),
  importedAt: z.iso.datetime(),
});
export const ImportList = z.object({ imports: z.array(Import) });
export const ImportQuery = z.object({ accountId: z.uuid() });
