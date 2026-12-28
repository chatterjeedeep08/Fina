/** What a person is asked to agree to, in the order the sign-up screen asks. */
export const consentPurposes = [
  'terms',
  'privacy',
  'ai_processing',
  'age_18_plus',
  'analytics',
  'marketing',
] as const;

export type ConsentPurpose = (typeof consentPurposes)[number];

const optional: readonly ConsentPurpose[] = ['analytics', 'marketing'];

/** Fina cannot be used without these. The others are off until turned on. */
export function isRequired(purpose: ConsentPurpose): boolean {
  return !optional.includes(purpose);
}

/** The exact words shown for one purpose. */
export interface ConsentText {
  /**
   * The label from the file plus a hash of the whole file, e.g.
   * draft-1+1a2b3c4d5e6f. Any change to the wording changes it, and everyone
   * is then asked again.
   */
  version: string;
  title: string;
  /** Plain-language summary shown above the checkbox. */
  summary: string;
  /** The checkbox's own words. */
  statement: string;
  /** The full text: paragraphs, `## ` headings and `- ` lists. May be empty. */
  body: string;
}
