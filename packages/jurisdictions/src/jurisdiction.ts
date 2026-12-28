import type { ConsentPurpose, ConsentText } from './consent';

/** Everything that differs by country. */
export interface Jurisdiction {
  /** ISO 3166-1 alpha-2. */
  countryCode: string;
  legal: Record<ConsentPurpose, ConsentText>;
  /** Who answers questions and complaints about personal data. */
  grievance: { name: string; email: string; responseDays: number };
}
