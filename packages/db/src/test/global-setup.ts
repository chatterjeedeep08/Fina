import { runMigrations } from '../migrate';
import { ownerUrl } from './env';

// No truncation: this is the same database local development uses, and the
// api tests run against it at the same time. Tests delete the rows they add.
export default async function setup(): Promise<void> {
  await runMigrations(ownerUrl);
}
