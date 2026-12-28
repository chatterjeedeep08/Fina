import { describe, expect, test } from 'vitest';
import { hideNumbers, parseAmount, parseDate, readLayout, readLines } from './statement';

describe('dates', () => {
  test.each([
    ['05/12/2026', '2026-12-05'],
    ['5-12-26', '2026-12-05'],
    ['05.12.2026', '2026-12-05'],
    ['05 Dec 2026', '2026-12-05'],
    ['05-DEC-26', '2026-12-05'],
    ['05Dec2026', '2026-12-05'],
    ['Dec 5, 2026', '2026-12-05'],
    ['2026-12-05', '2026-12-05'],
    ['2026-12-05T10:20:30', '2026-12-05'],
    ['05/12/2026 14:23:11', '2026-12-05'],
    ['12/31/2026', null],
    ['31/02/2026', null],
    ['1234.00', null],
    ['1,234.00', null],
    ['Total', null],
    ['', null],
  ])('%s is %s', (text, day) => {
    expect(parseDate(text, 'dayFirst')).toBe(day);
  });

  test('month first', () => {
    expect(parseDate('12/31/2026', 'monthFirst')).toBe('2026-12-31');
    expect(parseDate('05 Dec 2026', 'monthFirst')).toBe('2026-12-05');
    expect(parseDate('2026-12-05', 'monthFirst')).toBe('2026-12-05');
  });
});

describe('amounts', () => {
  test.each([
    ['1,23,456.50', 12345650n, null],
    ['₹ 500', 50000n, null],
    ['Rs. 20.5', 2050n, null],
    ['1234.5000', 123450n, null],
    ['-500.00', 50000n, 'out'],
    ['−500.00', 50000n, 'out'],
    ['500.00-', 50000n, 'out'],
    ['(500.00)', 50000n, 'out'],
    ['+500', 50000n, 'in'],
    ['1,234.00 Dr', 123400n, 'out'],
    ['1,234.00Cr.', 123400n, 'in'],
    ['1,234.00(Dr)', 123400n, 'out'],
    ['1.234,56', 123456n, null],
    ['12,50', 1250n, null],
    ['1,234', 123400n, null],
    ['0.00', 0n, null],
  ])('%s', (text, minor, says) => {
    expect(parseAmount(text, 'INR')).toEqual({ minor, says });
  });

  test.each(['', ' ', '-', '--'])('%j is empty', (text) => {
    expect(parseAmount(text, 'INR')).toBeNull();
  });

  test.each(['12.345', '1.234', 'UPI/123', '1.2.3', '999999999999999'])('%s is none', (text) => {
    expect(parseAmount(text, 'INR')).toBeUndefined();
  });
});

test.each([
  ['UPI-SHOP-9876543210@ybl-HDFC0001234-634512345678', 'UPI-SHOP-··3210@ybl-HDFC0001234-··5678'],
  ['Card 4111 1111 1111 1234', 'Card ··1234'],
  ['Card XXXXXXXXXXXX1234', 'Card ··1234'],
  ['Order 12345678 on 05122026', 'Order 12345678 on 05122026'],
])('hides the numbers in %s', (text, hidden) => {
  expect(hideNumbers(text)).toBe(hidden);
});

