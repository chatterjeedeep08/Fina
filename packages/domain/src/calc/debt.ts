import type Decimal from 'decimal.js';
import { add, compare, subtract, sum, type Money } from '../money';
import {
  addMonths,
  fraction,
  MAX_MONTHS,
  requireNotNegative,
  requireSameCurrency,
  smaller,
  toDecimal,
  toMoney,
  type Percent,
} from './shared';

export interface Debt {
  /** Unique in the list. */
  id: string;
  balance: Money;
  annualRate: Percent;
  /** Paid every month, whatever the strategy. Kept level, even for a card. */
  minimum: Money;
}

export interface DebtPayoffInputs {
  debts: readonly Debt[];
  /** For all debts together, minimums included. */
  monthlyBudget: Money;
  /** The first payment is a month after this day, YYYY-MM-DD. */
  from: string;
}

export interface DebtPayment {
  id: string;
  payment: Money;
  interest: Money;
  balance: Money;
}

export interface DebtMonth {
  month: number;
  date: string;
  /** One for each debt still open at the start of the month. */
  payments: DebtPayment[];
  /** Owed on all debts afterwards. */
  balance: Money;
}

export interface DebtPaidOff {
  id: string;
  months: number;
  date: string;
  interest: Money;
}

export type DebtPlan =
  | {
      outcome: 'paid_off';
      /** Until the last debt is cleared. */
      months: number;
      date: string;
      totalInterest: Money;
      /** In the order they are cleared. */
      debts: DebtPaidOff[];
      schedule: DebtMonth[];
    }
  /** The payments never clear the debts, or not within 100 years. */
  | { outcome: 'never' };

export type DebtPayoffResult = {
  inputs: DebtPayoffInputs;
  /** Debts that would never shrink on the minimum alone: it only covers the interest, or less. */
  stuckOnMinimum: string[];
} & (
  | { outcome: 'budget_too_low'; minimumsTotal: Money; shortfall: Money }
  | {
      outcome: 'planned';
      /** Highest rate first. */
      avalanche: DebtPlan;
      /** Smallest balance first. */
      snowball: DebtPlan;
      /** Each debt gets only its minimum, and nothing moves on when one is cleared. */
      minimumsOnly: DebtPlan;
      /** Against minimumsOnly. Null when either never ends. */
      interestSaved: { avalanche: Money | null; snowball: Money | null };
    }
);

interface OpenDebt {
  id: string;
  rate: Decimal;
  minimum: Money;
  balance: Money;
  interest: Money;
}

const interestOn = (balance: Money, rate: Decimal): Money =>
  toMoney(toDecimal(balance).times(rate), balance);

/**
 * Pays every minimum, then puts what is left of `budget` on the debts in the
 * order given. Without a budget it pays minimums only.
 */
function payOff(
  ordered: readonly Debt[],
  budget: Money | null,
  zero: Money,
  from: string,
): DebtPlan {
  const schedule: DebtMonth[] = [];
  const cleared: DebtPaidOff[] = [];
  let open = ordered
    .filter((d) => d.balance.amountMinor > 0n)
    .map((d): OpenDebt => ({
      id: d.id,
      rate: fraction('annualRate', d.annualRate).div(12),
      minimum: d.minimum,
      balance: d.balance,
      interest: zero,
    }));

  while (open.length > 0) {
    if (schedule.length === MAX_MONTHS) return { outcome: 'never' };
    const month = schedule.length + 1;
    const date = addMonths(from, month);

    const due = open.map((debt) => {
      const interest = interestOn(debt.balance, debt.rate);
      const owed = add(debt.balance, interest);
      return { debt, interest, owed, payment: smaller(debt.minimum, owed) };
    });
    const minimums = sum(
      due.map((d) => d.payment),
      zero.currency,
    );
    let left = budget === null ? zero : subtract(budget, minimums);
    const payments = due.map(({ debt, interest, owed, payment: minimum }): DebtPayment => {
      const extra = smaller(left, subtract(owed, minimum));
      left = subtract(left, extra);
      const payment = add(minimum, extra);
      debt.balance = subtract(owed, payment);
      debt.interest = add(debt.interest, interest);
      return { id: debt.id, payment, interest, balance: debt.balance };
    });
    const balance = sum(
      open.map((d) => d.balance),
      zero.currency,
    );
    schedule.push({ month, date, payments, balance });
    for (const { id, balance: owed, interest } of open) {
      if (owed.amountMinor === 0n) cleared.push({ id, months: month, date, interest });
    }
    open = open.filter((d) => d.balance.amountMinor > 0n);
  }

  return {
    outcome: 'paid_off',
    months: schedule.length,
    date: addMonths(from, schedule.length),
    totalInterest: sum(
      cleared.map((d) => d.interest),
      zero.currency,
    ),
    debts: cleared,
    schedule,
  };
}

function saved(plan: DebtPlan, baseline: DebtPlan): Money | null {
  if (plan.outcome === 'never' || baseline.outcome === 'never') return null;
  return subtract(baseline.totalInterest, plan.totalInterest);
}

/**
 * Compares the two usual ways to clear debts on a fixed monthly budget. When
 * one is cleared, its payment moves to the next. Assumes no new borrowing.
 */
export function debtPayoff(inputs: DebtPayoffInputs): DebtPayoffResult {
  const { debts, monthlyBudget, from } = inputs;
  requireNotNegative('monthlyBudget', monthlyBudget);
  for (const { balance, minimum } of debts) {
    requireSameCurrency(monthlyBudget, balance, minimum);
    requireNotNegative('balance', balance);
    requireNotNegative('minimum', minimum);
  }
  if (new Set(debts.map((d) => d.id)).size !== debts.length) {
    throw new Error('Each debt needs its own id');
  }

  const zero: Money = { ...monthlyBudget, amountMinor: 0n };
  const rates = new Map(debts.map((d) => [d, fraction('annualRate', d.annualRate).div(12)]));
  const stuckOnMinimum = [...rates]
    .filter(
      ([d, rate]) =>
        d.balance.amountMinor > 0n && compare(interestOn(d.balance, rate), d.minimum) >= 0,
    )
    .map(([d]) => d.id);

  // A debt smaller than its minimum needs only what is owed.
  const minimumsTotal = sum(
    [...rates].map(([d, rate]) => smaller(d.minimum, add(d.balance, interestOn(d.balance, rate)))),
    zero.currency,
  );
  const shortfall = subtract(minimumsTotal, monthlyBudget);
  if (shortfall.amountMinor > 0n) {
    return { inputs, stuckOnMinimum, outcome: 'budget_too_low', minimumsTotal, shortfall };
  }

  const byRate = (a: Debt, b: Debt) =>
    fraction('annualRate', b.annualRate).cmp(fraction('annualRate', a.annualRate));
  const byBalance = (a: Debt, b: Debt) => compare(a.balance, b.balance);
  const avalanche = payOff(
    [...debts].sort((a, b) => byRate(a, b) || byBalance(a, b)),
    monthlyBudget,
    zero,
    from,
  );
  const snowball = payOff(
    [...debts].sort((a, b) => byBalance(a, b) || byRate(a, b)),
    monthlyBudget,
    zero,
    from,
  );
  const minimumsOnly = payOff(debts, null, zero, from);
  return {
    inputs,
    stuckOnMinimum,
    outcome: 'planned',
    avalanche,
    snowball,
    minimumsOnly,
    interestSaved: {
      avalanche: saved(avalanche, minimumsOnly),
      snowball: saved(snowball, minimumsOnly),
    },
  };
}
