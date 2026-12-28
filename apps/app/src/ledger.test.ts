import type { Account, Transaction } from '@fina/api-client';
import { formatMoney } from '@fina/domain';
import { describe, expect, test } from 'vitest';
import { dayToText, parseDay, showDay, today } from './day';
import {
  alikeText,
  amountText,
  balanceText,
  byDay,
  newTransaction,
  noFilters,
  readAccount,
  readFilters,
  readTransaction,
  startAccount,
  startTransaction,
  totalOf,
  type AccountForm,
} from './ledger';

const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' as const });
const account = (type: Account['type'], minor: string): Account => ({
  id: type,
  type,
  name: 'Mine',
  last4: null,
  openingBalance: inr(minor),
  openingDate: '2026-12-05',
  balance: inr(minor),
});
const bank = account('bank', '1000050');

describe('days', () => {
  test.each([
    ['5/12/2026', '2026-12-05'],
    ['05-12-2026', '2026-12-05'],
    [' 05122026 ', '2026-12-05'],
    ['29/02/2028', '2028-02-29'],
    ['29/02/2026', null],
    ['12/31/2026', null],
    ['5/12/26', null],
    ['', null],
  ])('%s is %s', (text, day) => {
    expect(parseDay(text)).toBe(day);
  });

  test('today is the local day, also just after midnight, and counts across years', () => {
    const newYear = new Date(2027, 0, 1, 0, 5);
    expect(today(0, newYear)).toBe('2027-01-01');
    expect(today(-1, newYear)).toBe('2026-12-31');
  });

  test('shown and typed forms', () => {
    expect(showDay('2026-12-05', 'en-IN')).toBe('5 Dec 2026');
    expect(dayToText('2026-12-05')).toBe('05/12/2026');
  });
});

describe('account form', () => {
  const filled: AccountForm = {
    type: 'bank',
    name: ' HDFC ',
    last4: '1234',
    amount: '10000.5',
    opposite: false,
    openingDay: '05/12/2026',
  };

  test.each([
    ['bank', false, '1000050'],
    ['bank', true, '-1000050'],
    ['card', false, '-1000050'],
    ['card', true, '1000050'],
    ['loan', false, '-1000050'],
    // Ticked for a bank account, before changing the kind to one without the box.
    ['loan', true, '-1000050'],
    ['cash', true, '1000050'],
  ] as const)('%s, opposite %s, is saved as %s', (type, opposite, minor) => {
    expect(readAccount({ ...filled, type, opposite }, 'INR')).toMatchObject({
      value: { name: 'HDFC', openingBalance: inr(minor), openingDate: '2026-12-05' },
    });
  });

  test.each(['bank', 'card', 'cash', 'loan', 'wallet'] as const)(
    'a saved %s comes back unchanged',
    (type) => {
      for (const minor of ['-1000050', '0', '1000050']) {
        // These two have no box for the other sign.
        if ((type === 'cash' || type === 'wallet') && minor.startsWith('-')) continue;
        if (type === 'loan' && minor === '1000050') continue;
        const saved = account(type, minor);
        expect(readAccount(startAccount(saved), 'INR')).toMatchObject({
          value: { openingBalance: inr(minor), openingDate: saved.openingDate },
        });
      }
    },
  );

  test.each([
    [{ type: null }, 'kind'],
    [{ name: ' ' }, 'name'],
    [{ last4: '12' }, 'four'],
    [{ amount: '' }, 'amount'],
    [{ openingDay: '31/02/2026' }, 'day, month'],
    [{ openingDay: dayToText(today(1)) }, 'future'],
  ])('%o is asked about', (change, word) => {
    expect(readAccount({ ...filled, ...change }, 'INR')).toEqual({
      problem: expect.stringContaining(word) as string,
    });
  });

  test('cash keeps no number', () => {
    expect(readAccount({ ...filled, type: 'cash' }, 'INR')).toMatchObject({
      value: { last4: null },
    });
  });
});

