import { expect, test } from 'vitest';
import { emergencyFundTarget, type IncomeStability } from './emergency-fund';
import { rupees } from './testing';

const fund = (monthly: number, stability: IncomeStability, dependants: number, saved: number) =>
  emergencyFundTarget({
    essentialMonthly: rupees(monthly),
    stability,
    dependants,
    saved: rupees(saved),
  });

// The examples are worked out in examples/emergency-fund.md.
test.each([
  ['E1', 40000, 'salaried', 0, 50000, 3, 120000, '1.2', 70000],
  ['E2', 40000, 'salaried', 2, 200000, 4, 160000, '5.0', 0],
  ['E3', 55000, 'business', 3, 109000, 8, 440000, '1.9', 331000],
  ['E4', 30000, 'variable', 1, 0, 7, 210000, '0.0', 210000],
] as const)(
  'example %s: ₹%i a month, %s, %i dependants, ₹%i saved',
  (_id, monthly, stability, dependants, saved, targetMonths, target, monthsCovered, shortfall) => {
    expect(fund(monthly, stability, dependants, saved)).toMatchObject({
      targetMonths,
      target: rupees(target),
      monthsCovered,
      shortfall: rupees(shortfall),
    });
  },
);

test('without essential spending there is no target and no months to give', () => {
  expect(fund(0, 'salaried', 0, 1000)).toMatchObject({
    target: rupees(0),
    monthsCovered: null,
    shortfall: rupees(0),
  });
});

test('rejects amounts and people below zero', () => {
  expect(() => fund(-1, 'salaried', 0, 0)).toThrow(RangeError);
  expect(() => fund(1, 'salaried', -1, 0)).toThrow(RangeError);
});
