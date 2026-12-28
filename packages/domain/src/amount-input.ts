import { MINOR_UNIT_EXPONENT, type CurrencyCode, type Money } from './money';

// Text fields for money. What the person sees has the locale's separators
// ("1,23,456.5"); what the app keeps is a plain decimal string ("123456.5").
// Intl's formatToParts is avoided on purpose: not every phone's JavaScript
// engine has it.

/** Twelve digits is a lakh crore less one rupee, and still exact as a number. */
const MAX_WHOLE_DIGITS = 12;

function separators(locale: string): { group: string; decimal: string } {
  const marks = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 })
    .format(1234567.5)
    .replace(/\d/g, '');
  return { group: marks.charAt(0), decimal: marks.charAt(marks.length - 1) };
}

/** The symbol the locale uses for a currency, e.g. ₹. */
export function currencySymbol(currency: CurrencyCode, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency })
    .format(0)
    .replace(/[\d\s.,]/g, '');
}

/** Typed or pasted text to a plain decimal string, dropping what does not belong. */
export function cleanAmount(text: string, currency: CurrencyCode, locale: string): string {
  const { decimal } = separators(locale);
  const [whole = '', ...rest] = text.split(decimal).map((part) => part.replace(/\D/g, ''));
  const digits = whole.replace(/^0+(?=\d)/, '').slice(0, MAX_WHOLE_DIGITS);
  if (rest.length === 0) return digits;
  return `${digits || '0'}.${rest.join('').slice(0, MINOR_UNIT_EXPONENT[currency])}`;
}

/** A plain decimal string with the locale's separators: "123456.5" to "1,23,456.5". */
export function groupAmount(plain: string, locale: string): string {
  if (plain === '') return '';
  const [whole = '', fraction] = plain.split('.');
  const grouped = new Intl.NumberFormat(locale).format(Number(whole));
  return fraction === undefined ? grouped : grouped + separators(locale).decimal + fraction;
}

/**
 * What a field should show after an edit. Text is regrouped while the person
 * types or deletes at the end. An edit further in is left as typed, because
 * replacing the text there would throw the cursor to the end; the field
 * regroups it on blur.
 */
export function amountAfterEdit(
  before: string,
  after: string,
  currency: CurrencyCode,
  locale: string,
): string {
  const atEnd = after.startsWith(before) || before.startsWith(after);
  return atEnd ? groupAmount(cleanAmount(after, currency, locale), locale) : after;
}

/** The Money for a plain decimal string, or null if the field is empty. */
export function plainToMoney(plain: string, currency: CurrencyCode): Money | null {
  if (plain === '') return null;
  const [whole = '', fraction = ''] = plain.split('.');
  return {
    amountMinor: BigInt(whole + fraction.padEnd(MINOR_UNIT_EXPONENT[currency], '0')),
    currency,
  };
}

/** The plain decimal string for an amount of zero or more, without a needless ".00". */
export function moneyToPlain(m: Money): string {
  const exp = MINOR_UNIT_EXPONENT[m.currency];
  const digits = m.amountMinor.toString().padStart(exp + 1, '0');
  const fraction = digits.slice(-exp);
  const whole = digits.slice(0, -exp);
  return /^0+$/.test(fraction) ? whole : `${whole}.${fraction}`;
}
