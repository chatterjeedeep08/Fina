import { describe, expect, test } from 'vitest';
import { MoneyJson } from './index';

describe('MoneyJson', () => {
  test('decodes the wire shape to a bigint Money, exact past 2^53', () => {
    expect(MoneyJson.decode({ amountMinor: '123456789012345678901', currency: 'INR' })).toEqual({
      amountMinor: 123456789012345678901n,
      currency: 'INR',
    });
    expect(MoneyJson.decode({ amountMinor: '-5', currency: 'EUR' })).toEqual({
      amountMinor: -5n,
      currency: 'EUR',
    });
  });

  test('encodes a Money to strings and survives JSON', () => {
    const json = JSON.stringify(MoneyJson.encode({ amountMinor: -12345n, currency: 'USD' }));
    expect(json).toBe('{"amountMinor":"-12345","currency":"USD"}');
    expect(MoneyJson.parse(JSON.parse(json) as unknown)).toEqual({
      amountMinor: -12345n,
      currency: 'USD',
    });
  });

  test('rejects bad input', () => {
    for (const bad of [
      { amountMinor: 12345, currency: 'INR' },
      { amountMinor: '1.5', currency: 'INR' },
      { amountMinor: '007', currency: 'INR' },
      { amountMinor: '', currency: 'INR' },
      { amountMinor: '1', currency: 'GBP' },
      { amountMinor: '1' },
    ]) {
      expect(MoneyJson.safeDecode(bad as never).success).toBe(false);
    }
  });
});