describe('transaction form', () => {
  const saved: Transaction = {
    id: 't',
    accountId: 'bank',
    bookedOn: '2026-12-06',
    amount: inr('-2050'),
    description: 'Tea',
    notes: null,
    category: null,
  };

  test('a saved one comes back unchanged, out and in', () => {
    for (const amount of [inr('-2050'), inr('2050')]) {
      const { id: _, category: __, ...rest } = { ...saved, amount };
      expect(readTransaction(startTransaction({ ...saved, amount }), [bank], 'en-IN')).toEqual({
        value: rest,
      });
    }
  });

  test('a new one starts in the account it was opened from, or the only one', () => {
    const cash = account('cash', '0');
    expect(newTransaction([bank]).accountId).toBe('bank');
    expect(newTransaction([bank, cash]).accountId).toBeNull();
    expect(newTransaction([bank, cash], 'cash').accountId).toBe('cash');
  });

  test.each([
    [{ accountId: null }, 'account'],
    [{ amount: '0' }, 'above zero'],
    [{ description: ' ' }, 'what it was for'],
    [{ day: 'yesterday' }, 'day, month'],
    [{ day: dayToText(today(1)) }, 'future'],
    [{ day: '04/12/2026' }, 'Mine starts on 5 Dec 2026'],
  ])('%o is asked about', (change, word) => {
    const form = { ...startTransaction(saved), ...change };
    expect(readTransaction(form, [bank], 'en-IN')).toEqual({
      problem: expect.stringContaining(word) as string,
    });
  });
});

test('an imported transaction from before the account starts can be changed', () => {
  const old: Transaction = {
    id: 't',
    accountId: 'bank',
    bookedOn: '2026-11-30',
    amount: inr('-100'),
    description: 'Rent',
    notes: null,
    category: null,
  };
  const form = { ...startTransaction(old), description: 'November rent' };
  expect(readTransaction(form, [bank], 'en-IN', old)).toHaveProperty('value');
  const moved = { ...form, day: '29/11/2026' };
  expect(readTransaction(moved, [bank], 'en-IN', old)).toHaveProperty('problem');
});

test('filters send only what was filled in', () => {
  expect(readFilters(noFilters, 'INR')).toEqual({ value: {} });
  expect(
    readFilters(
      { accountId: 'a', category: 'none', from: '1/12/2026', to: '', min: '100', max: '200.5' },
      'INR',
    ),
  ).toEqual({
    value: {
      accountId: 'a',
      category: 'none',
      from: '2026-12-01',
      minAmount: '10000',
      maxAmount: '20050',
    },
  });
  expect(readFilters({ ...noFilters, to: '1/13/2026' }, 'INR')).toHaveProperty('problem');
  expect(readFilters({ ...noFilters, min: '2', max: '1' }, 'INR')).toHaveProperty('problem');
  expect(readFilters({ ...noFilters, from: '2/1/2026', to: '1/1/2026' }, 'INR')).toHaveProperty(
    'problem',
  );
});

test('balances say who owes whom, and the total takes debts off', () => {
  const card = account('card', '-250000');
  expect(balanceText(bank, 'en-IN')).toBe('₹10,000.50');
  expect(balanceText(account('bank', '-100'), 'en-IN')).toBe('-₹1.00');
  expect(balanceText(card, 'en-IN')).toBe('₹2,500.00 owed');
  expect(balanceText(account('card', '100'), 'en-IN')).toBe('₹1.00 in credit');
  expect(balanceText(account('loan', '0'), 'en-IN')).toBe('₹0.00');
  expect(formatMoney(totalOf([bank, card], 'INR'), 'en-IN')).toBe('₹7,500.50');
  expect(amountText(inr('100'), 'en-IN')).toBe('+₹1.00');
  expect(amountText(inr('-100'), 'en-IN')).toBe('-₹1.00');
});

test('transactions are grouped by day in the order given', () => {
  const on = (id: string, bookedOn: string) => ({ id, bookedOn }) as Transaction;
  expect(byDay([on('a', '2'), on('b', '2'), on('c', '1')])).toEqual([
    { day: '2', data: [on('a', '2'), on('b', '2')] },
    { day: '1', data: [on('c', '1')] },
  ]);
});

test('remembering a category says whom it is for and what else changes', () => {
  expect(alikeText({ payee: null, count: 0 })).toBeNull();
  expect(alikeText({ payee: 'lake stores', count: 0 })).toBe(
    'Use it for new transactions with “lake stores”',
  );
  expect(alikeText({ payee: 'lake stores', count: 1 })).toContain('and 1 other already here');
  expect(alikeText({ payee: 'lake stores', count: 12 })).toContain('and 12 others already here');
});
