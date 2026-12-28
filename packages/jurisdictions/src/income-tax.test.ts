import { incomeTaxEstimate, type Money } from '@fina/domain';
import { expect, test } from 'vitest';
import { incomeTaxRules, india, rulesOn } from './index';

const inr = (rupees: number): Money => ({ amountMinor: BigInt(rupees) * 100n, currency: 'INR' });
const on = (date: string) => incomeTaxRules(rulesOn(india.rules, date), date);

test('the recorded rules give the tax worked out in packages/domain/examples/income-tax-in.md', () => {
  const { rules, outdated } = on('2026-12-28');
  expect(outdated).toBe(false);
  expect(rules.taxYear).toBe('2026-27');
  const tax = (salary: number, otherIncome: number) => {
    const none = inr(0);
    const result = incomeTaxEstimate(
      {
        salary: inr(salary),
        otherIncome: inr(otherIncome),
        age: 'under60',
        deductions: {
          savings: none,
          healthFamily: none,
          healthParents: none,
          parentsAreSenior: false,
          other: none,
        },
      },
      rules,
    );
    return [result.new.tax, result.old.tax];
  };
  expect(tax(1275000, 0)).toEqual([inr(0), inr(187200)]);
  expect(tax(0, 5100000)).toEqual([inr(1227200), inr(1469000)]);
  expect(tax(0, 60000000)).toEqual([inr(22854000), inr(25379250)]);
});

test('the tax year runs from April to March, and last year’s rules are marked', () => {
  expect(on('2027-03-31')).toMatchObject({ rules: { taxYear: '2026-27' }, outdated: false });
  expect(on('2027-04-01')).toMatchObject({ rules: { taxYear: '2027-28' }, outdated: true });
});

test('a missing rule is an error, not a guess', () => {
  expect(() => on('2026-03-31')).toThrow('No rule for');
});
