import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  CURRENCY_CODES,
  formatMoney,
  formatMoneyCompact,
  parseMoney,
  type CurrencyCode,
  type Money,
} from './index';

const inr = (amountMinor: bigint): Money => ({ amountMinor, currency: 'INR' });

describe('formatMoney', () => {
  test('lakh/crore grouping in en-IN, exact past 2^53', () => {
    expect(formatMoney(inr(1234567878n))).toBe('₹1,23,45,678.78');
    expect(formatMoney(inr(-5n), 'en-IN')).toBe('-₹0.05');
    expect(formatMoney(inr(123456789012345678901n))).toBe('₹12,34,56,78,90,12,34,56,789.01');
    expect(formatMoney({ amountMinor: 123456n, currency: 'EUR' }, 'de-DE')).toBe('1.234,56 €');
  });

  test('compact form', () => {
    expect(formatMoneyCompact(inr(12000000n))).toBe('₹1.2L');
    expect(formatMoneyCompact(inr(3400000000n))).toBe('₹3.4Cr');
    expect(formatMoneyCompact(inr(99900n), 'en-IN')).toBe('₹999');
  });
});

describe('parseMoney', () => {
  test('accepts symbols, codes, spaces and both minus signs', () => {
    expect(parseMoney('1,23,456.78', 'INR')).toEqual(inr(12345678n));
    expect(parseMoney('₹ 1,23,456.7', 'INR')).toEqual(inr(12345670n));
    expect(parseMoney('inr 1,234', 'INR', 'en-IN')).toEqual(inr(123400n));
    expect(parseMoney('-₹5.00', 'INR')).toEqual(inr(-500n));
    expect(parseMoney('−₹5', 'INR')).toEqual(inr(-500n));
    expect(parseMoney('1.234,5 €', 'EUR', 'de-DE')).toEqual({
      amountMinor: 123450n,
      currency: 'EUR',
    });
    expect(parseMoney('1 234,56 $US', 'USD', 'fr-FR')).toEqual({
      amountMinor: 123456n,
      currency: 'USD',
    });
  });

  test('rejects extra fraction digits instead of rounding', () => {
    expect(() => parseMoney('1.234', 'INR')).toThrow(RangeError);
  });

  test('rejects garbage', () => {
    for (const input of ['', 'abc', '1.2.3', '$5', '--5', '.5', '5.']) {
      expect(() => parseMoney(input, 'INR')).toThrow(SyntaxError);
    }
  });

  test('parse(format(x)) === x across locales', async () => {
    await fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }),
        fc.constantFrom<CurrencyCode>(...CURRENCY_CODES),
        fc.constantFrom('en-IN', 'en-US', 'de-DE', 'fr-FR'),
        (amountMinor, currency, locale) => {
          const m: Money = { amountMinor, currency };
          const parsed = parseMoney(formatMoney(m, locale), currency, locale);
          expect(parsed).toEqual(m);
          expect(typeof parsed.amountMinor).toBe('bigint');
        },
      ),
    );
  });
});
