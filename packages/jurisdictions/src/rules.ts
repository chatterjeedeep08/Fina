/** Whole minor units as a string (paise for INR), so amounts stay exact in JSON. */
export type MinorAmount = string;
/** Per cent, as a decimal string: '7.1' is 7.1%. */
export type Percent = string;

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

/** What each rule holds. A calculation asks for a rule by its key. */
export interface RuleValues {
  'tax.new.slabs': TaxSlab[];
  'tax.new.standard_deduction': MinorAmount;
  'tax.new.rebate': Rebate;
  'tax.new.surcharge': SurchargeBand[];
  'tax.old.slabs': Record<'under60' | 'from60to79' | 'from80', TaxSlab[]>;
  'tax.old.standard_deduction': MinorAmount;
  'tax.old.rebate': Rebate;
  'tax.old.surcharge': SurchargeBand[];
  /** On tax plus surcharge, in both regimes. */
  'tax.cess': Percent;
  /** Old regime only. Once section 80C. */
  'deduction.savings_limit': MinorAmount;
  /** Old regime only. Once section 80D. */
  'deduction.health_insurance': {
    /** Self, spouse and dependent children. */
    family: MinorAmount;
    familySenior: MinorAmount;
    /** On top of the family limit. */
    parents: MinorAmount;
    parentsSenior: MinorAmount;
    /** Inside the limits above, not on top. */
    preventiveCheckup: MinorAmount;
  };
  'ppf.interest_rate': Percent;
  /** Of wages up to epf.wage_ceiling. */
  'epf.contribution': {
    employee: Percent;
    employer: Percent;
    /** For the kinds of establishment the government notifies. */
    reduced: Percent;
  };
  /** The part of the employer's contribution that goes to the pension scheme. */
  'epf.pension_share': Percent;
  /** A month. */
  'epf.wage_ceiling': MinorAmount;
  /** The rate is declared after each year ends, so this is always a past year's. */
  'epf.last_declared_interest_rate': { rate: Percent; financialYear: string };
  /** An assumption for projections, not a forecast. */
  'projection.inflation': Percent;
}

export type RuleKey = keyof RuleValues;

export interface Rule<K extends RuleKey = RuleKey> {
  key: K;
  value: RuleValues[K];
  /** First and last day it applies, YYYY-MM-DD. Null means no end is known. */
  validFrom: string;
  validTo: string | null;
  sourceUrl: string;
  /** What the source is, to show next to the link. */
  sourceTitle: string;
}

/** A rule whose value has the type its key says. */
export type RuleParam = { [K in RuleKey]: Rule<K> }[RuleKey];

export type RuleOnDate<K extends RuleKey> = Rule<K> & {
  /**
   * True when validTo has passed and nothing newer is recorded. The value is
   * then the last known one, and has to be presented as that.
   */
  outdated: boolean;
};

export type RulesOnDate = { [K in RuleKey]?: RuleOnDate<K> };

/** For each key, the newest rule that has started by `date` (YYYY-MM-DD). */
export function rulesOn(params: readonly RuleParam[], date: string): RulesOnDate {
  const started = params
    .filter((p) => p.validFrom <= date)
    .sort((a, b) => (a.validFrom < b.validFrom ? -1 : 1));
  return Object.fromEntries(
    started.map((p) => [p.key, { ...p, outdated: p.validTo !== null && p.validTo < date }]),
  );
}
