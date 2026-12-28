import type { Jurisdiction } from '../jurisdiction';
import { legal } from './legal';

export const india: Jurisdiction = {
  countryCode: 'IN',
  name: 'India',
  currency: 'INR',
  locale: 'en-IN',
  legal,
  // Placeholders: a real person and address must be named before launch. The
  // DPDP Rules 2025 (rule 14) allow at most 90 days to answer.
  grievance: {
    name: 'Fina grievance officer',
    email: 'grievance@fina.example',
    responseDays: 30,
  },
};
