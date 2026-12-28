import {
  MAX_AMOUNT_MINOR,
  type StatementColumns,
  type StatementLayout,
  type StatementReview,
} from '@fina/contracts';
import { MINOR_UNIT_EXPONENT, type CurrencyCode } from '@fina/domain';
import { createHash } from 'node:crypto';
import type { z } from 'zod';

type Columns = z.infer<typeof StatementColumns>;
type Layout = z.infer<typeof StatementLayout>;
type Unread = z.infer<typeof StatementReview>['unread'][number];

// Dates

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A date as banks write it, with or without a time after it, to "2026-12-05". */
export function parseDate(text: string, order: Columns['dateOrder']): string | null {
  const match =
    /^(\d{1,4}|[a-z]{3,9})[-/. ]*(\d{1,2}|(?<![a-z])[a-z]{3,9})[-/., ]+(\d{4}|\d{1,2})(?:[T, ].*)?$/i.exec(
      text.trim(),
    ) ?? /^(\d{1,2})[-/. ]*([a-z]{3,9})[-/., ]*(\d{4}|\d{2})(?:[T, ].*)?$/i.exec(text.trim());
  if (!match) return null;
  const [a, b, c] = match.slice(1) as [string, string, string];
  let day, month, year;
  if (/^\d{4}$/.test(a)) [year, month, day] = [a, b, c];
  else if (/^[a-z]/i.test(a) || (order === 'monthFirst' && /^\d/.test(b))) {
    [month, day, year] = [a, b, c];
  } else [day, month, year] = [a, b, c];
  if (a.length === 3 && /^\d/.test(a)) return null;
  const m = /^\d/.test(month) ? Number(month) : MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
  const y = year.length === 2 ? 2000 + Number(year) : Number(year);
  if (y < 1900) return null;
  const date = new Date(Date.UTC(y, m - 1, Number(day)));
  // Date.UTC turns 31 February into 3 March.
  const real = date.getUTCMonth() === m - 1 && date.getUTCDate() === Number(day);
  return real ? date.toISOString().slice(0, 10) : null;
}

// Amounts

interface Amount {
  /** Never negative. */
  minor: bigint;
  /** From a minus sign, brackets, Dr or Cr. */
  says: 'in' | 'out' | null;
}

const sideOf = (text: string): Amount['says'] => {
  if (/^(dr|d|debit|debited|withdrawal|out|-)\.?$/i.test(text)) return 'out';
  if (/^(cr|c|credit|credited|deposit|in|\+)\.?$/i.test(text)) return 'in';
  return null;
};

/** An amount as banks write it. Null when the cell is empty, undefined when it is no amount. */
export function parseAmount(text: string, currency: CurrencyCode): Amount | null | undefined {
  let s = text
    .replace(/[\s\p{Cf}]/gu, '')
    .replace(/−/g, '-')
    .replace(/₹|€|\$|rs\.?|inr|eur|usd/gi, '');
  if (s === '' || /^-+$/.test(s)) return null;
  let says: Amount['says'] = null;
  const mark = /(?<=\d\)?)\(?(dr|cr|d|c)\.?\)?$/i.exec(s) ?? /^(dr|cr)\.?(?=\d)/i.exec(s);
  if (mark) {
    says = sideOf(mark[1] ?? '');
    s = s.replace(mark[0], '');
  }
  const signed = /^(?:\((.+)\)|-(.+)|(.+)-|\+(.+))$/.exec(s);
  if (signed) {
    says ??= signed[4] === undefined ? 'out' : 'in';
    s = signed.slice(1).find(Boolean) ?? '';
  }
  // "1.234,56" and "12,50". Everywhere else the comma groups digits.
  if (/^\d+,\d{1,2}$|^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) {
    s = s.replaceAll('.', '').replace(',', '.');
  }
  const match = /^(\d[\d,]*)?(?:\.(\d*))?$/.exec(s);
  if (!match || !/\d/.test(s)) return undefined;
  const exponent = MINOR_UNIT_EXPONENT[currency];
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (fraction.length > exponent) return undefined;
  const minor = BigInt((match[1] ?? '0').replaceAll(',', '') + fraction.padEnd(exponent, '0'));
  return minor < MAX_AMOUNT_MINOR ? { minor, says } : undefined;
}

