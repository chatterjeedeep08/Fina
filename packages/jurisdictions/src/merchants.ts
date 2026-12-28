import type { CategoryId } from '@fina/domain';

/**
 * Names to look for in who was paid, by category. They are lower case, without
 * punctuation. `*` at the end also matches longer words: "pharma*" finds
 * "pharmacy". When several match, the longest name decides.
 */
export type Names = Partial<Record<CategoryId, readonly string[]>>;

/** Splits a list written with commas and line breaks. */
export const names = (text: string): string[] =>
  text
    .split(/[,\n]/)
    .map((name) => name.trim())
    .filter(Boolean);
