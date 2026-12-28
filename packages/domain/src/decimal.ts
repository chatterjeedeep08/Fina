import Decimal from 'decimal.js';

/** Not exported from the package: outside it, amounts are Money and rates are strings. */
export const HighPrecision = Decimal.clone({ precision: 64 });