/** The signed amount of a line. Null when it has none, undefined when it cannot be told. */
function amountOf(
  cell: (index: number) => string,
  how: Columns['amount'],
  currency: CurrencyCode,
): bigint | null | undefined {
  if (how.kind === 'two') {
    const out = parseAmount(cell(how.out), currency);
    const into = parseAmount(cell(how.in), currency);
    if (out === undefined || into === undefined) return undefined;
    const [o, i] = [out?.minor ?? 0n, into?.minor ?? 0n];
    if (o !== 0n && i !== 0n) return undefined;
    return i - o || null;
  }
  const amount = parseAmount(cell(how.column), currency);
  if (!amount) return amount;
  const told = how.direction === null ? null : sideOf(cell(how.direction));
  const side = told ?? amount.says ?? how.plain;
  return (side === 'in' ? amount.minor : -amount.minor) || null;
}

// Descriptions

/**
 * Account, card and payment reference numbers, cut to their last four digits.
 * Fina never stores more of them. Mobile numbers in UPI IDs are cut too.
 */
export const hideNumbers = (text: string): string =>
  text
    .replace(/\b\d{4}(?:[ -]\d{4}){2}[ -](\d{4})\b/g, '··$1')
    .replace(/[\dX*]{5,}(\d{4})(?!\d)/gi, '··$1');

const MAX_DESCRIPTION = 200;
const describe = (text: string) =>
  hideNumbers(text.replace(/[\s\0]+/g, ' ').trim())
    .slice(0, MAX_DESCRIPTION)
    .trim() || 'No description';

// Lines

export interface StatementLine {
  bookedOn: string;
  amountMinor: bigint;
  description: string;
  /**
   * The same for the same transaction in any file from this account. Two that
   * are alike in every way are told apart by their order on the day.
   */
  hash: string;
}

/**
 * The transactions in a file's lines. Lines without a date in the date column
 * (headings, addresses, totals) are passed over; `unread` has the ones that
 * have a date or an amount but not both.
 */
export function readLines(
  rows: string[][],
  columns: Columns,
  { accountId, currency, lastDay }: { accountId: string; currency: CurrencyCode; lastDay: string },
): { lines: StatementLine[]; unread: Unread[] } {
  const lines: StatementLine[] = [];
  const unread: Unread[] = [];
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const cell = (i: number) => row[i] ?? '';
    const bookedOn = parseDate(cell(columns.date), columns.dateOrder);
    const amountMinor = amountOf(cell, columns.amount, currency);
    if (bookedOn === null && (cell(columns.date) === '' || !amountMinor)) return;
    const reason =
      bookedOn === null ? 'date' : !amountMinor ? 'amount' : bookedOn > lastDay ? 'future' : null;
    if (bookedOn === null || !amountMinor || reason) {
      const text = row.filter(Boolean).join(' · ').slice(0, MAX_DESCRIPTION);
      unread.push({ line: index + 1, text, reason: reason ?? 'amount' });
      return;
    }
    const text = cell(columns.description);
    const same = [
      accountId,
      bookedOn,
      amountMinor,
      text
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, ''),
    ].join('|');
    const nth = (seen.get(same) ?? 0) + 1;
    seen.set(same, nth);
    lines.push({
      bookedOn,
      amountMinor,
      description: describe(text),
      hash: createHash('sha256')
        .update(`${same}|${String(nth)}`)
        .digest('hex'),
    });
  });
  return { lines, unread };
}

// Columns

