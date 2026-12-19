import { CURRENCY_CODES, type Money } from '@fina/domain';
import { z } from 'zod';

const currency = z.enum(CURRENCY_CODES);

/**
 * Money on the wire: `{ "amountMinor": "12345678", "currency": "INR" }`.
 * amountMinor is a string because JSON numbers lose precision past 2^53.
 * `MoneyJson.parse(untrusted)` gives a domain Money, `MoneyJson.encode(money)` the JSON shape.
 */
export const MoneyJson = z.codec(
  z.object({ amountMinor: z.string().regex(/^-?(0|[1-9]\d*)$/), currency }),
  z.object({ amountMinor: z.bigint(), currency }),
  {
    decode: ({ amountMinor, currency }): Money => ({ amountMinor: BigInt(amountMinor), currency }),
    encode: ({ amountMinor, currency }) => ({ amountMinor: amountMinor.toString(), currency }),
  },
);
