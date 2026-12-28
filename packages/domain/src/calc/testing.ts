import type { Money } from '../money';

/** '10623.52' rupees, for tests. */
export function rupees(amount: string | number): Money {
  const [whole = '', paise = ''] = String(amount).split('.');
  return { amountMinor: BigInt(whole + paise.padEnd(2, '0')), currency: 'INR' };
}
