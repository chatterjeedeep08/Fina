import { add, multiplyByRate, subtract, sum, type Money } from '../money';
import {
  fraction,
  percentOf,
  requireNotNegative,
  requireSameCurrency,
  smaller,
  type Percent,
} from './shared';

/** Whole minor units as a string (paise for INR), so amounts stay exact in JSON. */
export type MinorAmount = string;

/** Income above the previous band and up to `upTo` is taxed at `rate`. */
export interface TaxSlab {
  /** Null in the last band, which has no end. */
  upTo: MinorAmount | null;
  rate: Percent;
}

/** The surcharge on the tax itself, once total income is above `above`. */
export interface SurchargeBand {
  above: MinorAmount;
  rate: Percent;
}

/** No tax up to incomeLimit, as long as the tax is within maxRebate. */
export interface Rebate {
  incomeLimit: MinorAmount;
  maxRebate: MinorAmount;
  /** Whether tax just above the limit is capped at the income above it. */
  marginalRelief: boolean;
}

/** Age on the last day of the tax year. */
export type TaxAge = 'under60' | 'from60to79' | 'from80';

export interface RegimeRules<Slabs = TaxSlab[]> {
  slabs: Slabs;
  standardDeduction: MinorAmount;
  rebate: Rebate;
  /** Lowest first. */
  surcharge: SurchargeBand[];
}

export interface IncomeTaxRules {
  /** For example '2026-27'. */
  taxYear: string;
  new: RegimeRules;
  old: RegimeRules<Record<TaxAge, TaxSlab[]>>;
  /** On tax plus surcharge. */
  cess: Percent;
  /** Once section 80C. */
  savingsLimit: MinorAmount;
  /** Once section 80D. */
  healthInsuranceLimits: {
    family: MinorAmount;
    familySenior: MinorAmount;
    parents: MinorAmount;
    parentsSenior: MinorAmount;
  };
}

export interface IncomeTaxInputs {
  /** A year's salary or pension, before any deduction. */
  salary: Money;
  /** Other income taxed at the slab rates, such as interest or rent. */
  otherIncome: Money;
  age: TaxAge;
  /** What was spent, before limits. Only the old regime allows these. */
  deductions: {
    /** PPF, EPF, life insurance and the rest of what was section 80C. */
    savings: Money;
    /** Health insurance for self, spouse and children. */
    healthFamily: Money;
    healthParents: Money;
    parentsAreSenior: boolean;
    /** Already within their own limits, such as HRA or home loan interest. */
    other: Money;
  };
}

export interface RegimeTax {
  standardDeduction: Money;
  /** Those allowed, after limits. */
  deductions: Money;
  /** Rounded to ten rupees, as the law requires. */
  taxableIncome: Money;
  /** Before the rebate. */
  slabTax: Money;
  rebate: Money;
  /** After marginal relief. */
  surcharge: Money;
  cess: Money;
  /** For the year, rounded to ten rupees. */
  tax: Money;
  /** Tax as a per cent of salary and other income. Null without income. */
  effectiveRate: Percent | null;
}

export interface IncomeTaxResult {
  inputs: IncomeTaxInputs;
  rules: IncomeTaxRules;
  new: RegimeTax;
  old: RegimeTax;
  lowerTax: 'new' | 'old' | 'same';
  /** How much less the lower one is. */
  difference: Money;
}

const inr = (amountMinor: MinorAmount | bigint): Money => ({
  amountMinor: BigInt(amountMinor),
  currency: 'INR',
});
const ZERO = inr(0n);

const notBelowZero = (m: Money): Money => (m.amountMinor > 0n ? m : ZERO);

/** To the nearest ten rupees, five going up. Paise are dropped first. */
function toTenRupees({ amountMinor }: Money): Money {
  return inr(((amountMinor / 100n + 5n) / 10n) * 1000n);
}

function onSlabs(income: Money, slabs: readonly TaxSlab[]): Money {
  let from = ZERO;
  let tax = ZERO;
  for (const { upTo, rate } of slabs) {
    const to = upTo === null ? income : smaller(income, inr(upTo));
    const taxed = notBelowZero(subtract(to, from));
    tax = add(tax, multiplyByRate(taxed, fraction('rate', rate).toString(), 'half-up'));
    from = to;
  }
  return tax;
}

