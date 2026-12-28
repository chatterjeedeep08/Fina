import { describe, expect, test } from 'vitest';
import { riskAppetite, type RiskAnswers } from './risk';

const answers = (
  horizon: number,
  loss: number,
  range: number,
  experience: number,
  cushion: number,
): RiskAnswers => ({ horizon, loss, range, experience, cushion });

describe('riskAppetite', () => {
  test.each([
    [answers(0, 0, 0, 0, 0), 'cautious'],
    [answers(1, 1, 1, 1, 1), 'cautious'],
    [answers(2, 1, 1, 1, 1), 'balanced'],
    [answers(2, 2, 2, 2, 2), 'balanced'],
    [answers(3, 2, 2, 2, 2), 'adventurous'],
    [answers(3, 3, 3, 3, 3), 'adventurous'],
  ])('%o is %s', (given, expected) => {
    expect(riskAppetite(given)).toBe(expected);
  });

  test('needing the money soon, or having no cushion, rules out adventurous', () => {
    expect(riskAppetite(answers(0, 3, 3, 3, 3))).toBe('balanced');
    expect(riskAppetite(answers(3, 3, 3, 3, 0))).toBe('balanced');
  });

  test.each([-1, 4, 1.5, Number.NaN])('rejects %d as an answer', (bad) => {
    expect(() => riskAppetite(answers(1, 1, bad, 1, 1))).toThrow(RangeError);
  });
});
