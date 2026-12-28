import type { StatementColumns, StatementLayout, StatementReview } from '@fina/api-client';
import { showDay } from './day';

// Choosing which columns of a statement hold what, and how the result reads.

type Column = StatementLayout['columns'][number];

export interface ColumnsForm {
  date: number | null;
  dateOrder: StatementColumns['dateOrder'];
  description: number | null;
  /** One column for all amounts, or one for money out and one for money in. */
  kind: 'one' | 'two' | null;
  out: number | null;
  in: number | null;
  column: number | null;
  direction: number | null;
  plain: 'in' | 'out';
}

export function startColumns({ guess }: StatementLayout, isDebt: boolean): ColumnsForm {
  const { amount, ...rest } = guess;
  const empty = { out: null, in: null, column: null, direction: null };
  const plain = isDebt ? 'out' : 'in';
  return { ...rest, ...empty, plain, ...(amount ?? { kind: null }) };
}

export function readColumns(form: ColumnsForm): { value: StatementColumns } | { problem: string } {
  const { date, dateOrder, description, kind, column, direction, plain } = form;
  if (date === null) return { problem: 'Choose the column with the date.' };
  if (description === null) return { problem: 'Choose the column with the description.' };
  if (kind === null) return { problem: 'Say how the amounts are listed.' };
  let amount: StatementColumns['amount'];
  if (kind === 'two') {
    if (form.out === null) return { problem: 'Choose the column with money out.' };
    if (form.in === null) return { problem: 'Choose the column with money in.' };
    if (form.out === form.in) return { problem: 'Money out and money in need different columns.' };
    amount = { kind, out: form.out, in: form.in };
  } else {
    if (column === null) return { problem: 'Choose the column with the amount.' };
    amount = { kind, column, direction, plain };
  }
  return { value: { date, dateOrder, description, amount } };
}

export const columnName = ({ name, index }: Column): string =>
  name === '' ? `Column ${String(index + 1)}` : name;

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en-IN')} ${count === 1 ? one : many}`;
export const transactionCount = (count: number): string =>
  plural(count, 'transaction', 'transactions');

/** "1 Oct 2026 to 31 Dec 2026" */
export function period({ from, to }: StatementReview, locale: string): string {
  if (from === null || to === null) return '';
  return from === to ? showDay(from, locale) : `${showDay(from, locale)} to ${showDay(to, locale)}`;
}

/** What the person should know about lines that are treated specially. */
export function reviewNotes(review: StatementReview, start: string, locale: string): string[] {
  const { duplicates, beforeStart } = review;
  return [
    ...(duplicates > 0
      ? [`${transactionCount(duplicates)} already imported. Fina will skip ${them(duplicates)}.`]
      : []),
    ...(beforeStart > 0
      ? [
          `${plural(beforeStart, 'is', 'are')} from before ${showDay(start, locale)}, when this account starts. You will see ${them(beforeStart)} in the list, but the balance stays the same.`,
        ]
      : []),
  ];
}
const them = (count: number) => (count === 1 ? 'it' : 'them');

export const unreadReason: Record<StatementReview['unread'][number]['reason'], string> = {
  date: 'The date could not be read',
  amount: 'No amount, or one that could not be read',
  future: 'The date is in the future',
};

/** Whether the file needs a password, or another one. */
export function needsPassword(error: Error): boolean {
  const { code } = (error.cause ?? {}) as { code?: string };
  return code === 'PDF_LOCKED' || code === 'PDF_WRONG_PASSWORD';
}

export function importErrorText(error: Error): string {
  const { code } = (error.cause ?? {}) as { code?: string };
  switch (code) {
    case 'FILE_LOCKED':
      return 'This file has a password. Open it in Excel, save a copy without the password, and choose the copy.';
    case 'FILE_TOO_LONG':
      return 'This file is too long. Download a shorter period from your bank.';
    case 'FILE_NOT_READ':
      return 'Fina could not find a table in this file. Choose a statement from your bank, as PDF, Excel or CSV.';
    case 'PDF_LOCKED':
      return 'Enter the password for this PDF.';
    case 'PDF_WRONG_PASSWORD':
      return 'That password does not open this PDF. Check capital letters and try again.';
    case 'PDF_SCANNED':
      return 'This PDF is a scan or photo, which Fina cannot read. Download the statement from your bank instead.';
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return tooBig;
    case 'NOTHING_TO_IMPORT':
      return 'Everything in this file is already in the account.';
    case 'ACCOUNT_NOT_FOUND':
      return 'This account has been deleted.';
    case 'IMPORT_NOT_FOUND':
      return 'This import has already been undone.';
    default:
      return 'That did not work. Check your connection and try again.';
  }
}
export const tooBig = 'This file is over 5 MB. Download a shorter period from your bank.';