function rebateOn(income: Money, slabTax: Money, rebate: Rebate): Money {
  const above = subtract(income, inr(rebate.incomeLimit));
  if (above.amountMinor <= 0n) return smaller(slabTax, inr(rebate.maxRebate));
  return rebate.marginalRelief ? notBelowZero(subtract(slabTax, above)) : ZERO;
}

type TaxParts = Pick<RegimeTax, 'slabTax' | 'rebate' | 'surcharge'>;

const beforeCess = ({ slabTax, rebate, surcharge }: TaxParts): Money =>
  add(subtract(slabTax, rebate), surcharge);

function taxParts(income: Money, slabs: readonly TaxSlab[], rules: RegimeRules<unknown>): TaxParts {
  const slabTax = onSlabs(income, slabs);
  const rebate = rebateOn(income, slabTax, rules.rebate);
  const band = rules.surcharge.findLast((b) => BigInt(b.above) < income.amountMinor);
  if (!band) return { slabTax, rebate, surcharge: ZERO };

  const tax = subtract(slabTax, rebate);
  const full = multiplyByRate(tax, fraction('rate', band.rate).toString(), 'half-up');
  // Marginal relief: crossing a threshold never costs more than the income above it.
  const threshold = inr(band.above);
  const most = add(beforeCess(taxParts(threshold, slabs, rules)), subtract(income, threshold));
  return { slabTax, rebate, surcharge: smaller(full, notBelowZero(subtract(most, tax))) };
}

function taxUnder(
  { salary, otherIncome }: IncomeTaxInputs,
  allowed: Money,
  slabs: readonly TaxSlab[],
  rules: RegimeRules<unknown>,
  cessRate: Percent,
): RegimeTax {
  const gross = add(salary, otherIncome);
  const standardDeduction = smaller(salary, inr(rules.standardDeduction));
  const afterStandard = subtract(gross, standardDeduction);
  const deductions = smaller(allowed, afterStandard);
  const taxableIncome = toTenRupees(subtract(afterStandard, deductions));
  const parts = taxParts(taxableIncome, slabs, rules);
  const subtotal = beforeCess(parts);
  const cess = multiplyByRate(subtotal, fraction('cess', cessRate).toString(), 'half-up');
  const tax = toTenRupees(add(subtotal, cess));
  return {
    standardDeduction,
    deductions,
    taxableIncome,
    ...parts,
    cess,
    tax,
    effectiveRate: percentOf(tax, gross),
  };
}

/**
 * A year's income tax for a person resident in India, under both regimes. An
 * estimate: it leaves out income taxed at special rates, such as capital gains
 * and lottery winnings, and tax already deducted.
 */
export function incomeTaxEstimate(inputs: IncomeTaxInputs, rules: IncomeTaxRules): IncomeTaxResult {
  const { salary, otherIncome, age, deductions: spent } = inputs;
  const amounts = {
    salary,
    otherIncome,
    savings: spent.savings,
    healthFamily: spent.healthFamily,
    healthParents: spent.healthParents,
    other: spent.other,
  };
  for (const [name, m] of Object.entries(amounts)) {
    requireSameCurrency(ZERO, m);
    requireNotNegative(name, m);
  }

  const limits = rules.healthInsuranceLimits;
  const oldDeductions = sum(
    [
      smaller(spent.savings, inr(rules.savingsLimit)),
      smaller(spent.healthFamily, inr(age === 'under60' ? limits.family : limits.familySenior)),
      smaller(
        spent.healthParents,
        inr(spent.parentsAreSenior ? limits.parentsSenior : limits.parents),
      ),
      spent.other,
    ],
    'INR',
  );

  const underNew = taxUnder(inputs, ZERO, rules.new.slabs, rules.new, rules.cess);
  const underOld = taxUnder(inputs, oldDeductions, rules.old.slabs[age], rules.old, rules.cess);
  const gap = subtract(underOld.tax, underNew.tax);
  return {
    inputs,
    rules,
    new: underNew,
    old: underOld,
    lowerTax: gap.amountMinor > 0n ? 'new' : gap.amountMinor < 0n ? 'old' : 'same',
    difference: gap.amountMinor < 0n ? subtract(ZERO, gap) : gap,
  };
}
