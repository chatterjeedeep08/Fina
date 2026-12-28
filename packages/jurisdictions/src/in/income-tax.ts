import type { IncomeTaxRules } from '@fina/domain';
import type { RuleKey, RulesOnDate } from '../rules';

export interface IncomeTaxRulesOnDate {
  rules: IncomeTaxRules;
  /** True when any of them has ended and nothing newer is recorded. Say so with the estimate. */
  outdated: boolean;
}

/**
 * Collects what incomeTaxEstimate() needs, for the tax year (April to March)
 * that `date` is in. `on` is rulesOn() for the same date. Throws when a rule is
 * missing.
 */
export function incomeTaxRules(on: RulesOnDate, date: string): IncomeTaxRulesOnDate {
  let outdated = false;
  function rule<K extends RuleKey>(key: K) {
    const found = on[key];
    if (!found) throw new Error(`No rule for ${key}`);
    outdated ||= found.outdated;
    return found;
  }
  const startYear = Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0);
  const rules: IncomeTaxRules = {
    taxYear: `${String(startYear)}-${String(startYear + 1).slice(2)}`,
    new: {
      slabs: rule('tax.new.slabs').value,
      standardDeduction: rule('tax.new.standard_deduction').value,
      rebate: rule('tax.new.rebate').value,
      surcharge: rule('tax.new.surcharge').value,
    },
    old: {
      slabs: rule('tax.old.slabs').value,
      standardDeduction: rule('tax.old.standard_deduction').value,
      rebate: rule('tax.old.rebate').value,
      surcharge: rule('tax.old.surcharge').value,
    },
    cess: rule('tax.cess').value,
    savingsLimit: rule('deduction.savings_limit').value,
    healthInsuranceLimits: rule('deduction.health_insurance').value,
  };
  return { rules, outdated };
}
