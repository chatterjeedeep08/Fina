import { MINOR_UNIT_EXPONENT, type CurrencyCode, type Money } from './money';

const DEFAULT_LOCALE = 'en-IN';

/** Exact decimal string, e.g. 12345n INR -> "123.45". Intl formats these without float rounding. */
function toDecimalString(m: Money): Intl.StringNumericLiteral {
  const exp = MINOR_UNIT_EXPONENT[m.currency];
  const abs = m.amountMinor < 0n ? -m.amountMinor : m.amountMinor;
  const digits = abs.toString().padStart(exp + 1, '0');
  const cut = digits.length - exp;
  const sign = m.amountMinor < 0n ? '-' : '';
  return `${sign}${digits.slice(0, cut)}.${digits.slice(cut)}` as Intl.StringNumericLiteral;
}

// ponytail: a new Intl.NumberFormat per call; cache per (locale, currency) if lists get slow.
export function formatMoney(m: Money, locale: string = DEFAULT_LOCALE): string {
  const exp = MINOR_UNIT_EXPONENT[m.currency];
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
    minimumFractionDigits: exp,
    maximumFractionDigits: exp,
  }).format(toDecimalString(m));
}

/** Short form for cards: ₹1.2L, ₹3.4Cr in en-IN. Rounded, so display only. */
export function formatMoneyCompact(m: Money, locale: string = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(toDecimalString(m));
}

/**
 * Parses a user-typed amount using the locale's group and decimal separators.
 * Accepts the currency symbol or code, any spaces (incl. NBSP), and '-' or U+2212.
 * Rejects more fraction digits than the currency has instead of rounding.
 */
export function parseMoney(
  input: string,
  currency: CurrencyCode,
  locale: string = DEFAULT_LOCALE,
): Money {
  const exp = MINOR_UNIT_EXPONENT[currency];
  // One fraction digit forces a decimal part, so every locale reports its separator.
  const parts = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).formatToParts(-1234567.5);
  const valuesOf = (type: Intl.NumberFormatPartTypes): string[] =>
    parts.filter((p) => p.type === type).map((p) => p.value);

  let s = input;
  for (const symbol of valuesOf('currency')) s = s.replaceAll(symbol, '');
  s = s.replace(new RegExp(currency, 'gi'), '').replace(/[\s\p{Cf}]/gu, '');
  for (const group of valuesOf('group')) s = s.replaceAll(group, '');

  const negative = /^[-−]/.test(s);
  if (negative) s = s.slice(1);
  s = s.replace(valuesOf('decimal').join(''), '.');

  if (!/^\d+(\.\d+)?$/.test(s)) throw new SyntaxError(`Not a valid ${currency} amount: "${input}"`);
  const dot = s.indexOf('.');
  const whole = dot === -1 ? s : s.slice(0, dot);
  const fraction = dot === -1 ? '' : s.slice(dot + 1);
  if (fraction.length > exp) {
    throw new RangeError(`${currency} has ${String(exp)} fraction digits, got "${input}"`);
  }
  const amountMinor = BigInt(whole + fraction.padEnd(exp, '0'));
  return { amountMinor: negative ? -amountMinor : amountMinor, currency };
}
