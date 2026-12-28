import { readFile } from 'node:fs/promises';
import { consentPurposes, type ConsentPurpose, type ConsentText } from './consent';
import { parseLegalText } from './legal-source';

/** Reads a country's legal texts from disk, for the generator and its test. */
export async function readLegalTexts(
  country: string,
): Promise<Record<ConsentPurpose, ConsentText>> {
  const entries = await Promise.all(
    consentPurposes.map(async (purpose) => {
      const file = `../${country}/legal/${purpose.replaceAll('_', '-')}.md`;
      return [purpose, parseLegalText(await readFile(new URL(file, import.meta.url), 'utf8'))];
    }),
  );
  return Object.fromEntries(entries) as Record<ConsentPurpose, ConsentText>;
}
