import type { Profile } from '@fina/api-client';
import { describe, expect, test } from 'vitest';
import { cleanRate, costsTotal, emptyDebt, readForm, startForm, type Forms } from './onboarding';

const india = { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' } as const;
const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' as const });

const answered: Profile['answers'] = {
  country: india,
  income: { monthly: inr('12345650'), frequency: 'monthly', stability: 'salaried' },
  household: { dependants: 0, sharesCosts: false },
  fixed_costs: {
    monthly: inr('3000000'),
    breakdown: {
      housing: inr('2500000'),
      utilities: inr('500000'),
      school_fees: inr('0'),
      other: inr('0'),
    },
    hasEmergencyFund: false,
  },
  debts: {
    items: [
      { type: 'credit_card', outstanding: inr('5000000'), annualRate: '42.5' },
      { type: 'other', outstanding: null, annualRate: null },
    ],
  },
  risk: {
    answers: { horizon: 0, loss: 1, range: 2, experience: 3, cushion: 0 },
    appetite: 'balanced',
  },
  tax: { regime: 'unsure' },
};
const nothing: Profile['answers'] = {
  country: null,
  income: null,
  household: null,
  fixed_costs: null,
  debts: null,
  risk: null,
  tax: null,
};

describe('going back to a step', () => {
  test('shows the earlier answer, and saving it unchanged sends the same answer', () => {
    const again = <S extends keyof Forms>(step: S) =>
      readForm[step](startForm[step](answered, [india]), 'INR');
    expect(again('country')).toEqual({ answer: { countryCode: 'IN' } });
    expect(again('income')).toEqual({ answer: answered.income });
    expect(again('household')).toEqual({ answer: answered.household });
    expect(again('fixed_costs')).toEqual({ answer: answered.fixed_costs });
    expect(again('debts')).toEqual({ answer: answered.debts });
    expect(again('risk')).toEqual({ answer: { answers: answered.risk?.answers } });
    expect(again('tax')).toEqual({ answer: answered.tax });
    expect(startForm.income(answered, [india]).monthly).toBe('123456.50');
  });

  test('having said no debts is remembered as no, not as unanswered', () => {
    expect(startForm.debts({ ...answered, debts: { items: [] } }, [india]).any).toBe(false);
    expect(startForm.debts(nothing, [india]).any).toBeNull();
  });
});

describe('a step left empty', () => {
  test('asks for an answer, except the only country, which is preselected', () => {
    expect(readForm.country(startForm.country(nothing, [india]), 'INR')).toHaveProperty('answer');
    expect(startForm.country(nothing, [india, { ...india, code: 'XX' }]).code).toBeNull();
    for (const step of ['income', 'household', 'fixed_costs', 'debts', 'risk', 'tax'] as const) {
      const empty = <S extends keyof Forms>(s: S) =>
        readForm[s](startForm[s](nothing, [india]), 'INR');
      expect(empty(step)).toHaveProperty('problem');
    }
  });

  test('zero is an answer', () => {
    const form: Forms['income'] = { monthly: '0', frequency: 'irregular', stability: 'variable' };
    expect(readForm.income(form, 'INR')).toMatchObject({ answer: { monthly: inr('0') } });
  });
});

describe('fixed costs', () => {
  const form: Forms['fixed_costs'] = {
    total: '100',
    itemised: true,
    parts: { housing: '25000', utilities: '', school_fees: '99.5', other: '' },
    hasEmergencyFund: true,
  };

  test('item by item, the total is the sum and empty items are zero', () => {
    expect(costsTotal(form.parts, 'INR').amountMinor).toBe(2509950n);
    expect(readForm.fixed_costs(form, 'INR')).toMatchObject({
      answer: { monthly: inr('2509950'), breakdown: { utilities: inr('0') } },
    });
  });

  test('as one total, items typed earlier are not sent', () => {
    expect(readForm.fixed_costs({ ...form, itemised: false }, 'INR')).toMatchObject({
      answer: { monthly: inr('10000'), breakdown: null },
    });
  });
});

describe('debts', () => {
  test('saying no drops anything typed before', () => {
    expect(readForm.debts({ any: false, items: [emptyDebt(0)] }, 'INR')).toEqual({
      answer: { items: [] },
    });
  });

  test('each debt needs a type; balance and rate may be unknown', () => {
    const known = { ...emptyDebt(0), type: 'home_loan' as const };
    expect(readForm.debts({ any: true, items: [known, emptyDebt(1)] }, 'INR')).toEqual({
      problem: 'Choose a type for debt 2.',
    });
    expect(readForm.debts({ any: true, items: [known] }, 'INR')).toEqual({
      answer: { items: [{ type: 'home_loan', outstanding: null, annualRate: null }] },
    });
  });

  test.each([
    ['10.5%', '10.5'],
    ['8,75', '8.75'],
    ['12.345', '12.34'],
    ['1234', '123'],
    ['abc', ''],
  ])('the rate %s is read as %s', (typed, expected) => {
    expect(cleanRate(typed)).toBe(expected);
  });

  test.each([
    ['12.', '12'],
    ['.5', '0.5'],
    ['.', null],
  ])('a rate left as %s is sent as %s', (typed, sent) => {
    const items = [{ ...emptyDebt(0), type: 'other' as const, annualRate: typed }];
    expect(readForm.debts({ any: true, items }, 'INR')).toMatchObject({
      answer: { items: [{ annualRate: sent }] },
    });
  });
});
