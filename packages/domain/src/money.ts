import Decimal from 'decimal.js';

export const CURRENCY_CODES = ['INR', 'EUR', 'USD'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

/** ISO 4217 minor-unit exponent: 2 means 1 rupee = 100 paise. */
export const MINOR_UNIT_EXPONENT: Readonly<Record<CurrencyCode, number>> = {
  INR: 2,
  EUR: 2,
  USD: 2,
};

export interface Money {
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return { amountMinor: a.amountMinor - b.amountMinor, currency: a.currency };
}

export function negate(m: Money): Money {
  return { amountMinor: -m.amountMinor, currency: m.currency };
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  return a.amountMinor < b.amountMinor ? -1 : a.amountMinor > b.amountMinor ? 1 : 0;
}

export function isZero(m: Money): boolean {
  return m.amountMinor === 0n;
}

/** Takes the currency so an empty list still has one. */
export function sum(list: readonly Money[], currency: CurrencyCode): Money {
  return list.reduce((acc, m) => add(acc, m), { amountMinor: 0n, currency });
}

/**
 * Splits `m` by integer `ratios` without losing a minor unit. What integer division
 * leaves over goes one unit at a time to the first shares with a non-zero ratio.
 */
export function allocate(m: Money, ratios: readonly number[]): Money[] {
  if (ratios.length === 0 || ratios.some((r) => !Number.isSafeInteger(r) || r < 0)) {
    throw new RangeError('Ratios must be a non-empty list of non-negative integers');
  }
  const weights = ratios.map((r) => BigInt(r));
  const total = weights.reduce((a, b) => a + b, 0n);
  if (total === 0n) throw new RangeError('Ratios must not all be zero');

  const shares = weights.map((w) => (m.amountMinor * w) / total);
  let remainder = m.amountMinor - shares.reduce((a, b) => a + b, 0n);
  const step = remainder < 0n ? -1n : 1n;
  return shares.map((share, i) => {
    let amountMinor = share;
    if (remainder !== 0n && weights[i] !== 0n) {
      amountMinor += step;
      remainder -= step;
    }
    return { amountMinor, currency: m.currency };
  });
}

export type Rounding = 'half-even' | 'half-up' | 'floor' | 'ceil';

const HighPrecision = Decimal.clone({ precision: 64 });

const ROUNDING_MODE: Readonly<Record<Rounding, Decimal.Rounding>> = {
  'half-even': HighPrecision.ROUND_HALF_EVEN,
  'half-up': HighPrecision.ROUND_HALF_UP, // half away from zero
  floor: HighPrecision.ROUND_FLOOR,
  ceil: HighPrecision.ROUND_CEIL,
};

/** Multiplies by a decimal rate (interest, FX, tax) and rounds to a whole minor unit. */
export function multiplyByRate(
  m: Money,
  rate: string | number,
  rounding: Rounding = 'half-even',
): Money {
  const r = new HighPrecision(rate);
  if (!r.isFinite()) throw new RangeError(`Rate must be finite, got ${String(rate)}`);
  const product = new HighPrecision(m.amountMinor.toString())
    .times(r)
    .toDecimalPlaces(0, ROUNDING_MODE[rounding]);
  return { amountMinor: BigInt(product.toFixed(0)), currency: m.currency };
}
