import { CURRENCY_CODES, type Money } from '@fina/domain';
import { z } from 'zod';

/** A lakh crore rupees. Far above any real answer, far below what a bigint column holds. */
export const MAX_AMOUNT_MINOR = 100_000_000_000_000n;

const currency = z.enum(CURRENCY_CODES);

/**
 * Money on the wire: `{ "amountMinor": "12345678", "currency": "INR" }`.
 * amountMinor is a string because JSON numbers lose precision past 2^53.
 * `MoneyJson.parse(untrusted)` gives a domain Money, `MoneyJson.encode(money)` the JSON shape.
 */
export const MoneyJson = z.codec(
  z.object({ amountMinor: z.string().regex(/^-?(0|[1-9]\d*)$/), currency }),
  // The API's OpenAPI document describes responses from this side. JSON has no
  // bigint, so say what encode() produces.
  z.object({ amountMinor: z.bigint().meta({ type: 'string' }), currency }),
  {
    decode: ({ amountMinor, currency }): Money => ({ amountMinor: BigInt(amountMinor), currency }),
    encode: ({ amountMinor, currency }) => ({ amountMinor: amountMinor.toString(), currency }),
  },
);
