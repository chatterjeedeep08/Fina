import { india } from '@fina/jurisdictions';
import { describe, expect, test } from 'vitest';
import { payeeOf } from './describe';
import { categoryGuesser } from './guess';
import { labelled } from './sample';

const guess = categoryGuesser(india);

test('sorts at least 85% of the sample as a person would, for every bank', () => {
  const wrong: string[] = [];
  const banks = new Map<string, { right: number; all: number }>();
  for (const { bank, amountMinor, category, description } of labelled) {
    const got = guess(description, amountMinor);
    const count = banks.get(bank) ?? { right: 0, all: 0 };
    banks.set(bank, { right: count.right + (got === category ? 1 : 0), all: count.all + 1 });
    if (got !== category) wrong.push(`${String(got)}, not ${String(category)}: ${description}`);
  }
  console.log(Object.fromEntries(banks), wrong);
  for (const [bank, { right, all }] of banks) {
    expect({ bank, enough: right / all >= 0.85 }).toEqual({ bank, enough: true });
  }
});

describe('guesses', () => {
  test.each([
    // What a UPI app adds as the note is not who was paid.
    ['UPI-ASHOK DAS-Q··1234@YBL-YESB0YBLUPI-··1111-PAID VIA CRED', -1n, null],
    ['UPI-ASHOK DAS-ASHOK@OKSBI-SBIN0000001-··1111-SWIGGY', -1n, null],
    // The longest name decides.
    ['UPI-AMAZON PAY GROCERIES-AMAZONPAYGROCERY@RAPL-X-··1111-UPI', -1n, 'groceries'],
    // Not part of a longer word.
    ['UPI-OLAM TRADERS-OLAMTR@OKSBI-X-··1111-UPI', -1n, null],
    // Money back.
    ['UPI-MYNTRA-MYNTRA@YESPAY-X-··1111-UPI', 1n, 'refund'],
    ['NEFT CR-HDFC0000001-ZERODHA BROKING-ASHA-··1111', 1n, 'investment_payout'],
    // A cafe owner paying a friend back.
    ['UPI-LAKE CAFE-LAKECAFE@OKSBI-X-··1111-UPI', 1n, null],
    ['Swiggy dinner', -1n, 'food_delivery'],
    ['', -1n, null],
  ] as const)('%s (%s) is %s', (description, amount, category) => {
    expect(guess(description, amount)).toBe(category);
  });
});

describe('payees', () => {
  test.each([
    ['UPI-SWIGGY LTD-SWIGGYUPI@AXB-UTIB0000100-··1111-PAY FOR INTENT', 'swiggy ltd'],
    ['UPIOUT/··1111/lake.cafe-1@okaxis/UPI/0000', 'lake.cafe'],
    // A shop's own number stays, or every shop with Paytm would be the same one.
    ['UPIOUT/··1111/paytm-81234567@ptys/UPI/0000', 'paytm-81234567'],
    ['TO TRANSFER-UPI/DR/··1111/SURESH K/SBIN/suresh.k99/UPI--', 'suresh k'],
    ['POS ··1234 LAKE STORES 2', 'lake stores'],
    ['NEFT CR-CITI0000001-NIMBUS SOFTWARE-ASHA VERMA-··1111', 'nimbus software'],
    // The bank's code in front of a reference is not who paid.
    ['NEFT-CITIN··1111-NIMBUS SOFTWARE-SALARY NOV', 'nimbus software'],
    ['NEFT/CITIN··1111/NIMBUS SOFTWARE/SALARY', 'nimbus software'],
    ['NEFT CITIN··1111 NIMBUS SOFTWARE', 'nimbus software'],
    ['RTGS-SBINR··1111-NIMBUS SOFTWARE', 'nimbus software'],
    ['NIMBUS SALARY NOVEMBER 2026', 'nimbus salary'],
    ['··1111 2026', null],
  ])('%s is %s', (description, payee) => {
    expect(payeeOf(description)).toBe(payee);
  });
});
