import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  incomeTaxEstimate,
  type IncomeTaxInputs,
  type IncomeTaxRules,
  type TaxSlab,
} from './income-tax-in';
import { rupees } from './testing';

const paise = (amount: number) => String(amount * 100);
const slabs = (...bands: [upTo: number | null, rate: string][]): TaxSlab[] =>
  bands.map(([upTo, rate]) => ({ upTo: upTo === null ? null : paise(upTo), rate }));

/** 2026-27. The app's own copy, with sources, is in packages/jurisdictions. */
const rules: IncomeTaxRules = {
  taxYear: '2026-27',
  new: {
    slabs: slabs(
      [400000, '0'],
      [800000, '5'],
      [1200000, '10'],
      [1600000, '15'],
      [2000000, '20'],
      [2400000, '25'],
      [null, '30'],
    ),
    standardDeduction: paise(75000),
    rebate: { incomeLimit: paise(1200000), maxRebate: paise(60000), marginalRelief: true },
    surcharge: [
      { above: paise(5000000), rate: '10' },
      { above: paise(10000000), rate: '15' },
      { above: paise(20000000), rate: '25' },
    ],
  },
  old: {
    slabs: {
      under60: slabs([250000, '0'], [500000, '5'], [1000000, '20'], [null, '30']),
      from60to79: slabs([300000, '0'], [500000, '5'], [1000000, '20'], [null, '30']),
      from80: slabs([500000, '0'], [1000000, '20'], [null, '30']),
    },
    standardDeduction: paise(50000),
    rebate: { incomeLimit: paise(500000), maxRebate: paise(12500), marginalRelief: false },
    surcharge: [
      { above: paise(5000000), rate: '10' },
      { above: paise(10000000), rate: '15' },
      { above: paise(20000000), rate: '25' },
      { above: paise(50000000), rate: '37' },
    ],
  },
  cess: '4',
  savingsLimit: paise(150000),
  healthInsuranceLimits: {
    family: paise(25000),
    familySenior: paise(50000),
    parents: paise(25000),
    parentsSenior: paise(50000),
  },
};

const none: IncomeTaxInputs['deductions'] = {
  savings: rupees(0),
  healthFamily: rupees(0),
  healthParents: rupees(0),
  parentsAreSenior: false,
  other: rupees(0),
};
const estimate = (
  salary: number,
  otherIncome = 0,
  more: { age?: IncomeTaxInputs['age']; deductions?: Partial<IncomeTaxInputs['deductions']> } = {},
) =>
  incomeTaxEstimate(
    {
      salary: rupees(salary),
      otherIncome: rupees(otherIncome),
      age: more.age ?? 'under60',
      deductions: { ...none, ...more.deductions },
    },
    rules,
  );

