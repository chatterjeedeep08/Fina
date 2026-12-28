import type { Profile } from '@fina/api-client';
import type { OnboardingStep } from '@fina/contracts';
import { formatMoney, type RiskAppetite } from '@fina/domain';
import { fromWire, type Debt, type Forms } from './onboarding';

// How saved onboarding answers read in the list under Settings.

type Answers = Profile['answers'];
type Given<S extends OnboardingStep> = NonNullable<Answers[S]>;
type WireMoney = Given<'income'>['monthly'];

export const debtLabel: Record<Debt['type'], string> = {
  credit_card: 'Credit card',
  personal_loan: 'Personal loan',
  home_loan: 'Home loan',
  vehicle_loan: 'Vehicle loan',
  other: 'Something else',
};

export const appetiteLabel: Record<RiskAppetite, string> = {
  cautious: 'Cautious',
  balanced: 'Balanced',
  adventurous: 'Comfortable with risk',
};

export const regimeLabel: Record<NonNullable<Forms['tax']['regime']>, string> = {
  new: 'New regime',
  old: 'Old regime',
  unsure: 'Not sure',
};

const paid: Record<Given<'income'>['frequency'], string> = {
  monthly: 'Paid once a month',
  weekly: 'Paid weekly or more often',
  irregular: 'Paid on no fixed schedule',
};

const steadiness: Record<Given<'income'>['stability'], string> = {
  salaried: 'Steady',
  variable: 'It varies',
  business: 'From your own business',
};

export const answerTitle: Record<OnboardingStep, string> = {
  country: 'Country',
  income: 'Income',
  household: 'Household',
  fixed_costs: 'Fixed monthly costs',
  debts: 'Debts',
  risk: 'Risk',
  tax: 'Tax regime',
};

/** One line for each thing said, or none if the step has no answer. */
export function answerLines(step: OnboardingStep, answers: Answers): string[] {
  const { country, income, household, fixed_costs: costs, debts, risk, tax } = answers;
  const money = (m: WireMoney) => formatMoney(fromWire(m), country?.locale);
  switch (step) {
    case 'country':
      return country ? [country.name] : [];
    case 'income':
      return income
        ? [`${money(income.monthly)} a month`, paid[income.frequency], steadiness[income.stability]]
        : [];
    case 'household': {
      if (!household) return [];
      const { dependants: n, sharesCosts } = household;
      return [
        n === 0
          ? 'Nobody depends on your income'
          : n === 1
            ? '1 person depends on your income'
            : `${String(n)} people depend on your income`,
        sharesCosts ? 'Someone else helps with the costs' : 'Nobody else helps with the costs',
      ];
    }
    case 'fixed_costs':
      return costs
        ? [
            `${money(costs.monthly)} a month`,
            costs.hasEmergencyFund
              ? 'Money set aside for emergencies'
              : 'No money set aside for emergencies',
          ]
        : [];
    case 'debts':
      if (!debts) return [];
      if (debts.items.length === 0) return ['No debts'];
      return debts.items.map(({ type, outstanding, annualRate }) =>
        [
          `${debtLabel[type]}: ${outstanding ? money(outstanding) : 'balance not known'}`,
          annualRate === null ? 'rate not known' : `${annualRate}% a year`,
        ].join(', '),
      );
    case 'risk':
      return risk ? [appetiteLabel[risk.appetite]] : [];
    case 'tax':
      return tax ? [regimeLabel[tax.regime]] : [];
  }
}
