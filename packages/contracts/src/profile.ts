import { RISK_APPETITES, RISK_OPTION_COUNT, sum, type RiskQuestion } from '@fina/domain';
import { z } from 'zod';
import { MoneyJson } from './money';

/** The onboarding steps, in the order they are asked. */
export const onboardingSteps = [
  'country',
  'income',
  'household',
  'fixed_costs',
  'debts',
  'risk',
  'tax',
] as const;
export type OnboardingStep = (typeof onboardingSteps)[number];

export const incomeFrequencies = ['monthly', 'weekly', 'irregular'] as const;
export const incomeStabilities = ['salaried', 'variable', 'business'] as const;
export const debtTypes = [
  'credit_card',
  'personal_loan',
  'home_loan',
  'vehicle_loan',
  'other',
] as const;
export const taxRegimes = ['old', 'new', 'unsure'] as const;
export const costKinds = ['housing', 'utilities', 'school_fees', 'other'] as const;

/** A lakh crore rupees. Far above any real answer, far below what a bigint column holds. */
const MAX_AMOUNT_MINOR = 100_000_000_000_000n;

const amount = MoneyJson.refine((m) => m.amountMinor >= 0n && m.amountMinor < MAX_AMOUNT_MINOR, {
  error: 'must be zero or more, and below the limit',
});

const income = z.object({
  /** Take-home pay in a typical month. */
  monthly: amount,
  frequency: z.enum(incomeFrequencies),
  stability: z.enum(incomeStabilities),
});

const household = z.object({
  dependants: z.number().int().min(0).max(20),
  /** Whether anyone else helps pay the household's costs. */
  sharesCosts: z.boolean(),
});

const breakdown = z.object({
  housing: amount,
  utilities: amount,
  school_fees: amount,
  other: amount,
} satisfies Record<(typeof costKinds)[number], typeof amount>);

const fixedCosts = z
  .object({
    monthly: amount,
    /** Null when the person gave only the total. */
    breakdown: breakdown.nullable(),
    hasEmergencyFund: z.boolean(),
  })
  .refine(
    ({ monthly, breakdown: parts }) => {
      if (parts === null) return true;
      const all = costKinds.map((k) => parts[k]);
      return (
        all.every((m) => m.currency === monthly.currency) &&
        sum(all, monthly.currency).amountMinor === monthly.amountMinor
      );
    },
    { error: 'the breakdown must add up to the total' },
  );

const debt = z.object({
  type: z.enum(debtTypes),
  /** Null when the person does not know it. */
  outstanding: amount.nullable(),
  /** Per cent a year, as a decimal string, e.g. "10.5". Null when not known. */
  annualRate: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .nullable(),
});
/** An empty list means no debts. */
const debts = z.object({ items: z.array(debt).max(20) });

const riskOption = z
  .number()
  .int()
  .min(0)
  .max(RISK_OPTION_COUNT - 1);
const riskAnswers = z.object({
  horizon: riskOption,
  loss: riskOption,
  range: riskOption,
  experience: riskOption,
  cushion: riskOption,
} satisfies Record<RiskQuestion, typeof riskOption>);

const tax = z.object({ regime: z.enum(taxRegimes) });

/** One answered step. Sent again to change an earlier answer. */
export const StepAnswer = z.discriminatedUnion('step', [
  z.object({
    step: z.literal('country'),
    answer: z.object({ countryCode: z.string().regex(/^[A-Z]{2}$/) }),
  }),
  z.object({ step: z.literal('income'), answer: income }),
  z.object({ step: z.literal('household'), answer: household }),
  z.object({ step: z.literal('fixed_costs'), answer: fixedCosts }),
  z.object({ step: z.literal('debts'), answer: debts }),
  z.object({ step: z.literal('risk'), answer: z.object({ answers: riskAnswers }) }),
  z.object({ step: z.literal('tax'), answer: tax }),
]);

const country = z.object({
  /** ISO 3166-1 alpha-2. */
  code: z.string(),
  name: z.string(),
  currency: MoneyJson.in.shape.currency,
  /** BCP 47 tag, for showing amounts and dates. */
  locale: z.string(),
});

export const Profile = z.object({
  /** The first step not answered yet, or done. */
  step: z.enum([...onboardingSteps, 'done']),
  /** Where Fina can be used. */
  countries: z.array(country),
  /** Answers so far; null for steps not reached. */
  answers: z.object({
    country: country.nullable(),
    income: income.nullable(),
    household: household.nullable(),
    fixed_costs: fixedCosts.nullable(),
    debts: debts.nullable(),
    risk: z.object({ answers: riskAnswers, appetite: z.enum(RISK_APPETITES) }).nullable(),
    tax: tax.nullable(),
  }),
});
