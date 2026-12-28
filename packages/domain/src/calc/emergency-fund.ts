import { subtract, type Money } from '../money';
import { requireNotNegative, requireSameCurrency, requireWholeNumber, toDecimal } from './shared';

export type IncomeStability = 'salaried' | 'variable' | 'business';

export interface EmergencyFundInputs {
  /** What the household cannot do without in a month: rent, food, bills, EMIs. */
  essentialMonthly: Money;
  stability: IncomeStability;
  dependants: number;
  /** Set aside for emergencies today. */
  saved: Money;
}

export interface EmergencyFundResult {
  inputs: EmergencyFundInputs;
  /** targetMonths is baseMonths, for how steady income is, plus dependantMonths. */
  baseMonths: number;
  dependantMonths: number;
  targetMonths: number;
  target: Money;
  /** How long `saved` lasts, rounded down to one decimal. Null without essential spending. */
  monthsCovered: string | null;
  /** Still to save. Zero once the target is met. */
  shortfall: Money;
}

const BASE_MONTHS: Readonly<Record<IncomeStability, number>> = {
  salaried: 3,
  variable: 6,
  business: 6,
};

/**
 * Three months of essentials on a salary, six when income varies. One month
 * more with one or two dependants, two more with three or more. That is Fina's
 * own rule of thumb within the usual three to six months and up, not a standard.
 */
export function emergencyFundTarget(inputs: EmergencyFundInputs): EmergencyFundResult {
  const { essentialMonthly, stability, dependants, saved } = inputs;
  requireSameCurrency(essentialMonthly, saved);
  requireNotNegative('essentialMonthly', essentialMonthly);
  requireNotNegative('saved', saved);
  requireWholeNumber('dependants', dependants, 0, 100);

  const baseMonths = BASE_MONTHS[stability];
  const dependantMonths = dependants === 0 ? 0 : dependants <= 2 ? 1 : 2;
  const targetMonths = baseMonths + dependantMonths;
  const target: Money = {
    ...essentialMonthly,
    amountMinor: essentialMonthly.amountMinor * BigInt(targetMonths),
  };
  const missing = subtract(target, saved);
  return {
    inputs,
    baseMonths,
    dependantMonths,
    targetMonths,
    target,
    monthsCovered:
      essentialMonthly.amountMinor === 0n
        ? null
        : toDecimal(saved).div(toDecimal(essentialMonthly)).toDecimalPlaces(1, 1).toFixed(1),
    shortfall: missing.amountMinor > 0n ? missing : { ...missing, amountMinor: 0n },
  };
}
