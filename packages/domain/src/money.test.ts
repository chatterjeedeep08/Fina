import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  CURRENCY_CODES,
  add,
  allocate,
  compare,
  isZero,
  multiplyByRate,
  negate,
  subtract,
  sum,
  type CurrencyCode,
  type Money,
} from './index';

const inr = (amountMinor: bigint): Money => ({ amountMinor, currency: 'INR' });
const eur = (amountMinor: bigint): Money => ({ amountMinor, currency: 'EUR' });

const amount = fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n });
const currency = fc.constantFrom<CurrencyCode>(...CURRENCY_CODES);
const threeSameCurrency = fc
  .tuple(currency, amount, amount, amount)
  .map(
    ([c, ...xs]) =>
      xs.map((amountMinor): Money => ({ amountMinor, currency: c })) as [Money, Money, Money],
  );

describe('arithmetic', () => {
  test('add, subtract, negate, compare, isZero', () => {
    expect(add(inr(150n), inr(-50n))).toEqual(inr(100n));
    expect(subtract(inr(150n), inr(200n))).toEqual(inr(-50n));
    expect(negate(inr(5n))).toEqual(inr(-5n));
    expect(compare(inr(1n), inr(2n))).toBe(-1);
    expect(compare(inr(2n), inr(1n))).toBe(1);
    expect(compare(inr(2n), inr(2n))).toBe(0);
    expect(isZero(inr(0n))).toBe(true);
    expect(isZero(inr(1n))).toBe(false);
  });

  test('mixing currencies throws', () => {
    expect(() => add(inr(1n), eur(1n))).toThrow('Currency mismatch: INR vs EUR');
    expect(() => subtract(inr(1n), eur(1n))).toThrow();
    expect(() => compare(inr(1n), eur(1n))).toThrow();
    expect(() => sum([inr(1n), eur(1n)], 'INR')).toThrow();
  });

  test('sum', () => {
    expect(sum([], 'EUR')).toEqual(eur(0n));
    expect(sum([inr(1n), inr(2n), inr(3n)], 'INR')).toEqual(inr(6n));
  });

  test('add is commutative', async () => {
    await fc.assert(
      fc.property(threeSameCurrency, ([a, b]) => {
        expect(add(a, b)).toEqual(add(b, a));
      }),
    );
  });

  test('add is associative', async () => {
    await fc.assert(
      fc.property(threeSameCurrency, ([a, b, c]) => {
        expect(add(add(a, b), c)).toEqual(add(a, add(b, c)));
      }),
    );
  });
});

describe('allocate', () => {
  test('gives the remainder to the first non-zero shares', () => {
    expect(allocate(inr(100n), [1, 1, 1]).map((m) => m.amountMinor)).toEqual([34n, 33n, 33n]);
    expect(allocate(inr(5n), [0, 1, 1]).map((m) => m.amountMinor)).toEqual([0n, 3n, 2n]);
    expect(allocate(inr(-100n), [1, 1, 1]).map((m) => m.amountMinor)).toEqual([-34n, -33n, -33n]);
    expect(allocate(eur(0n), [3, 7])).toEqual([eur(0n), eur(0n)]);
  });

  test('rejects bad ratios', () => {
    for (const ratios of [[], [-1, 2], [1.5], [0, 0], [Number.MAX_SAFE_INTEGER + 1]]) {
      expect(() => allocate(inr(100n), ratios)).toThrow(RangeError);
    }
  });

  test('always sums back to the input, in the same currency', async () => {
    await fc.assert(
      fc.property(
        amount,
        currency,
        fc
          .array(fc.nat({ max: 1000 }), { minLength: 1, maxLength: 20 })
          .filter((r) => r.some((x) => x > 0)),
        (amountMinor, c, ratios) => {
          const shares = allocate({ amountMinor, currency: c }, ratios);
          expect(shares).toHaveLength(ratios.length);
          expect(sum(shares, c)).toEqual({ amountMinor, currency: c });
          shares.forEach((s, i) => {
            expect(typeof s.amountMinor).toBe('bigint');
            if (ratios[i] === 0) expect(s.amountMinor).toBe(0n);
          });
        },
      ),
    );
  });
});

describe('multiplyByRate', () => {
  test('rounding modes on a half', () => {
    expect(multiplyByRate(inr(25n), '0.5')).toEqual(inr(12n)); // half-even default
    expect(multiplyByRate(inr(35n), '0.5')).toEqual(inr(18n));
    expect(multiplyByRate(inr(25n), '0.5', 'half-up')).toEqual(inr(13n));
    expect(multiplyByRate(inr(-25n), '0.5', 'half-up')).toEqual(inr(-13n));
    expect(multiplyByRate(inr(-25n), '0.5', 'floor')).toEqual(inr(-13n));
    expect(multiplyByRate(inr(-25n), '0.5', 'ceil')).toEqual(inr(-12n));
  });

  test('keeps precision on large amounts and accepts numbers', () => {
    expect(multiplyByRate(inr(123456789012345678901n), '1.18')).toEqual(
      inr(145679011034567901103n),
    );
    expect(multiplyByRate(inr(10000n), 0.07)).toEqual(inr(700n));
  });

  test('rejects non-finite rates', () => {
    expect(() => multiplyByRate(inr(1n), Infinity)).toThrow(RangeError);
    expect(() => multiplyByRate(inr(1n), 'not a number')).toThrow();
  });

  test('result is always a whole bigint', async () => {
    await fc.assert(
      fc.property(amount, fc.double({ min: -1000, max: 1000, noNaN: true }), (a, rate) => {
        expect(typeof multiplyByRate(inr(a), rate).amountMinor).toBe('bigint');
      }),
    );
  });
});
