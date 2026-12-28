import type Decimal from 'decimal.js';
import { HighPrecision } from '../decimal';
import { add, subtract, type Money } from '../money';
import {
  addMonths,
  fraction,
  MAX_MONTHS,
  percentOf,
  requireNotNegative,
  requireSameCurrency,
  requireWholeNumber,
  toDecimal,
  toMoney,
  type Percent,
} from './shared';

// Everywhere in this file, each month's saving goes in at the start of the
// month and earns that month's interest, as SIP and RD calculators assume.

export interface MonthsToTargetInputs {
  current: Money;
  target: Money;
  monthlySaving: Money;
  /** '0' for cash that earns nothing. */
  annualRate: Percent;
  /** The day saving starts, YYYY-MM-DD. */
  from: string;
}

export interface SavingsMonth {
  /** 1 is the first month of saving. */
  month: number;
  /** The end of that month of saving. */
  date: string;
  interest: Money;
  balance: Money;
}

export type MonthsToTargetResult = { inputs: MonthsToTargetInputs } & (
  | { outcome: 'reached'; months: number; date: string; series: SavingsMonth[] }
  /** Nothing is being added, or it would take more than 100 years. */
  | { outcome: 'not_reached'; reason: 'not_growing' | 'too_long' }
);

/** How long until savings reach a target. Zero months when they already have. */
export function monthsToTarget(inputs: MonthsToTargetInputs): MonthsToTargetResult {
  const { current, target, monthlySaving, annualRate, from } = inputs;
  requireSameCurrency(current, target, monthlySaving);
  requireNotNegative('current', current);
  requireNotNegative('target', target);
  requireNotNegative('monthlySaving', monthlySaving);
  const rate = fraction('annualRate', annualRate).div(12);

  const series: SavingsMonth[] = [];
  let balance = current;
  let date = addMonths(from, 0);
  while (balance.amountMinor < target.amountMinor) {
    if (series.length === MAX_MONTHS) return { inputs, outcome: 'not_reached', reason: 'too_long' };
    const saved = add(balance, monthlySaving);
    const interest = toMoney(toDecimal(saved).times(rate), saved);
    const next = add(saved, interest);
    if (next.amountMinor === balance.amountMinor) {
      return { inputs, outcome: 'not_reached', reason: 'not_growing' };
    }
    balance = next;
    const month = series.length + 1;
    date = addMonths(from, month);
    series.push({ month, date, interest, balance });
  }
  return { inputs, outcome: 'reached', months: series.length, date, series };
}

export interface SavingsProjectionInputs {
  /** Already saved, at the start. */
  current: Money;
  /** Saved each month in the first year. */
  monthlySaving: Money;
  years: number;
  /** Assumed return, compounded monthly. */
  annualRate: Percent;
  /** Assumed yearly rise in prices. */
  inflation: Percent;
  /** How much the monthly saving goes up each year. '0' keeps it level. */
  yearlyStepUp: Percent;
}

export interface ProjectionYear {
  year: number;
  /** Saved each month during this year. */
  monthlySaving: Money;
  /** Everything put in so far, including what was there at the start. */
  invested: Money;
  /** Worth at the end of the year. */
  nominal: Money;
  /** The same in today's prices. */
  real: Money;
}

export interface SavingsProjectionResult {
  inputs: SavingsProjectionInputs;
  invested: Money;
  nominal: Money;
  real: Money;
  series: ProjectionYear[];
}

