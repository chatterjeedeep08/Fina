import type { CurrencyCode } from '@fina/domain';
import type { ConsentPurpose, ConsentText } from './consent';

/** Everything that differs by country. */
export interface Jurisdiction {
  /** ISO 3166-1 alpha-2. */
  countryCode: string;
  name: string;
  currency: CurrencyCode;
  /** BCP 47 tag, for showing amounts and dates. */
  locale: string;
  legal: Record<ConsentPurpose, ConsentText>;
  /** Who answers questions and complaints about personal data. */
  grievance: { name: string; email: string; responseDays: number };
}
