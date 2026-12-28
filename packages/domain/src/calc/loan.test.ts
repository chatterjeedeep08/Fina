import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { sum, type Money } from '../money';
import { loanEmi, prepaymentEffect, type Loan, type LoanSchedule } from './loan';
import { rupees } from './testing';

// The examples are worked out in examples/loans.md.
const personal: Loan = { principal: rupees(500000), annualRate: '10', months: 60 };
const home: Loan = { principal: rupees(3000000), annualRate: '8.5', months: 240 };

const rate = fc.integer({ min: 0, max: 4800 }).map((r) => String(r / 100));
const loans = fc.record({
  principal: fc
    .bigInt({ min: 1n, max: 10n ** 11n })
    .map((amountMinor): Money => ({ amountMinor, currency: 'INR' })),
  annualRate: rate,
  months: fc.integer({ min: 1, max: 360 }),
});

/** Every payment splits exactly, each balance follows, and nothing is owed at the end. */
function expectAddsUp(principal: Money, s: LoanSchedule) {
  let owed = principal.amountMinor;
  for (const row of s.schedule) {
    expect(row.payment.amountMinor).toBe(row.interest.amountMinor + row.principal.amountMinor);
    owed -= row.principal.amountMinor;
    expect(row.balance.amountMinor).toBe(owed);
  }
  expect(owed).toBe(0n);
  expect(s.totalPaid.amountMinor).toBe(principal.amountMinor + s.totalInterest.amountMinor);
  expect(
    sum(
      s.schedule.map((r) => r.payment),
      'INR',
    ),
  ).toEqual(s.totalPaid);
}

describe('loanEmi', () => {
  test('example L1: ₹5,00,000 at 10% for 60 months', () => {
    const result = loanEmi(personal);
    expect(result).toMatchObject({
      inputs: personal,
      emi: rupees('10623.52'),
      totalInterest: rupees('137411.38'),
      months: 60,
    });
    expect(result.schedule[0]).toEqual({
      month: 1,
      payment: rupees('10623.52'),
      interest: rupees('4166.67'),
      principal: rupees('6456.85'),
      balance: rupees('493543.15'),
    });
    expect(result.schedule.at(-1)?.payment).toEqual(rupees('10623.70'));
  });

  test('example L2: ₹30,00,000 at 8.5% for 240 months', () => {
    expect(loanEmi(home)).toMatchObject({
      emi: rupees('26034.70'),
      totalInterest: rupees('3248326.07'),
      months: 240,
    });
  });

  test('example L3: no interest', () => {
    const result = loanEmi({ principal: rupees(120000), annualRate: '0', months: 12 });
    expect(result).toMatchObject({ emi: rupees(10000), totalInterest: rupees(0), months: 12 });
  });

  test('schedules add up to the paisa', async () => {
    await fc.assert(
      fc.property(loans, (loan) => {
        const result = loanEmi(loan);
        expectAddsUp(loan.principal, result);
        expect(result.months).toBeLessThanOrEqual(loan.months);
      }),
    );
  });

  test('a higher rate never costs less', async () => {
    await fc.assert(
      fc.property(loans, rate, (loan, other) => {
        const [low, high] = [loan.annualRate, other].sort((a, b) => Number(a) - Number(b));
        const emi = (annualRate = '0') => loanEmi({ ...loan, annualRate }).emi.amountMinor;
        expect(emi(high)).toBeGreaterThanOrEqual(emi(low));
      }),
    );
  });

  test('rejects a loan that makes no sense', () => {
    expect(() => loanEmi({ ...personal, principal: rupees(0) })).toThrow(RangeError);
    expect(() => loanEmi({ ...personal, months: 0 })).toThrow(RangeError);
    expect(() => loanEmi({ ...personal, annualRate: '-1' })).toThrow(RangeError);
  });
});

describe('prepaymentEffect', () => {
  const lump = (afterMonth: number, reduce: 'tenure' | 'emi', amount = rupees(500000)) =>
    prepaymentEffect({
      loan: home,
      prepayment: { kind: 'lump_sum', amount, afterMonth, reduce },
    });

  test('example P1: ₹5,00,000 with the 12th EMI, to finish sooner', () => {
    const result = lump(12, 'tenure');
    expect(result.after).toMatchObject({
      emi: rupees('26034.70'),
      totalInterest: rupees('1834580.50'),
      months: 167,
    });
    expect(result.interestSaved).toEqual(rupees('1413745.57'));
    expect(result.monthsSaved).toBe(73);
    expect(result.after.schedule[11]?.payment).toEqual(rupees('526034.70'));
  });

  test('example P2: the same lump sum, to pay less a month', () => {
    const result = lump(12, 'emi');
    expect(result.after).toMatchObject({
      emi: rupees('21607.47'),
      totalInterest: rupees('2738918.74'),
      months: 240,
    });
    expect(result.interestSaved).toEqual(rupees('509407.33'));
    expect(result.monthsSaved).toBe(0);
  });

  test('example P3: ₹5,000 more every month', () => {
    const result = prepaymentEffect({
      loan: home,
      prepayment: { kind: 'extra_monthly', amount: rupees(5000) },
    });
    expect(result.after).toMatchObject({
      emi: rupees('26034.70'),
      totalInterest: rupees('2075271.02'),
      months: 164,
    });
    expect(result.monthsSaved).toBe(76);
  });

  test('a lump sum today comes before the first EMI', () => {
    const { after } = lump(0, 'tenure');
    expect(after.schedule[0]).toEqual({
      month: 0,
      payment: rupees(500000),
      interest: rupees(0),
      principal: rupees(500000),
      balance: rupees(2500000),
    });
    expect(after.schedule[1]?.month).toBe(1);
  });

  test('more than is owed clears the loan and pays no more than that', () => {
    const { after, monthsSaved } = lump(0, 'emi', rupees(9000000));
    expect(after).toMatchObject({ emi: rupees(0), totalPaid: rupees(3000000), months: 0 });
    expect(monthsSaved).toBe(240);
  });

  test('always adds up, and reducing the tenure saves at least as much as reducing the EMI', async () => {
    await fc.assert(
      fc.property(
        // From ₹1,000 up: on less, rounding each month outweighs what is saved.
        loans.filter((l) => l.principal.amountMinor >= 100_000n),
        fc.nat(359),
        fc.integer({ min: 1, max: 150 }),
        (loan, at, percent) => {
          const amount = {
            ...loan.principal,
            amountMinor: (loan.principal.amountMinor * BigInt(percent)) / 100n,
          };
          const pay = (reduce: 'tenure' | 'emi') => {
            const result = prepaymentEffect({
              loan,
              prepayment: { kind: 'lump_sum', amount, afterMonth: at % loan.months, reduce },
            });
            expectAddsUp(loan.principal, result.after);
            return result;
          };
          const slack = BigInt(loan.months);
          const sooner = pay('tenure').interestSaved.amountMinor;
          expect(sooner + slack).toBeGreaterThanOrEqual(pay('emi').interestSaved.amountMinor);
          expect(sooner + slack).toBeGreaterThanOrEqual(0n);
        },
      ),
    );
  });

  test('rejects nothing, another currency and a month after the loan ends', () => {
    expect(() => lump(0, 'emi', rupees(0))).toThrow(RangeError);
    expect(() => lump(0, 'emi', { amountMinor: 1n, currency: 'EUR' })).toThrow('Currency mismatch');
    expect(() => lump(240, 'emi')).toThrow(RangeError);
  });
});
