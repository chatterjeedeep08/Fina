import type Decimal from 'decimal.js';
import { add, subtract, type Money } from '../money';
import {
  fraction,
  MAX_MONTHS,
  requirePositive,
  requireSameCurrency,
  requireWholeNumber,
  smaller,
  toDecimal,
  toMoney,
  type Percent,
} from './shared';

export interface Loan {
  /** What is owed today. */
  principal: Money;
  /** On a reducing balance, charged monthly. */
  annualRate: Percent;
  /** Instalments left. */
  months: number;
}

export interface LoanPayment {
  /** 1 is the first instalment. A lump sum paid before it is month 0. */
  month: number;
  /** Interest plus principal, including any prepayment that month. */
  payment: Money;
  interest: Money;
  principal: Money;
  /** Still owed afterwards. */
  balance: Money;
}

export interface LoanSchedule {
  emi: Money;
  totalInterest: Money;
  totalPaid: Money;
  /** When the last payment is made. */
  months: number;
  schedule: LoanPayment[];
}

/** Checks the loan and returns its monthly rate as a fraction. */
function monthlyRate({ principal, annualRate, months }: Loan): Decimal {
  requirePositive('principal', principal);
  requireWholeNumber('months', months, 1, MAX_MONTHS);
  return fraction('annualRate', annualRate).div(12);
}

/** P × r × (1 + r)^n ÷ ((1 + r)^n − 1), or P ÷ n without interest. */
function instalment(principal: Money, rate: Decimal, months: number): Money {
  const p = toDecimal(principal);
  if (rate.isZero()) return toMoney(p.div(months), principal);
  const growth = rate.plus(1).pow(months);
  return toMoney(p.times(rate).times(growth).div(growth.minus(1)), principal);
}

/**
 * Pays `payment` a month from month `from`, until nothing is owed. The payment
 * in `lastMonth` clears what rounding has left.
 */
function repay(
  owed: Money,
  rate: Decimal,
  payment: Money,
  from: number,
  lastMonth: number,
): LoanPayment[] {
  const rows: LoanPayment[] = [];
  let balance = owed;
  for (let month = from; month <= lastMonth && balance.amountMinor > 0n; month++) {
    const interest = toMoney(toDecimal(balance).times(rate), balance);
    const due = add(balance, interest);
    const paid = month === lastMonth ? due : smaller(payment, due);
    balance = subtract(due, paid);
    rows.push({ month, payment: paid, interest, principal: subtract(paid, interest), balance });
  }
  return rows;
}

function summarise(emi: Money, schedule: LoanPayment[]): LoanSchedule {
  let totalInterest: Money = { amountMinor: 0n, currency: emi.currency };
  let totalPaid = totalInterest;
  let months = 0;
  for (const row of schedule) {
    totalInterest = add(totalInterest, row.interest);
    totalPaid = add(totalPaid, row.payment);
    months = row.month;
  }
  return { emi, totalInterest, totalPaid, months, schedule };
}

export interface LoanEmiResult extends LoanSchedule {
  inputs: Loan;
}

/** The equal monthly instalment that clears a loan, and where each one goes. */
export function loanEmi(loan: Loan): LoanEmiResult {
  const rate = monthlyRate(loan);
  const emi = instalment(loan.principal, rate, loan.months);
  return { inputs: loan, ...summarise(emi, repay(loan.principal, rate, emi, 1, loan.months)) };
}

export type Prepayment =
  | {
      kind: 'lump_sum';
      amount: Money;
      /** Paid along with this instalment. 0 is today, before the first one. */
      afterMonth: number;
      /** Finish sooner on the same EMI, or keep the end date and pay less a month. */
      reduce: 'tenure' | 'emi';
    }
  | {
      /** On top of every EMI, so the loan finishes sooner. */
      kind: 'extra_monthly';
      amount: Money;
    };

export interface PrepaymentInputs {
  loan: Loan;
  prepayment: Prepayment;
}

export interface PrepaymentResult {
  inputs: PrepaymentInputs;
  before: LoanSchedule;
  /** Its emi is the instalment once the prepayment is made, without any monthly extra. */
  after: LoanSchedule;
  interestSaved: Money;
  monthsSaved: number;
}

/** Adds the lump sum, or as much of it as is owed, to the payment in `row`. */
function addLumpSum(row: LoanPayment, lump: Money): LoanPayment {
  const paid = smaller(lump, row.balance);
  return {
    ...row,
    payment: add(row.payment, paid),
    principal: add(row.principal, paid),
    balance: subtract(row.balance, paid),
  };
}

/** What paying extra saves. Charges some lenders make for prepaying are not included. */
export function prepaymentEffect(inputs: PrepaymentInputs): PrepaymentResult {
  const { loan, prepayment } = inputs;
  requireSameCurrency(loan.principal, prepayment.amount);
  requirePositive('amount', prepayment.amount);
  const rate = monthlyRate(loan);
  const { inputs: _, ...before } = loanEmi(loan);

  let emi = before.emi;
  let schedule: LoanPayment[];
  if (prepayment.kind === 'extra_monthly') {
    schedule = repay(loan.principal, rate, add(emi, prepayment.amount), 1, loan.months);
  } else {
    const { afterMonth } = prepayment;
    requireWholeNumber('afterMonth', afterMonth, 0, loan.months - 1);
    const zero: Money = { amountMinor: 0n, currency: emi.currency };
    const today: LoanPayment = {
      month: 0,
      payment: zero,
      interest: zero,
      principal: zero,
      balance: loan.principal,
    };
    const paid = before.schedule.slice(0, afterMonth);
    const withLump = addLumpSum(paid.at(-1) ?? today, prepayment.amount);
    if (prepayment.reduce === 'emi') {
      emi = instalment(withLump.balance, rate, loan.months - afterMonth);
    }
    const rest = repay(withLump.balance, rate, emi, afterMonth + 1, loan.months);
    schedule = [...paid.slice(0, -1), withLump, ...rest];
  }

  const after = summarise(emi, schedule);
  return {
    inputs,
    before,
    after,
    interestSaved: subtract(before.totalInterest, after.totalInterest),
    monthsSaved: before.months - after.months,
  };
}
