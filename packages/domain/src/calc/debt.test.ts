import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Money } from '../money';
import { debtPayoff, type Debt, type DebtPlan } from './debt';
import { rupees } from './testing';

const debt = (id: string, balance: number, annualRate: string, minimum: number): Debt => ({
  id,
  balance: rupees(balance),
  annualRate,
  minimum: rupees(minimum),
});
const plan = (debts: Debt[], budget: number) => {
  const result = debtPayoff({ debts, monthlyBudget: rupees(budget), from: '2027-01-01' });
  if (result.outcome !== 'planned') throw new Error('expected a plan');
  return result;
};
const cleared = (p: DebtPlan) =>
  p.outcome === 'paid_off' ? p.debts.map((d) => [d.id, d.months, d.interest]) : p.outcome;

// The examples are worked out in examples/debts.md.
const card = debt('card', 80000, '36', 4000);
const personal = debt('personal', 200000, '14', 6000);
const bike = debt('bike', 40000, '10', 2000);

describe('debtPayoff', () => {
  test('example D1: a card, a personal loan and a bike loan on ₹20,000 a month', () => {
    const result = plan([bike, personal, card], 20000);
    expect(cleared(result.avalanche)).toEqual([
      ['card', 8, rupees('10633.58')],
      ['personal', 18, rupees('27869.28')],
      ['bike', 19, rupees('3796.54')],
    ]);
    expect(cleared(result.snowball)).toEqual([
      ['bike', 5, rupees('854.37')],
      ['card', 10, rupees('17109.78')],
      ['personal', 19, rupees('30244.42')],
    ]);
    expect(result.avalanche).toMatchObject({
      months: 19,
      date: '2028-08-01',
      totalInterest: rupees('42299.40'),
    });
    expect(result.minimumsOnly).toMatchObject({ months: 43, totalInterest: rupees('102692.06') });
    expect(result.interestSaved).toEqual({
      avalanche: rupees('60392.66'),
      snowball: rupees('54483.49'),
    });
    expect(result.stuckOnMinimum).toEqual([]);
  });

  test('example D2: two cards on ₹15,000 a month', () => {
    const result = plan([debt('a', 150000, '42', 7500), debt('b', 60000, '12', 3000)], 15000);
    expect(cleared(result.avalanche)).toEqual([
      ['a', 17, rupees('50741.15')],
      ['b', 18, rupees('6892.03')],
    ]);
    expect(cleared(result.snowball)).toEqual([
      ['b', 9, rupees('2857.16')],
      ['a', 19, rupees('68304.55')],
    ]);
    expect(result.minimumsOnly).toMatchObject({ months: 35, totalInterest: rupees('119764.35') });
  });

  test('example D3: one loan, ₹8,000 a month instead of ₹5,000', () => {
    const result = plan([debt('a', 100000, '18', 5000)], 8000);
    expect(result.avalanche).toMatchObject({ months: 14, totalInterest: rupees('11572.52') });
    expect(result.avalanche).toEqual(result.snowball);
    expect(result.minimumsOnly).toMatchObject({ months: 24, totalInterest: rupees('19782.72') });
  });

  test('no debts, or only cleared ones, need no months', () => {
    for (const debts of [[], [debt('a', 0, '10', 500)]]) {
      expect(plan(debts, 0)).toMatchObject({
        stuckOnMinimum: [],
        avalanche: { outcome: 'paid_off', months: 0, date: '2027-01-01', debts: [], schedule: [] },
        interestSaved: { avalanche: rupees(0), snowball: rupees(0) },
      });
    }
  });

  test('a minimum that never clears its debt is named, and a bigger budget still can', () => {
    const interestOnly = debt('card', 100000, '36', 3000);
    expect(plan([interestOnly], 10000)).toMatchObject({
      stuckOnMinimum: ['card'],
      avalanche: { outcome: 'paid_off', months: 13 },
      minimumsOnly: { outcome: 'never' },
      interestSaved: { avalanche: null, snowball: null },
    });
    expect(plan([interestOnly], 3000).avalanche).toEqual({ outcome: 'never' });
    expect(plan([debt('card', 100000, '999', 1)], 1).avalanche).toEqual({ outcome: 'never' });
  });

  test('a budget below the minimums says how much is missing', () => {
    expect(
      debtPayoff({
        debts: [card, personal, debt('small', 500, '0', 1000)],
        monthlyBudget: rupees(8000),
        from: '2027-01-01',
      }),
    ).toMatchObject({
      outcome: 'budget_too_low',
      minimumsTotal: rupees(10500),
      shortfall: rupees(2500),
    });
  });

  test('ties: same rate goes by balance, same balance goes by rate', () => {
    const [a, b, c] = [debt('a', 5000, '10', 0), debt('b', 3000, '10', 0), debt('c', 3000, '9', 0)];
    const { avalanche, snowball } = plan([a, c, b], 1000);
    expect(
      [avalanche, snowball].map((p) => (p.outcome === 'paid_off' ? p.debts.map((d) => d.id) : p)),
    ).toEqual([
      ['b', 'a', 'c'],
      ['b', 'c', 'a'],
    ]);
  });

  test('rejects repeated ids and amounts below zero', () => {
    expect(() => plan([card, card], 20000)).toThrow('its own id');
    expect(() => plan([card], -1)).toThrow(RangeError);
    expect(() => plan([debt('a', -5, '1', 1)], 10)).toThrow(RangeError);
  });

  test('every month adds up, and avalanche never costs more than snowball', async () => {
    const debts = fc
      .array(
        fc.record({
          balance: fc.integer({ min: 1, max: 1_000_000 }),
          rate: fc.integer({ min: 0, max: 4800 }),
          // Above a month's interest, so it always ends.
          margin: fc.integer({ min: 2, max: 20 }),
        }),
        { minLength: 1, maxLength: 5 },
      )
      .map((list) =>
        list.map(({ balance, rate, margin }, i) =>
          debt(
            String(i),
            balance,
            String(rate / 100),
            Math.ceil((balance * (rate / 1200 + margin)) / 100),
          ),
        ),
      );
    await fc.assert(
      fc.property(debts, fc.integer({ min: 0, max: 50_000 }), (list, extra) => {
        const budget = list.reduce((n, d) => n + Number(d.minimum.amountMinor / 100n), extra);
        const { avalanche, snowball, minimumsOnly } = plan(list, budget);
        const interest = [avalanche, snowball, minimumsOnly].map((p) => {
          if (p.outcome === 'never') throw new Error('expected an end');
          let owed = list.reduce((n, d) => n + d.balance.amountMinor, 0n);
          const total = (ms: Money[]) => ms.reduce((n, m) => n + m.amountMinor, 0n);
          for (const month of p.schedule) {
            const paid = total(month.payments.map((x) => x.payment));
            if (p !== minimumsOnly) expect(paid <= BigInt(budget) * 100n).toBe(true);
            owed += total(month.payments.map((x) => x.interest)) - paid;
            expect(month.balance.amountMinor).toBe(owed);
          }
          expect(owed).toBe(0n);
          return p.totalInterest.amountMinor;
        });
        const [a = 0n, s = 0n, m = 0n] = interest;
        // Interest is rounded to a paisa on each debt each month.
        const slack = BigInt(list.length * 100);
        expect(a).toBeLessThanOrEqual(s + slack);
        expect(s).toBeLessThanOrEqual(m + slack);
      }),
    );
  });
});