/** What regular saving could grow to. A projection from assumed rates, not a promise. */
export function savingsProjection(inputs: SavingsProjectionInputs): SavingsProjectionResult {
  const { current, monthlySaving, years, annualRate, inflation, yearlyStepUp } = inputs;
  requireSameCurrency(current, monthlySaving);
  requireNotNegative('current', current);
  requireNotNegative('monthlySaving', monthlySaving);
  requireWholeNumber('years', years, 1, MAX_MONTHS / 12);
  const monthlyGrowth = fraction('annualRate', annualRate).div(12).plus(1);
  const yearlyGrowth = monthlyGrowth.pow(12);
  const prices = fraction('inflation', inflation).plus(1);
  const stepUp = fraction('yearlyStepUp', yearlyStepUp).plus(1);

  const series: ProjectionYear[] = [];
  let last = { invested: current, nominal: current, real: current };
  let value = toDecimal(current);
  for (let year = 1; year <= years; year++) {
    const saving = toMoney(toDecimal(monthlySaving).times(stepUp.pow(year - 1)), monthlySaving);
    value = value.times(yearlyGrowth).plus(futureValue(saving, monthlyGrowth, 12));
    last = {
      invested: toMoney(toDecimal(last.invested).plus(toDecimal(saving).times(12)), current),
      nominal: toMoney(value, current),
      real: toMoney(value.div(prices.pow(year)), current),
    };
    series.push({ year, monthlySaving: saving, ...last });
  }
  return { inputs, ...last, series };
}

/** Equal monthly instalments, each growing by `monthlyGrowth` a month until the end. */
function futureValue(instalment: Money, monthlyGrowth: Decimal, months: number): Decimal {
  const p = toDecimal(instalment);
  if (monthlyGrowth.eq(1)) return p.times(months);
  return p
    .times(monthlyGrowth)
    .times(monthlyGrowth.pow(months).minus(1))
    .div(monthlyGrowth.minus(1));
}

export interface InstalmentInputs {
  monthly: Money;
  annualRate: Percent;
  months: number;
}

export interface MaturityResult<T extends InstalmentInputs> {
  inputs: T;
  invested: Money;
  gain: Money;
  maturity: Money;
}

function maturity<T extends InstalmentInputs>(
  inputs: T,
  growth: (annual: Decimal) => Decimal,
): MaturityResult<T> {
  const { monthly, annualRate, months } = inputs;
  requireNotNegative('monthly', monthly);
  requireWholeNumber('months', months, 1, MAX_MONTHS);
  const invested = { ...monthly, amountMinor: monthly.amountMinor * BigInt(months) };
  const rate = fraction('annualRate', annualRate);
  const total = toMoney(futureValue(monthly, growth(rate), months), monthly);
  return { inputs, invested, gain: subtract(total, invested), maturity: total };
}

/** A monthly investment at an assumed steady return: a twelfth of the yearly rate a month. */
export function sipFutureValue(inputs: InstalmentInputs): MaturityResult<InstalmentInputs> {
  return maturity(inputs, (annual) => annual.div(12).plus(1));
}

/** How often a year the bank adds interest. Most Indian RDs, and the post office's, do it quarterly. */
export const COMPOUNDING = { monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 } as const;

export interface RdInputs extends InstalmentInputs {
  compounding: keyof typeof COMPOUNDING;
}

/**
 * A recurring deposit, before tax on the interest. This is the banks' formula,
 * R × ((1 + i)^n − 1) ÷ (1 − (1 + i)^(−1/3)) for quarterly interest, which is
 * the same as growing each instalment by (1 + i)^(1/3) a month. Banks work out
 * a final incomplete quarter in slightly different ways, and round to a rupee.
 */
export function rdMaturity(inputs: RdInputs): MaturityResult<RdInputs> {
  const timesAYear = COMPOUNDING[inputs.compounding];
  return maturity(inputs, (annual) =>
    annual.div(timesAYear).plus(1).pow(new HighPrecision(timesAYear).div(12)),
  );
}

export interface SavingsRateInputs {
  income: Money;
  spend: Money;
}

export interface SavingsRateResult {
  inputs: SavingsRateInputs;
  /** Below zero when more was spent than earned. */
  saved: Money;
  /** Of income. Null without income, when there is no rate to give. */
  rate: Percent | null;
}

export function savingsRate(inputs: SavingsRateInputs): SavingsRateResult {
  requireNotNegative('income', inputs.income);
  requireNotNegative('spend', inputs.spend);
  const saved = subtract(inputs.income, inputs.spend);
  return { inputs, saved, rate: percentOf(saved, inputs.income) };
}
