import type { Jurisdiction } from '../jurisdiction';
import { legal } from './legal';
import { merchants, trades } from './merchants';
import { rules } from './rules';

export const india: Jurisdiction = {
  countryCode: 'IN',
  name: 'India',
  currency: 'INR',
  locale: 'en-IN',
  timeZone: 'Asia/Kolkata',
  dateFormat: { day: 'numeric', month: 'short', year: 'numeric' },
  financialYearStart: { month: 4, day: 1 },
  calcTools: [
    'emergency_fund_target',
    'months_to_target',
    'savings_projection',
    'sip_future_value',
    'rd_maturity',
    'loan_emi',
    'prepayment_effect',
    'debt_payoff',
    'savings_rate',
    'income_tax_estimate',
  ],
  // Draft, like the legal texts: needs a lawyer's review before launch.
  disclaimer:
    'This is general information, not tax or investment advice. Fina is not a SEBI-registered investment adviser. Rules and rates change, so check the source before you act.',
  rules,
  merchants,
  trades,
  legal,
  // Placeholders: a real person and address must be named before launch. The
  // DPDP Rules 2025 (rule 14) allow at most 90 days to answer.
  grievance: {
    name: 'Fina grievance officer',
    email: 'grievance@fina.example',
    responseDays: 30,
  },
};
