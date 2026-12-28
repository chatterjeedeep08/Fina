import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Money } from '../money';
import {
  monthsToTarget,
  rdMaturity,
  savingsProjection,
  savingsRate,
  sipFutureValue,
  type SavingsProjectionInputs,
} from './savings';
import { rupees } from './testing';

// The examples are worked out in examples/savings.md.

const amounts = fc
  .bigInt({ min: 0n, max: 10n ** 9n })
  .map((amountMinor): Money => ({ amountMinor, currency: 'INR' }));
const rates = fc.integer({ min: 0, max: 3000 }).map((r) => String(r / 100));
const ordered = <T>(pair: [T, T], by: (x: T) => number) =>
  [...pair].sort((a, b) => by(a) - by(b)) as [T, T];

describe('monthsToTarget', () => {
  const plan = (current: number, target: number, saving: number, annualRate: string) =>
    monthsToTarget({
      current: rupees(current),
      target: rupees(target),
      monthlySaving: rupees(saving),
      annualRate,
      from: '2027-01-31',
    });

  test('example M1: ₹50,000 to ₹3,00,000 at ₹15,000 a month, no interest', () => {
    const result = plan(50000, 300000, 15000, '0');
    expect(result).toMatchObject({ outcome: 'reached', months: 17, date: '2028-06-30' });
  });

  test('example M2: the same at 6%', () => {
    const result = plan(50000, 300000, 15000, '6');
    expect(result).toMatchObject({ outcome: 'reached', months: 16, date: '2028-05-31' });
    const last = result.outcome === 'reached' ? result.series.at(-1) : undefined;
    expect(last).toMatchObject({ month: 16, balance: rupees('304613.10') });
  });

  test('example M3: ₹10,00,000 from nothing at ₹25,000 a month and 7%', () => {
    const result = plan(0, 1000000, 25000, '7');
    expect(result).toMatchObject({ outcome: 'reached', months: 36 });
    const last = result.outcome === 'reached' ? result.series.at(-1) : undefined;
    expect(last?.balance).toEqual(rupees('1004075.67'));
  });

  test('a target already met takes no time', () => {
    expect(plan(300000, 300000, 0, '0')).toMatchObject({
      outcome: 'reached',
      months: 0,
      date: '2027-01-31',
      series: [],
    });
  });

  test('says when it will never get there', () => {
    expect(plan(0, 1000, 0, '7')).toMatchObject({ outcome: 'not_reached', reason: 'not_growing' });
    expect(plan(0, 1000000, 1, '0')).toMatchObject({ outcome: 'not_reached', reason: 'too_long' });
  });

  test('rejects amounts below zero and a mix of currencies', () => {
    expect(() => plan(0, 1000, -1, '0')).toThrow('monthlySaving must not be negative');
    expect(() =>
      monthsToTarget({
        current: rupees(0),
        target: { amountMinor: 1n, currency: 'EUR' },
        monthlySaving: rupees(1),
        annualRate: '0',
        from: '2027-01-01',
      }),
    ).toThrow('Currency mismatch');
  });
});

