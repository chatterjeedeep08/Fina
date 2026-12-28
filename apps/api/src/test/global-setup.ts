import { runMigrations } from '@fina/db';
import { seedRules } from '../rules/seed';
import { ownerUrl } from './env';

export default async function setup(): Promise<void> {
  await runMigrations(ownerUrl);
  await seedRules(ownerUrl);
}
