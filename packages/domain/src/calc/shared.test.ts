import { describe, expect, test } from 'vitest';
import { addMonths, fraction, requirePositive, requireWholeNumber } from './shared';
import { rupees } from './testing';

describe('addMonths', () => {
  test.each([
    ['2027-01-15', 0, '2027-01-15'],
    ['2027-01-31', 1, '2027-02-28'],
    ['2027-01-31', 2, '2027-03-31'],
    ['2028-01-31', 1, '2028-02-29'],
    ['2026-12-28', 25, '2029-01-28'],
  ])('%s plus %i months is %s', (date, months, expected) => {
    expect(addMonths(date, months)).toBe(expected);
  });

  test.each(['2027-02-30', 'tomorrow', '2027-1-5'])('rejects %s', (bad) => {
    expect(() => addMonths(bad, 1)).toThrow(RangeError);
  });
});

test('fraction reads a per cent, and nothing else', () => {
  expect(fraction('rate', '10.5').toString()).toBe('0.105');
  for (const bad of ['-1', '', 'ten', '1e2', '1000', 'Infinity']) {
    expect(() => fraction('rate', bad)).toThrow('rate must be a per cent');
  }
});

test('the other checks', () => {
  expect(() => {
    requirePositive('x', rupees(0));
  }).toThrow('x must be more than zero');
  for (const bad of [0, 11, 1.5, Number.NaN]) {
    expect(() => {
      requireWholeNumber('n', bad, 1, 10);
    }).toThrow('n must be a whole number from 1 to 10');
  }
});
