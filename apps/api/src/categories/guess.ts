import { isCategory, type CategoryId } from '@fina/domain';
import type { Jurisdiction, Names } from '@fina/jurisdictions';
import { describe, type Described } from './describe';

type Side = 'in' | 'out';

interface Pattern {
  side: Side;
  test: RegExp;
  category: CategoryId;
  /** Also looked for in UPI payments, where people type what they like as the note. */
  upi?: true;
}

/** What banks themselves write. The first that fits decides. */
const patterns: Pattern[] = [
  {
    side: 'in',
    test: /cash ?back|refund|\brev(ersal|ersed)?\b|^upiret|\bpur(chase)? adj\b/,
    category: 'refund',
    upi: true,
  },
  { side: 'in', test: /\bsal(ary)?\b/, category: 'salary' },
  {
    side: 'in',
    test: /redemption|\bmutual ?fund|\bmf\b|\bbslmf\b|\b(cap|equity|growth|index|liquid) fund\b/,
    category: 'investment_payout',
  },
  {
    side: 'in',
    test: /dividend|\bint(erest)?\b.*\b(paid|pd|cr|credit)\b|\bcredit interest|\bsbint\b|\bint\.? ?pd\b/,
    category: 'interest',
  },
  { side: 'in', test: /payment received|payment.*thank you/, category: 'card_payment' },
  { side: 'in', test: /\bcash dep(osit)?\b/, category: 'other_income' },
  {
    side: 'out',
    test: /\b(chrg|chgs?|charges?|markup|dcc|penalty|annual fee|amc|late fee|min bal)\b/,
    category: 'bank_fees',
  },
  {
    side: 'out',
    test: /^(nwd|eaw|atw|atl|atm|awb)\b|\batm\b.*\b(wdl|withdrawal|cash)\b|\bcash (wdl|withdrawal)\b/,
    category: 'cash',
  },
  {
    side: 'out',
    test: /^(fd|rd)\b|\b(fixed|recurring) deposit\b|\brd (inst|installment|instalment)\b/,
    category: 'deposits',
  },
  {
    side: 'out',
    test: /\b(self|own) (transfer|account|a\/c)\b|\btransfer to pot\b/,
    category: 'own_transfer',
    upi: true,
  },
  { side: 'out', test: /\b(house|room|flat|office|monthly)? ?rent\b/, category: 'rent', upi: true },
];

/** Matches the longest of the names that starts at each word. */
function finder(names: Names) {
  const byName = new Map<string, CategoryId>();
  const all = Object.entries(names).flatMap(([category, list]) =>
    list.flatMap((entry) => {
      const name = entry.replace(/\*$/, '');
      if (!isCategory(category)) return [];
      byName.set(name, category);
      return [{ name, open: entry.endsWith('*') }];
    }),
  );
  all.sort((a, b) => b.name.length - a.name.length);
  const any = all.map(({ name, open }) => (open ? name : `${name}(?![a-z0-9])`)).join('|');
  const search = new RegExp(`(?<![a-z0-9])(?=(${any}))`, 'g');
  return (text: string): CategoryId | null => {
    let longest = '';
    for (const [, name = ''] of text.matchAll(search)) {
      if (name.length > longest.length) longest = name;
    }
    return byName.get(longest) ?? null;
  };
}

/** Money coming back from a company, by what is normally paid to it. */
function backFrom(category: CategoryId): CategoryId | null {
  switch (category) {
    case 'mutual_funds':
    case 'stocks':
    case 'gold':
    case 'deposits':
      return 'investment_payout';
    case 'own_transfer':
      return category;
    // A loan paid out, an insurance claim: neither is a refund.
    case 'loan_repayment':
    case 'home_loan':
    case 'vehicle_loan':
    case 'insurance':
    case 'ppf':
    case 'nps':
    case 'rent':
      return null;
    default:
      return 'refund';
  }
}

/** Only the words. */
const separated = (text: string) => text.replace(/[^a-z]+/g, ' ').trim();

export type Guess = (description: string, amountMinor: bigint) => CategoryId | null;

/** Sorts by the description alone. Null when unsure: a wrong category is worse than none. */
export function categoryGuesser({ merchants, trades }: Jurisdiction): Guess {
  const findMerchant = finder(merchants);
  const findTrade = finder(trades);
  const byPattern = ({ upi, all }: Described, side: Side) =>
    patterns.find((p) => p.side === side && (!upi || p.upi) && p.test.test(all))?.category;

  return (description, amountMinor) => {
    const side = amountMinor > 0n ? 'in' : 'out';
    const said = describe(description);
    const pattern = byPattern(said, side);
    if (pattern) return pattern;
    const merchant =
      findMerchant(`${said.name} | ${separated(said.handle)}`) ??
      // A bank transfer can name the bank first and the company further on.
      (said.upi ? null : findMerchant(separated(said.all)));
    if (merchant) return side === 'out' ? merchant : backFrom(merchant);
    // Someone paying in is not buying what their name says they sell.
    return side === 'out' ? findTrade(said.name) : null;
  };
}
