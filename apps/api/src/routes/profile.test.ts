import { onboardingSteps } from '@fina/contracts';
import { schema, withUser } from '@fina/db';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { startTestApi, type TestApi, type TestUser } from '../test/api';

const { profiles } = schema;

let api: TestApi;
let user: TestUser;

beforeAll(async () => {
  api = await startTestApi();
});
afterAll(() => api.close());

beforeEach(async () => {
  user = await api.signUp();
  await api.agree(user);
});

const inr = (amountMinor: string) => ({ amountMinor, currency: 'INR' });

const answers = {
  country: { countryCode: 'IN' },
  income: { monthly: inr('12345600'), frequency: 'monthly', stability: 'salaried' },
  household: { dependants: 2, sharesCosts: true },
  fixed_costs: {
    monthly: inr('4000000'),
    breakdown: {
      housing: inr('2500000'),
      utilities: inr('500000'),
      school_fees: inr('1000000'),
      other: inr('0'),
    },
    hasEmergencyFund: false,
  },
  debts: {
    items: [
      { type: 'credit_card', outstanding: inr('5000050'), annualRate: '42.5' },
      { type: 'home_loan', outstanding: null, annualRate: null },
    ],
  },
  risk: { answers: { horizon: 2, loss: 2, range: 2, experience: 1, cushion: 1 } },
  tax: { regime: 'unsure' },
};
type Step = keyof typeof answers;

const get = async (who = user) =>
  api.app.inject({ url: '/profile', headers: { cookie: who.cookie } });
const send = (step: Step, answer: object = answers[step]) =>
  api.app.inject({
    method: 'PATCH',
    url: '/profile',
    headers: { cookie: user.cookie },
    payload: { step, answer },
  });
const upTo = async (last: Step) => {
  for (const step of onboardingSteps.slice(0, onboardingSteps.indexOf(last) + 1)) {
    expect((await send(step)).statusCode).toBe(200);
  }
};
const row = async () => (await withUser(api.db, user.id, (tx) => tx.select().from(profiles)))[0];

describe('onboarding', () => {
  test('starts at the country, with India on offer', async () => {
    const res = await get();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      step: 'country',
      countries: [{ code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' }],
      answers: { country: null, income: null, tax: null },
    });
  });

  test('all seven steps, then done, with every answer read back as given', async () => {
    const seen: string[] = [];
    for (const step of onboardingSteps) {
      seen.push((await send(step)).json<{ step: string }>().step);
    }
    expect(seen).toEqual([...onboardingSteps.slice(1), 'done']);

    expect((await get()).json()).toMatchObject({
      step: 'done',
      answers: {
        ...answers,
        country: { code: 'IN', currency: 'INR' },
        risk: { ...answers.risk, appetite: 'balanced' },
      },
    });
    expect(await row()).toMatchObject({
      onboardingStep: 'done',
      currency: 'INR',
      monthlyIncomeMinor: 12345600n,
      fixedCostsMinor: 4000000n,
      hasEmergencyFund: false,
      riskAppetite: 'balanced',
      taxRegime: 'unsure',
    });
    const me = await api.app.inject({ url: '/me', headers: { cookie: user.cookie } });
    expect(me.json()).toMatchObject({ countryCode: 'IN' });
  });

  test('stopping partway keeps the place and the answers', async () => {
    await upTo('household');
    expect((await get()).json()).toMatchObject({
      step: 'fixed_costs',
      answers: { income: answers.income, household: answers.household, fixed_costs: null },
    });
  });

  test('changing an earlier answer keeps the place and the other answers', async () => {
    await upTo('fixed_costs');
    await send('country');
    const res = await send('income', { ...answers.income, monthly: inr('0') });
    expect(res.json()).toMatchObject({
      step: 'debts',
      answers: { income: { monthly: inr('0') }, fixed_costs: answers.fixed_costs },
    });
  });

  test('no debts and only a total for costs are complete answers', async () => {
    await upTo('household');
    await send('fixed_costs', { ...answers.fixed_costs, breakdown: null });
    const res = await send('debts', { items: [] });
    expect(res.json()).toMatchObject({
      step: 'risk',
      answers: { fixed_costs: { breakdown: null }, debts: { items: [] } },
    });
  });
});

describe('refused', () => {
  test('a step that has not been reached', async () => {
    expect((await send('income')).statusCode).toBe(409);
    await upTo('country');
    expect((await send('debts')).statusCode).toBe(409);
    expect(await row()).toMatchObject({ onboardingStep: 'income', debtsSummary: null });
  });

  test('a country Fina is not in', async () => {
    const res = await send('country', { countryCode: 'DE' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'COUNTRY_UNAVAILABLE' });
    expect(await row()).toBeUndefined();
  });

  test.each<[string, Step, object]>([
    ['another currency', 'income', { monthly: { amountMinor: '1', currency: 'USD' } }],
    ['a negative amount', 'income', { monthly: inr('-1') }],
    ['an absurd amount', 'income', { monthly: inr('100000000000000') }],
    ['a fraction of a paisa', 'income', { monthly: inr('1.5') }],
    ['a breakdown that does not add up', 'fixed_costs', { monthly: inr('4000001') }],
    [
      'a debt in another currency',
      'debts',
      {
        items: [
          { type: 'other', outstanding: { amountMinor: '1', currency: 'EUR' }, annualRate: null },
        ],
      },
    ],
    [
      'a rate that is not a number',
      'debts',
      {
        items: [{ type: 'other', outstanding: null, annualRate: 'high' }],
      },
    ],
    ['a missing risk answer', 'risk', { answers: { horizon: 1 } }],
  ])('%s', async (_, step, change) => {
    await upTo('risk');
    const before = await row();
    expect((await send(step, { ...answers[step], ...change })).statusCode).toBe(400);
    expect(await row()).toEqual(before);
  });

  test('anyone who has not agreed to the required items', async () => {
    user = await api.signUp();
    for (const res of [await get(), await send('country')]) {
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'CONSENT_REQUIRED' });
    }
    expect(await row()).toBeUndefined();
  });

  test('anyone signed out', async () => {
    user = { id: '', cookie: '' };
    expect((await get()).statusCode).toBe(401);
    expect((await send('country')).statusCode).toBe(401);
  });
});

test("one person's profile says nothing about another's", async () => {
  await upTo('income');
  const other = await api.signUp();
  await api.agree(other);
  expect((await get(other)).json()).toMatchObject({ step: 'country', answers: { income: null } });
});
