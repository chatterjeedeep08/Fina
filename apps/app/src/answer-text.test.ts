import type { Profile } from '@fina/api-client';
import { onboardingSteps } from '@fina/contracts';
import { expect, test } from 'vitest';
import { answerLines } from './answer-text';

const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' as const });

const answers: Profile['answers'] = {
  country: { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' },
  income: { monthly: inr('12345650'), frequency: 'irregular', stability: 'business' },
  household: { dependants: 1, sharesCosts: false },
  fixed_costs: { monthly: inr('3000000'), breakdown: null, hasEmergencyFund: true },
  debts: {
    items: [
      { type: 'credit_card', outstanding: inr('5000000'), annualRate: '42.5' },
      { type: 'home_loan', outstanding: null, annualRate: null },
    ],
  },
  risk: {
    answers: { horizon: 0, loss: 1, range: 2, experience: 3, cushion: 0 },
    appetite: 'balanced',
  },
  tax: { regime: 'unsure' },
};

test('every answer reads back in words', () => {
  expect(Object.fromEntries(onboardingSteps.map((s) => [s, answerLines(s, answers)]))).toEqual({
    country: ['India'],
    income: ['₹1,23,456.50 a month', 'Paid on no fixed schedule', 'From your own business'],
    household: ['1 person depends on your income', 'Nobody else helps with the costs'],
    fixed_costs: ['₹30,000.00 a month', 'Money set aside for emergencies'],
    debts: [
      'Credit card: ₹50,000.00, 42.5% a year',
      'Home loan: balance not known, rate not known',
    ],
    risk: ['Balanced'],
    tax: ['Not sure'],
  });
});

test('no debts and nobody to support are said, not left blank', () => {
  expect(answerLines('debts', { ...answers, debts: { items: [] } })).toEqual(['No debts']);
  const household = { dependants: 0, sharesCosts: true };
  expect(answerLines('household', { ...answers, household })[0]).toBe(
    'Nobody depends on your income',
  );
});
