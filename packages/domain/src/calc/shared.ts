import type Decimal from 'decimal.js';
import { HighPrecision } from '../decimal';
import type { Money } from '../money';

/** Per cent, as a decimal string: '7.1' is 7.1%. */
export type Percent = string;

/** Schedules stop here (100 years), so a debt that never shrinks still gets an answer. */
export const MAX_MONTHS = 1200;

export function requireSameCurrency(first: Money, ...rest: readonly Money[]): void {
  for (const m of rest) {
    if (m.currency !== first.currency) {
      throw new Error(`Currency mismatch: ${first.currency} vs ${m.currency}`);
    }
  }
}

export function requireNotNegative(name: string, m: Money): void {
  if (m.amountMinor < 0n) throw new RangeError(`${name} must not be negative`);
}

export function requirePositive(name: string, m: Money): void {
  if (m.amountMinor <= 0n) throw new RangeError(`${name} must be more than zero`);
}

export function requireWholeNumber(name: string, n: number, min: number, max: number): void {
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new RangeError(`${name} must be a whole number from ${String(min)} to ${String(max)}`);
  }
}

/** '10.5' becomes 0.105. Rates are never negative here. */
export function fraction(name: string, percent: Percent): Decimal {
  if (!/^\d{1,3}(\.\d{1,10})?$/.test(percent)) {
    throw new RangeError(`${name} must be a per cent like '7.1', got '${percent}'`);
  }
  return new HighPrecision(percent).div(100);
}

export function toDecimal(m: Money): Decimal {
  return new HighPrecision(m.amountMinor.toString());
}

/** Rounds to a whole minor unit, a half going up, as Indian lenders and banks do. */
export function toMoney(minor: Decimal, like: Money): Money {
  return {
    amountMinor: BigInt(minor.toDecimalPlaces(0, HighPrecision.ROUND_HALF_UP).toFixed(0)),
    currency: like.currency,
  };
}

export function smaller(a: Money, b: Money): Money {
  return a.amountMinor < b.amountMinor ? a : b;
}

/** `part` as a per cent of `whole`, to two decimals. Null when `whole` is zero. */
export function percentOf(part: Money, whole: Money): Percent | null {
  if (whole.amountMinor === 0n) return null;
  return toDecimal(part)
    .div(toDecimal(whole))
    .times(100)
    .toDecimalPlaces(2, HighPrecision.ROUND_HALF_UP)
    .toFixed();
}

/** The same day `months` later, or the last day of that month when it is shorter. */
export function addMonths(date: string, months: number): string {
  const start = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== date) {
    throw new RangeError(`Not a date: '${date}'`);
  }
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(start.getUTCDate(), lastDay);
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}
