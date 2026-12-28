import type { StatementLayout, StatementReview } from '@fina/api-client';
import { describe, expect, test } from 'vitest';
import { columnName, period, readColumns, reviewNotes, startColumns } from './statement';

const layout = (amount: StatementLayout['guess']['amount']): StatementLayout => ({
  columns: [],
  guess: { date: 0, dateOrder: 'dayFirst', description: 1, amount },
});

describe('choosing columns', () => {
  test.each([
    { kind: 'two', out: 2, in: 3 } as const,
    { kind: 'one', column: 2, direction: null, plain: 'out' } as const,
  ])('a full guess can be used as it is: $kind', (amount) => {
    const guess = layout(amount);
    expect(readColumns(startColumns(guess, false))).toEqual({ value: guess.guess });
  });

  test('says what is still missing', () => {
    const form = startColumns(layout(null), true);
    expect(form.plain).toBe('out');
    const problem = (change: object) => readColumns({ ...form, ...change });
    expect(problem({ date: null })).toEqual({ problem: 'Choose the column with the date.' });
    expect(problem({})).toEqual({ problem: 'Say how the amounts are listed.' });
    expect(problem({ kind: 'two', out: 2 })).toHaveProperty('problem');
    expect(problem({ kind: 'two', out: 2, in: 2 })).toHaveProperty('problem');
    expect(problem({ kind: 'one' })).toHaveProperty('problem');
  });

  test('a column without a heading is counted from 1', () => {
    expect(columnName({ index: 0, name: '', examples: [] })).toBe('Column 1');
  });
});

test('the review in words', () => {
  const inr = { amountMinor: '0', currency: 'INR' as const };
  const review: StatementReview = {
    count: 5,
    moneyIn: inr,
    moneyOut: inr,
    from: '2026-10-01',
    to: '2026-12-05',
    sample: [],
    beforeStart: 1,
    duplicates: 1200,
    matches: 0,
    unreadCount: 0,
    unread: [],
  };
  expect(period(review, 'en-IN')).toBe('1 Oct 2026 to 5 Dec 2026');
  expect(reviewNotes(review, '2026-12-01', 'en-IN')).toEqual([
    '1,200 transactions already imported. Fina will skip them.',
    '1 is from before 1 Dec 2026, when this account starts. You will see it in the list, but the balance stays the same.',
  ]);
  expect(reviewNotes({ ...review, duplicates: 0, beforeStart: 0 }, '2026-12-01', 'en-IN')).toEqual(
    [],
  );
});