const heading = {
  date: /\bdate\b|\bdt\b/,
  valueDate: /value/,
  description: /narration|description|particulars|details|remarks|payee|merchant/,
  direction:
    /\b(dr|debit)\b\W*(or\W*)?\b(cr|credit)\b|\bcr\b\W*\bdr\b|^type$|^transaction type$|sign$/,
  out: /withdraw|debit|\bdr\b|paid out|money out/,
  in: /deposit|credit|\bcr\b|paid in|money in/,
  amount: /amount|\bamt\b/,
  notAmount: /balance|intl|international|foreign/,
};

type Guess = Layout['guess'];

function guessFromHeadings(cells: string[], card: boolean): Omit<Guess, 'dateOrder'> {
  const names = cells.map((c) => c.toLowerCase());
  const find = (test: (name: string) => boolean) => {
    const index = names.findIndex(test);
    return index === -1 ? null : index;
  };
  const money = (n: string) => !heading.notAmount.test(n) && !heading.direction.test(n);
  const out = find((n) => money(n) && heading.out.test(n) && !heading.in.test(n));
  const into = find((n) => money(n) && heading.in.test(n) && !heading.out.test(n));
  const column =
    find((n) => money(n) && heading.amount.test(n)) ??
    // "Withdrawal (Dr)/ Deposit (Cr)"
    find((n) => money(n) && heading.out.test(n) && heading.in.test(n));
  return {
    date:
      find((n) => heading.date.test(n) && !heading.valueDate.test(n)) ??
      find((n) => heading.date.test(n)),
    description: find((n) => heading.description.test(n)),
    amount:
      out !== null && into !== null
        ? { kind: 'two', out, in: into }
        : column !== null
          ? {
              kind: 'one',
              column,
              direction: find((n) => heading.direction.test(n)),
              // Card statements list purchases as plain numbers.
              plain: card ? 'out' : 'in',
            }
          : null,
  };
}

/** Whether these are the headings of a table of transactions. */
export function headingsFit(cells: string[]): boolean {
  const { date, amount } = guessFromHeadings(cells, false);
  return date !== null && amount !== null;
}

/**
 * The file's columns with examples, and a first guess at which is which.
 * `signature` is the same for every file with these headings.
 */
export function readLayout(
  rows: string[][],
  { card }: { card: boolean },
): Layout & { signature: string | null } {
  const headingAt = rows.findIndex(headingsFit);
  const headings = rows[headingAt] ?? [];
  const body = rows.slice(headingAt + 1);

  const dates = (index: number, order: Columns['dateOrder']) =>
    body.filter((row) => parseDate(row[index] ?? '', order) !== null).length;
  const width = body.reduce((most, row) => Math.max(most, row.length), 0);
  const indexes = Array.from({ length: width }, (_, i) => i);

  const guess = guessFromHeadings(headings, card);
  if (guess.date === null) {
    const counts = indexes.map((i) => Math.max(dates(i, 'dayFirst'), dates(i, 'monthFirst')));
    const most = Math.max(0, ...counts);
    guess.date = most === 0 ? null : counts.indexOf(most);
  }
  const { date } = guess;
  const monthFirst = date !== null && dates(date, 'monthFirst') > dates(date, 'dayFirst');
  const dateOrder = monthFirst ? 'monthFirst' : 'dayFirst';

  const dated = body.filter((r) => date !== null && parseDate(r[date] ?? '', dateOrder) !== null);
  const columns = indexes.flatMap((index) => {
    const values = (dated.length > 0 ? dated : body).map((r) => r[index] ?? '').filter(Boolean);
    const name = headings[index] ?? '';
    if (values.length === 0 && name === '') return [];
    const examples = [...new Set(values)].slice(0, 3).map((v) => v.slice(0, 60));
    return [{ index, name: name.slice(0, 60), examples }];
  });
  const signature =
    headingAt === -1
      ? null
      : createHash('sha256').update(headings.join('|').toLowerCase()).digest('hex');
  return { columns, guess: { ...guess, dateOrder }, signature };
}