// The examples are worked out in examples/income-tax-in.md.
describe('incomeTaxEstimate', () => {
  test('example T1: a salary of ₹12,75,000 pays nothing in the new regime', () => {
    const result = estimate(1275000);
    expect(result.new).toMatchObject({
      taxableIncome: rupees(1200000),
      slabTax: rupees(60000),
      rebate: rupees(60000),
      tax: rupees(0),
      effectiveRate: '0',
    });
    expect(result.old).toMatchObject({ taxableIncome: rupees(1225000), tax: rupees(187200) });
    expect(result).toMatchObject({ lowerTax: 'new', difference: rupees(187200) });
  });

  test('example T2: ₹10,000 above the rebate limit costs ₹10,000 plus cess', () => {
    expect(estimate(1285000).new).toMatchObject({
      taxableIncome: rupees(1210000),
      slabTax: rupees(61500),
      rebate: rupees(51500),
      cess: rupees(400),
      tax: rupees(10400),
    });
  });

  test('example T3: old regime deductions stop at their limits', () => {
    const result = estimate(1500000, 40000, {
      deductions: {
        savings: rupees(200000),
        healthFamily: rupees(20000),
        healthParents: rupees(60000),
        parentsAreSenior: true,
        other: rupees(200000),
      },
    });
    expect(result.old).toMatchObject({
      deductions: rupees(420000),
      taxableIncome: rupees(1070000),
      slabTax: rupees(133500),
      tax: rupees(138840),
      effectiveRate: '9.02',
    });
    expect(result.new).toMatchObject({
      deductions: rupees(0),
      taxableIncome: rupees(1465000),
      tax: rupees(103740),
    });
    expect(result).toMatchObject({ lowerTax: 'new', difference: rupees(35100) });
  });

  test('example T4: marginal relief just above ₹50 lakh', () => {
    const result = estimate(0, 5100000);
    expect(result.new).toMatchObject({
      slabTax: rupees(1110000),
      surcharge: rupees(70000),
      cess: rupees(47200),
      tax: rupees(1227200),
    });
    expect(result.old).toMatchObject({ surcharge: rupees(70000), tax: rupees(1469000) });
  });

  test('example T5: the top surcharge is lower in the new regime', () => {
    const result = estimate(0, 60000000);
    expect(result.new).toMatchObject({ surcharge: rupees(4395000), tax: rupees(22854000) });
    expect(result.old).toMatchObject({ surcharge: rupees(6590625), tax: rupees(25379250) });
  });

  test('example T6: older people have a higher tax-free band in the old regime', () => {
    const slabTax = (age: IncomeTaxInputs['age']) => estimate(0, 600000, { age }).old.slabTax;
    expect(slabTax('under60')).toEqual(rupees(32500));
    expect(slabTax('from60to79')).toEqual(rupees(30000));
    expect(slabTax('from80')).toEqual(rupees(20000));
  });

  test('health insurance limits depend on whose age it is', () => {
    const health = { healthFamily: rupees(90000), healthParents: rupees(90000) };
    const allowed = (age: IncomeTaxInputs['age'], parentsAreSenior: boolean) =>
      estimate(2000000, 0, { age, deductions: { ...health, parentsAreSenior } }).old.deductions;
    expect(allowed('under60', false)).toEqual(rupees(50000));
    expect(allowed('from60to79', true)).toEqual(rupees(100000));
  });

  test('the old regime wins with enough deductions', () => {
    const result = estimate(1500000, 0, {
      deductions: { savings: rupees(150000), other: rupees(600000) },
    });
    expect(result).toMatchObject({ lowerTax: 'old', difference: rupees(42900) });
  });

  test('no income means no tax and no rate, whatever is deducted', () => {
    const result = estimate(0, 0, { deductions: { savings: rupees(150000) } });
    const nothing = { taxableIncome: rupees(0), deductions: rupees(0), tax: rupees(0) };
    expect(result).toMatchObject({
      new: { ...nothing, effectiveRate: null },
      old: { ...nothing, effectiveRate: null },
      lowerTax: 'same',
      difference: rupees(0),
    });
  });

  test('taxable income is rounded to ten rupees, dropping paise first', () => {
    const taxable = (amount: string) =>
      incomeTaxEstimate(
        { salary: rupees(0), otherIncome: rupees(amount), age: 'under60', deductions: none },
        rules,
      ).new.taxableIncome;
    expect(taxable('1000004.99')).toEqual(rupees(1000000));
    expect(taxable('1000005')).toEqual(rupees(1000010));
  });

  test('earning more never leaves less after tax in the new regime, bar cess and rounding', async () => {
    const income = fc.integer({ min: 0, max: 70_000_000 });
    await fc.assert(
      fc.property(income, fc.integer({ min: 0, max: 2_000_000 }), (a, more) => {
        const tax = (n: number) => Number(estimate(0, n).new.tax.amountMinor) / 100;
        const added = tax(a + more) - tax(a);
        expect(added).toBeGreaterThanOrEqual(0);
        expect(added).toBeLessThanOrEqual(more * 1.04 + 25);
      }),
    );
  });

  test('takes rupees only, and nothing below zero', () => {
    expect(() => estimate(-1)).toThrow('salary must not be negative');
    expect(() =>
      estimate(0, 0, { deductions: { other: { amountMinor: 0n, currency: 'EUR' } } }),
    ).toThrow('Currency mismatch');
  });
});
