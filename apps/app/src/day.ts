// Calendar days. Kept as "2026-12-05", typed and shown in day-month-year order,
// which holds for India and Europe. A country with another order needs a change here.

const pad = (n: number) => String(n).padStart(2, '0');

/** The day it is where the person is, `offset` days from now. */
export function today(offset = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "5/12/2026", "05-12-2026" or "05122026" to "2026-12-05"; null if it is no such day. */
export function parseDay(text: string): string | null {
  const match =
    /^(\d{1,2})[^\d](\d{1,2})[^\d](\d{4})$/.exec(text.trim()) ??
    /^(\d{2})(\d{2})(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC turns 31 February into 3 March.
  const real = date.getUTCDate() === day && date.getUTCMonth() === month - 1 && year >= 1900;
  return real ? date.toISOString().slice(0, 10) : null;
}

/** "2026-12-05" to "05/12/2026", for a text field. */
export const dayToText = (day: string): string => day.split('-').reverse().join('/');

/** "2026-12-05" to "5 Dec 2026". */
export const showDay = (day: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