describe('savingsProjection', () => {
  const base: SavingsProjectionInputs = {
    current: rupees(100000),
    monthlySaving: rupees(10000),
    years: 10,
    annualRate: '8',
    inflation: '4',
    yearlyStepUp: '0',
  };

  test('example S1: ₹1,00,000 plus ₹10,000 a month for 10 years at 8%', () => {
    const result = savingsProjection(base);
    expect(result).toMatchObject({
      inputs: base,
      invested: rupees(1300000),
      nominal: rupees('2063620.78'),
      real: rupees('1394108.26'),
    });
    expect(result.series).toHaveLength(10);
  });

  test('example S2: ₹10,000 a month, 10% more each year, for 3 years at 12%', () => {
    const { series } = savingsProjection({
      ...base,
      current: rupees(0),
      years: 3,
      annualRate: '12',
      inflation: '6',
      yearlyStepUp: '10',
    });
    expect(series.map((y) => y.monthlySaving)).toEqual([
      rupees(10000),
      rupees(11000),
      rupees(12100),
    ]);
    expect(series.map((y) => y.nominal)).toEqual([
      rupees('128093.28'),
      rupees('285241.32'),
      rupees('476409.93'),
    ]);
    expect(series.at(-1)).toMatchObject({
      invested: rupees(397200),
      real: rupees('400002.97'),
    });
  });

  test('example S3: ₹2,00,000 left alone for 5 years at 7%', () => {
    expect(
      savingsProjection({
        ...base,
        current: rupees(200000),
        monthlySaving: rupees(0),
        years: 5,
        annualRate: '7',
        inflation: '5',
      }),
    ).toMatchObject({ nominal: rupees('283525.05'), real: rupees('222149.30') });
  });

  test('a higher rate or a longer time never gives less', async () => {
    await fc.assert(
      fc.property(
        amounts,
        amounts,
        fc.tuple(rates, rates),
        fc.integer({ min: 2, max: 40 }),
        rates,
        (current, monthlySaving, pair, years, yearlyStepUp) => {
          const [low, high] = ordered(pair, Number);
          const run = (annualRate: string) =>
            savingsProjection({
              ...base,
              current,
              monthlySaving,
              years,
              annualRate,
              yearlyStepUp,
            });
          const slow = run(low);
          expect(run(high).nominal.amountMinor).toBeGreaterThanOrEqual(slow.nominal.amountMinor);
          expect(slow.nominal.amountMinor).toBeGreaterThanOrEqual(slow.invested.amountMinor);
          expect(slow.real.amountMinor).toBeLessThanOrEqual(slow.nominal.amountMinor);
          const values = slow.series.map((y) => y.nominal.amountMinor);
          expect([...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))).toEqual(values);
        },
      ),
    );
  });
});

describe('sipFutureValue', () => {
  test.each([
    ['V1', 10000, '12', 120, '2323390.76', 1200000, '1123390.76'],
    ['V2', 5000, '10', 180, '2089621.33', 900000, '1189621.33'],
    ['V3', 2500, '0', 24, '60000', 60000, '0'],
  ])(
    'example %s: ₹%i a month at %s%% for %i months',
    (_id, monthly, annualRate, months, maturity, invested, gain) => {
      expect(sipFutureValue({ monthly: rupees(monthly), annualRate, months })).toMatchObject({
        maturity: rupees(maturity),
        invested: rupees(invested),
        gain: rupees(gain),
      });
    },
  );

  test('agrees with the projection', async () => {
    await fc.assert(
      fc.property(amounts, rates, fc.integer({ min: 1, max: 40 }), (monthly, annualRate, years) => {
        const projected = savingsProjection({
          current: rupees(0),
          monthlySaving: monthly,
          years,
          annualRate,
          inflation: '0',
          yearlyStepUp: '0',
        });
        expect(sipFutureValue({ monthly, annualRate, months: years * 12 }).maturity).toEqual(
          projected.nominal,
        );
      }),
    );
  });
});

describe('rdMaturity', () => {
  test.each([
    ['R1', 5000, '6.7', 60, 'quarterly', '356829.14'],
    ['R2', 10000, '6.7', 60, 'quarterly', '713658.29'],
    ['R3', 2000, '7', 12, 'quarterly', '24924.26'],
    ['R4', 1000, '6', 24, 'half_yearly', '25539.24'],
  ] as const)(
    'example %s: ₹%i a month at %s%% for %i months, %s interest',
    (_id, monthly, annualRate, months, compounding, maturity) => {
      expect(
        rdMaturity({ monthly: rupees(monthly), annualRate, months, compounding }).maturity,
      ).toEqual(rupees(maturity));
    },
  );

  test('monthly interest is the same as a SIP at that rate', () => {
    const deposit = { monthly: rupees(1000), annualRate: '7', months: 36 };
    expect(rdMaturity({ ...deposit, compounding: 'monthly' }).maturity).toEqual(
      sipFutureValue(deposit).maturity,
    );
  });
});

describe('savingsRate', () => {
  test.each([
    ['K1', 80000, 62000, '22.5'],
    ['K2', 45000, 52000, '-15.56'],
    ['K3', 60000, 40000, '33.33'],
    ['K4', 0, 5000, null],
  ])('example %s: earning ₹%i and spending ₹%i', (_id, income, spend, rate) => {
    expect(savingsRate({ income: rupees(income), spend: rupees(spend) })).toMatchObject({
      saved: rupees(income - spend),
      rate,
    });
  });
});
