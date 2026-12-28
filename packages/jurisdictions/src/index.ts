import { india } from './in';
import type { Jurisdiction } from './jurisdiction';

export * from './consent';
export { incomeTaxRules, type IncomeTaxRulesOnDate } from './in/income-tax';
export type { CalcTool, Jurisdiction } from './jurisdiction';
export type { Names } from './merchants';
export * from './rules';
export { india };

/** Every country Fina can be used in. */
export const jurisdictions: readonly Jurisdiction[] = [india];
