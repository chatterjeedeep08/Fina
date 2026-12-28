import { india } from './in';
import type { Jurisdiction } from './jurisdiction';

export * from './consent';
export type { Jurisdiction } from './jurisdiction';
export { india };

/** Every country Fina can be used in. */
export const jurisdictions: readonly Jurisdiction[] = [india];
