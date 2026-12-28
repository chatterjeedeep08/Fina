import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { oneOf } from './types';
import { users } from './users';

const steps = [
  'country',
  'income',
  'household',
  'fixed_costs',
  'debts',
  'risk',
  'tax',
  'done',
] as const;
const frequencies = ['monthly', 'weekly', 'irregular'] as const;
const stabilities = ['salaried', 'variable', 'business'] as const;
const appetites = ['cautious', 'balanced', 'adventurous'] as const;
const regimes = ['old', 'new', 'unsure'] as const;

/** Amounts inside jsonb are strings of minor units, so they stay exact. */
export interface StoredDebt {
  type: 'credit_card' | 'personal_loan' | 'home_loan' | 'vehicle_loan' | 'other';
  outstandingMinor: string | null;
  /** Per cent a year. */
  annualRate: string | null;
}

export interface StoredCosts {
  housing: string;
  utilities: string;
  school_fees: string;
  other: string;
}

export interface StoredRiskAnswers {
  horizon: number;
  loss: number;
  range: number;
  experience: number;
  cushion: number;
}

/**
 * What a person told us about their finances in onboarding, one row each. The
 * row appears with the first answer; a null column is a question not reached.
 * The country is in users.country_code.
 */
export const profiles = pgTable(
  'profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The first step not answered yet, or done. */
    onboardingStep: text('onboarding_step', { enum: steps }).notNull(),
    /** ISO 4217. Every amount in this row is in it. */
    currency: char('currency', { length: 3 }).notNull(),
    monthlyIncomeMinor: bigint('monthly_income_minor', { mode: 'bigint' }),
    incomeFrequency: text('income_frequency', { enum: frequencies }),
    incomeStability: text('income_stability', { enum: stabilities }),
    dependants: smallint('dependants'),
    sharesCosts: boolean('shares_costs'),
    fixedCostsMinor: bigint('fixed_costs_minor', { mode: 'bigint' }),
    /** Null when only the total was given. */
    fixedCostsBreakdown: jsonb('fixed_costs_breakdown').$type<StoredCosts>(),
    hasEmergencyFund: boolean('has_emergency_fund'),
    /** An empty list means no debts. */
    debtsSummary: jsonb('debts_summary').$type<StoredDebt[]>(),
    riskAnswers: jsonb('risk_answers').$type<StoredRiskAnswers>(),
    /** Worked out from risk_answers by riskAppetite() in @fina/domain. */
    riskAppetite: text('risk_appetite', { enum: appetites }),
    taxRegime: text('tax_regime', { enum: regimes }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('profiles_step_check', sql`${t.onboardingStep} in (${oneOf(steps)})`),
    check('profiles_income_check', sql`${t.monthlyIncomeMinor} >= 0`),
    check('profiles_frequency_check', sql`${t.incomeFrequency} in (${oneOf(frequencies)})`),
    check('profiles_stability_check', sql`${t.incomeStability} in (${oneOf(stabilities)})`),
    check('profiles_dependants_check', sql`${t.dependants} >= 0`),
    check('profiles_fixed_costs_check', sql`${t.fixedCostsMinor} >= 0`),
    check('profiles_appetite_check', sql`${t.riskAppetite} in (${oneOf(appetites)})`),
    check('profiles_regime_check', sql`${t.taxRegime} in (${oneOf(regimes)})`),
  ],
);
