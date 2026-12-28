import type { Profile, StepAnswer } from '@fina/api-client';
import { costKinds, onboardingSteps, type OnboardingStep } from '@fina/contracts';
import {
  moneyToPlain,
  plainToMoney,
  RISK_QUESTIONS,
  sum,
  type CurrencyCode,
  type Money,
  type RiskAnswers,
  type RiskQuestion,
} from '@fina/domain';

// What each onboarding step holds while it is being filled in, and how that
// turns into an answer for the API. Amounts are plain decimal strings.

type Answers = Profile['answers'];
type Answer<S extends OnboardingStep> = Extract<StepAnswer, { step: S }>['answer'];
export type CostKind = (typeof costKinds)[number];
export type Debt = Answer<'debts'>['items'][number];

export interface DebtForm {
  /** Tells rows apart on screen. */
  key: number;
  type: Debt['type'] | null;
  outstanding: string;
  annualRate: string;
}

export interface Forms {
  country: { code: string | null };
  income: {
    monthly: string;
    frequency: Answer<'income'>['frequency'] | null;
    stability: Answer<'income'>['stability'] | null;
  };
  household: { dependants: string; sharesCosts: boolean | null };
  fixed_costs: {
    total: string;
    /** Whether the total is added up from `parts`. */
    itemised: boolean;
    parts: Record<CostKind, string>;
    hasEmergencyFund: boolean | null;
  };
  debts: { any: boolean | null; items: DebtForm[] };
  risk: Partial<RiskAnswers>;
  tax: { regime: Answer<'tax'>['regime'] | null };
}

type WireMoney = Answer<'income'>['monthly'];

export const fromWire = (m: WireMoney): Money => ({
  amountMinor: BigInt(m.amountMinor),
  currency: m.currency,
});

const toPlain = (m: WireMoney): string => moneyToPlain(fromWire(m));

export const toWire = (m: Money): WireMoney => ({
  amountMinor: m.amountMinor.toString(),
  currency: m.currency,
});

export const emptyDebt = (key: number): DebtForm => ({
  key,
  type: null,
  outstanding: '',
  annualRate: '',
});

const noParts: Record<CostKind, string> = {
  housing: '',
  utilities: '',
  school_fees: '',
  other: '',
};

/** The form for each step, filled with the answer given before, if any. */
export const startForm: {
  [S in OnboardingStep]: (answers: Answers, countries: Profile['countries']) => Forms[S];
} = {
  country: ({ country }, countries) => ({
    // With one country there is nothing to choose between.
    code: country?.code ?? (countries.length === 1 ? (countries[0]?.code ?? null) : null),
  }),
  income: ({ income }) => ({
    monthly: income ? toPlain(income.monthly) : '',
    frequency: income?.frequency ?? null,
    stability: income?.stability ?? null,
  }),
  household: ({ household }) => ({
    dependants: household ? String(household.dependants) : '',
    sharesCosts: household?.sharesCosts ?? null,
  }),
  fixed_costs: ({ fixed_costs: costs }) => {
    const parts = costs?.breakdown;
    return {
      total: costs ? toPlain(costs.monthly) : '',
      itemised: Boolean(parts),
      parts: parts
        ? {
            housing: toPlain(parts.housing),
            utilities: toPlain(parts.utilities),
            school_fees: toPlain(parts.school_fees),
            other: toPlain(parts.other),
          }
        : noParts,
      hasEmergencyFund: costs?.hasEmergencyFund ?? null,
    };
  },
  debts: ({ debts }) => ({
    any: debts ? debts.items.length > 0 : null,
    items: (debts?.items ?? []).map((d, key) => ({
      key,
      type: d.type,
      outstanding: d.outstanding ? toPlain(d.outstanding) : '',
      annualRate: d.annualRate ?? '',
    })),
  }),
  risk: ({ risk }) => risk?.answers ?? {},
  tax: ({ tax }) => ({ regime: tax?.regime ?? null }),
};

/** The parts of the fixed costs added up. Parts left empty count as zero. */
export function costsTotal(parts: Record<CostKind, string>, currency: CurrencyCode): Money {
  return sum(
    costKinds.flatMap((kind) => plainToMoney(parts[kind], currency) ?? []),
    currency,
  );
}

