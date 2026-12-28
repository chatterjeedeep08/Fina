import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  amountAfterEdit,
  cleanAmount,
  currencySymbol,
  groupAmount,
  moneyToPlain,
  plainToMoney,
} from './amount-input';

/** Types `text` one character at a time into an empty field. */
const type = (text: string, locale = 'en-IN') =>
  text.split('').reduce((shown, ch) => amountAfterEdit(shown, shown + ch, 'INR', locale), '');

describe('typing an amount', () => {
  test('groups as lakhs in en-IN', () => {
    expect(type('123456')).toBe('1,23,456');
    expect(type('123456.5')).toBe('1,23,456.5');
    expect(type('10000000')).toBe('1,00,00,000');
  });

  test('uses the separators of other locales', () => {
    expect(type('1234567,5', 'de-DE')).toBe('1.234.567,5');
  });

  test('drops letters, extra zeros and a third decimal', () => {
    expect(type('a0012b.345')).toBe('12.34');
    expect(type('.5')).toBe('0.5');
  });

  test('stops at twelve digits', () => {
    expect(cleanAmount('1234567890123', 'INR', 'en-IN')).toBe('123456789012');
  });

  test('deleting from the end regroups', () => {
    expect(amountAfterEdit('1,23,456', '1,23,45', 'INR', 'en-IN')).toBe('12,345');
    expect(amountAfterEdit('1', '', 'INR', 'en-IN')).toBe('');
  });

  test('an edit in the middle is left alone until the field is regrouped', () => {
    const shown = amountAfterEdit('1,23,456', '1,293,456', 'INR', 'en-IN');
    expect(shown).toBe('1,293,456');
    expect(groupAmount(cleanAmount(shown, 'INR', 'en-IN'), 'en-IN')).toBe('12,93,456');
  });

  test('accepts a pasted amount with its symbol', () => {
    expect(amountAfterEdit('', '₹1,23,456.00', 'INR', 'en-IN')).toBe('1,23,456.00');
  });
});

test('currencySymbol', () => {
  expect(currencySymbol('INR', 'en-IN')).toBe('₹');
  expect(currencySymbol('EUR', 'de-DE')).toBe('€');
});

describe('plain strings and Money', () => {
  test('an empty field has no amount, which is not zero', () => {
    expect(plainToMoney('', 'INR')).toBeNull();
    expect(plainToMoney('0', 'INR')).toEqual({ amountMinor: 0n, currency: 'INR' });
  });

  test('rupees become paise', () => {
    expect(plainToMoney('123456', 'INR')?.amountMinor).toBe(12345600n);
    expect(plainToMoney('0.5', 'INR')?.amountMinor).toBe(50n);
    expect(plainToMoney('12.', 'INR')?.amountMinor).toBe(1200n);
  });

  test('whole rupees show no paise', () => {
    expect(moneyToPlain({ amountMinor: 12345600n, currency: 'INR' })).toBe('123456');
    expect(moneyToPlain({ amountMinor: 12345650n, currency: 'INR' })).toBe('123456.50');
    expect(moneyToPlain({ amountMinor: 5n, currency: 'INR' })).toBe('0.05');
  });

  test('every amount survives being shown, read back and stored', async () => {
    await fc.assert(
      fc.property(fc.bigInt(0n, 99_999_999_999_999n), (amountMinor) => {
        const money = { amountMinor, currency: 'INR' } as const;
        const shown = groupAmount(moneyToPlain(money), 'en-IN');
        expect(plainToMoney(cleanAmount(shown, 'INR', 'en-IN'), 'INR')).toEqual(money);
      }),
    );
  });
});