describe('which column is which', () => {
  const guess = (cells: string[], card = false) => readLayout([cells], { card }).guess;
  const two = (out: number, into: number) => ({ kind: 'two', out, in: into });
  // Headings as the banks are known to write them. Not yet checked against real files.
  test.each([
    [
      'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      { date: 0, description: 1, amount: two(4, 5) },
    ],
    [
      'S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount(INR),Deposit Amount(INR),Balance(INR)',
      { date: 2, description: 4, amount: two(5, 6) },
    ],
    [
      'Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance',
      { date: 0, description: 2, amount: two(4, 5) },
    ],
    ['Tran Date,CHQNO,PARTICULARS,DR,CR,BAL,SOL', { date: 0, description: 2, amount: two(3, 4) }],
    [
      'Sl. No.,Transaction Date,Value Date,Description,Chq / Ref No.,Amount,Dr / Cr,Balance,Dr / Cr',
      {
        date: 1,
        description: 3,
        amount: { kind: 'one', column: 5, direction: 6, plain: 'in' },
      },
    ],
  ])('%s', (headings, expected) => {
    expect(guess(headings.split(','))).toMatchObject(expected);
  });

  test('one column with both names is one column', () => {
    expect(guess(['Date', 'Narration', 'Withdrawal (Dr)/ Deposit (Cr)', 'Balance']).amount).toEqual(
      {
        kind: 'one',
        column: 2,
        direction: null,
        plain: 'in',
      },
    );
  });

  test('a card, where plain amounts are purchases', () => {
    expect(guess(['Date', 'Transaction Details', 'Intl. Amount', 'Amount'], true).amount).toEqual({
      kind: 'one',
      column: 3,
      direction: null,
      plain: 'out',
    });
  });

  test('without headings, dates are still found, and month first when only that fits', () => {
    const { columns, guess, signature } = readLayout(
      [
        ['My bank', ''],
        ['Tea', '12/05/2026', '-20', ''],
        ['Bus', '12/31/2026', '-30', ''],
      ],
      { card: false },
    );
    expect(guess).toEqual({
      date: 1,
      dateOrder: 'monthFirst',
      description: null,
      amount: null,
    });
    expect(columns).toEqual([
      { index: 0, name: '', examples: ['Tea', 'Bus'] },
      { index: 1, name: '', examples: ['12/05/2026', '12/31/2026'] },
      { index: 2, name: '', examples: ['-20', '-30'] },
    ]);
    expect(signature).toBeNull();
  });
});

describe('lines', () => {
  const where = { accountId: 'a', currency: 'INR' as const, lastDay: '2026-12-28' };
  const columns = {
    date: 0,
    dateOrder: 'dayFirst' as const,
    description: 1,
    amount: { kind: 'two' as const, out: 2, in: 3 },
  };
  const read = (...rows: string[][]) => readLines(rows, columns, where);

  test('headings and totals are passed over, half-read lines are reported', () => {
    const { lines, unread } = read(
      ['Account no', '123'],
      ['Date', 'Details', 'Out', 'In'],
      ['01/12/2026', 'Opening balance', '', ''],
      ['05/12/2026', '  Tea\n stall ', '20.00', '0.00'],
      ['06/12/2026', '', '', '1,000'],
      ['06/13/2026', 'Wrong day', '5', ''],
      ['07/12/2026', 'Both', '5', '5'],
      ['07/12/2027', 'Next year', '5', ''],
      ['', 'Total', '30', '1,000'],
    );
    expect(lines.map(({ hash: _, ...line }) => line)).toEqual([
      { bookedOn: '2026-12-05', amountMinor: -2000n, description: 'Tea stall' },
      { bookedOn: '2026-12-06', amountMinor: 100000n, description: 'No description' },
    ]);
    expect(unread.map((u) => [u.line, u.reason])).toEqual([
      [3, 'amount'],
      [6, 'date'],
      [7, 'amount'],
      [8, 'future'],
    ]);
  });

  test('the same transaction has the same hash in any file, and real repeats differ', () => {
    const tea = ['05/12/2026', 'UPI/TEA 1', '20', ''];
    const first = read(tea, tea).lines.map((l) => l.hash);
    const second = read(['04/12/2026', 'x', '1', ''], ['5-12-26', 'upi tea-1', '20.00', '0'], tea);
    expect(new Set(first).size).toBe(2);
    expect(second.lines.slice(1).map((l) => l.hash)).toEqual(first);
  });

  test.each([
    ['500', 'DR', -50000n],
    ['500', 'Cr', 50000n],
    ['500', '', 50000n],
    ['-500', '', -50000n],
    ['500 Dr', '', -50000n],
  ])('one amount column: %s %s', (amount, side, minor) => {
    const one = { kind: 'one' as const, column: 2, direction: 3, plain: 'in' as const };
    const row = ['05/12/2026', 'x', amount, side];
    expect(readLines([row], { ...columns, amount: one }, where).lines[0]?.amountMinor).toBe(minor);
  });
});
