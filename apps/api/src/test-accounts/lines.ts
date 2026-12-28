import { MONTHS, rupeesToMinor } from './people';

export interface Line {
  /** YYYY-MM-DD */
  bookedOn: string;
  amountMinor: bigint;
  description: string;
}

/** The first day of a covered month, from 0. The last month is the current one. */
export function monthStart(today: string, month: number): string {
  const [year = 0, thisMonth = 0] = today.split('-').map(Number);
  return new Date(Date.UTC(year, thisMonth - MONTHS + month, 1)).toISOString().slice(0, 10);
}

/**
 * Lines written as "day | amounts | description", for every month up to
 * today, oldest first. Either one amount for all months or one for each, with
 * "-" in months without it. {ref} becomes a made-up 12-digit reference.
 */
export function readLines(text: string, today: string): Line[] {
  let ref = 600_000_000_000;
  return text
    .trim()
    .split('\n')
    .flatMap((row) => {
      const [day = '', amounts = '', description = ''] = row.split('|').map((s) => s.trim());
      const each = amounts.split(/\s+/);
      if (each.length !== 1 && each.length !== MONTHS) throw new Error(`wrong months: ${row}`);
      return Array.from({ length: MONTHS }, (_, month) => ({
        bookedOn: monthStart(today, month).slice(0, 8) + day.padStart(2, '0'),
        amount: each[each.length === 1 ? 0 : month] ?? '-',
        description,
      }));
    })
    .filter((line) => line.amount !== '-' && line.bookedOn <= today)
    .sort((a, b) => a.bookedOn.localeCompare(b.bookedOn))
    .map(({ bookedOn, amount, description }) => ({
      bookedOn,
      amountMinor: rupeesToMinor(amount),
      description: description.replaceAll('{ref}', () => String((ref += 7_654_321))),
    }));
}

const rupees = (minor: bigint) =>
  `${String(minor / 100n)}.${String(minor % 100n).padStart(2, '0')}`;

/** A statement as a bank would export it. Its columns are STATEMENT_COLUMNS. */
export function toStatement(lines: Line[]): string {
  const rows = lines.map(({ bookedOn, amountMinor: minor, description }) =>
    [
      bookedOn.split('-').reverse().join('/'),
      description,
      minor < 0n ? rupees(-minor) : '',
      minor > 0n ? rupees(minor) : '',
    ].join(','),
  );
  return ['Date,Narration,Withdrawal Amt.,Deposit Amt.', ...rows, ''].join('\n');
}

export const STATEMENT_COLUMNS = {
  date: 0,
  dateOrder: 'dayFirst',
  description: 1,
  amount: { kind: 'two', out: 2, in: 3 },
} as const;