/** Digits with at most two decimals, as in "10.5" per cent. */
export function cleanRate(text: string): string {
  return /^\d{0,3}(\.\d{0,2})?/.exec(text.replace(',', '.').replace(/[^\d.]/g, ''))?.[0] ?? '';
}

function toRate(text: string): string | null {
  if (!/\d/.test(text)) return null;
  const [whole = '', fraction = ''] = text.split('.');
  return (whole || '0') + (fraction && `.${fraction}`);
}

/** Every risk question answered, or undefined. */
export function allRiskAnswers(form: Partial<RiskAnswers>): RiskAnswers | undefined {
  return RISK_QUESTIONS.every((q: RiskQuestion) => form[q] !== undefined)
    ? (form as RiskAnswers)
    : undefined;
}

/** What to send, or what the person still has to do. */
export type Read<S extends OnboardingStep> = { answer: Answer<S> } | { problem: string };

export const readForm: {
  [S in OnboardingStep]: (form: Forms[S], currency: CurrencyCode) => Read<S>;
} = {
  country: ({ code }) =>
    code === null ? { problem: 'Choose your country.' } : { answer: { countryCode: code } },

  income: ({ monthly, frequency, stability }, currency) => {
    const amount = plainToMoney(monthly, currency);
    if (!amount) return { problem: 'Enter your monthly income. Put 0 if you have none right now.' };
    if (!frequency) return { problem: 'Choose how often you are paid.' };
    if (!stability) return { problem: 'Choose how steady your income is.' };
    return { answer: { monthly: toWire(amount), frequency, stability } };
  },

  household: ({ dependants, sharesCosts }) => {
    if (dependants === '') {
      return { problem: 'Enter how many people depend on your income. Put 0 if nobody does.' };
    }
    if (Number(dependants) > 20) return { problem: 'Enter a number of people up to 20.' };
    if (sharesCosts === null) return { problem: 'Choose whether anyone else helps pay.' };
    return { answer: { dependants: Number(dependants), sharesCosts } };
  },

  fixed_costs: ({ total, itemised, parts, hasEmergencyFund }, currency) => {
    const filled = itemised ? costKinds.some((k) => parts[k] !== '') : total !== '';
    if (!filled) return { problem: 'Enter your fixed costs. Put 0 if you have none.' };
    if (hasEmergencyFund === null) {
      return { problem: 'Choose whether you have money set aside for emergencies.' };
    }
    const zero: Money = { amountMinor: 0n, currency };
    const part = (kind: CostKind) => toWire(plainToMoney(parts[kind], currency) ?? zero);
    return {
      answer: {
        monthly: toWire(
          itemised ? costsTotal(parts, currency) : (plainToMoney(total, currency) ?? zero),
        ),
        breakdown: itemised
          ? {
              housing: part('housing'),
              utilities: part('utilities'),
              school_fees: part('school_fees'),
              other: part('other'),
            }
          : null,
        hasEmergencyFund,
      },
    };
  },

  debts: ({ any, items }, currency) => {
    if (any === null) return { problem: 'Choose whether you owe money on anything.' };
    if (!any) return { answer: { items: [] } };
    const read: Debt[] = [];
    for (const { type, outstanding, annualRate } of items) {
      if (!type) return { problem: `Choose a type for debt ${String(read.length + 1)}.` };
      const amount = plainToMoney(outstanding, currency);
      read.push({
        type,
        outstanding: amount && toWire(amount),
        annualRate: toRate(annualRate),
      });
    }
    if (read.length === 0) return { problem: 'Add a debt, or choose No.' };
    return { answer: { items: read } };
  },

  risk: (form) => {
    const answers = allRiskAnswers(form);
    return answers ? { answer: { answers } } : { problem: 'Answer all five questions.' };
  },

  tax: ({ regime }) =>
    regime ? { answer: { regime } } : { problem: 'Choose one. "Not sure" is fine.' },
};

export const stepNumber = (step: OnboardingStep): number => onboardingSteps.indexOf(step) + 1;
export const stepBefore = (step: OnboardingStep): OnboardingStep | undefined =>
  onboardingSteps[onboardingSteps.indexOf(step) - 1];
export const stepAfter = (step: OnboardingStep): OnboardingStep | undefined =>
  onboardingSteps[onboardingSteps.indexOf(step) + 1];
