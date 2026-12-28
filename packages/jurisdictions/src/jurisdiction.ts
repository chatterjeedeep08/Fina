import type { CurrencyCode } from '@fina/domain';
import type { ConsentPurpose, ConsentText } from './consent';
import type { Names } from './merchants';
import type { RuleParam } from './rules';

/** The calculations the assistant can run. */
export type CalcTool =
  | 'emergency_fund_target'
  | 'months_to_target'
  | 'savings_projection'
  | 'sip_future_value'
  | 'rd_maturity'
  | 'loan_emi'
  | 'prepayment_effect'
  | 'debt_payoff'
  | 'savings_rate'
  | 'income_tax_estimate';

/** Everything that differs by country. */
export interface Jurisdiction {
  /** ISO 3166-1 alpha-2. */
  countryCode: string;
  name: string;
  currency: CurrencyCode;
  /** BCP 47 tag, for showing amounts and dates. */
  locale: string;
  /** IANA name. Decides which day it is when looking up a rule. */
  timeZone: string;
  /** How dates are shown, for Intl.DateTimeFormat with the locale above. */
  dateFormat: Intl.DateTimeFormatOptions;
  /** The first day of the financial year. */
  financialYearStart: { month: number; day: number };
  /** Calculations that make sense in this country. */
  calcTools: readonly CalcTool[];
  /** Shown wherever an answer touches tax or investments. */
  disclaimer: string;
  /** Tax and savings figures, each with its dates and source. */
  rules: readonly RuleParam[];
  /** Companies, and what each is paid for. */
  merchants: Names;
  /** Words in the names of small businesses that say what they sell. */
  trades: Names;
  legal: Record<ConsentPurpose, ConsentText>;
  /** Who answers questions and complaints about personal data. */
  grievance: { name: string; email: string; responseDays: number };
}
