import { runMigrations } from '@fina/db';
import process from 'node:process';
import { repairPayees } from './categories/repair-payees';
import { setupJobs } from './jobs';
import { seedRules } from './rules/seed';

/**
 * One-off task run before each deploy, as fina_owner: schema migrations,
 * the tax and savings rules, payees saved wrongly by an earlier version, then
 * the pg-boss schema and schedules.
 */
const ownerUrl = process.env.DATABASE_URL_OWNER;
if (!ownerUrl) {
  console.error('DATABASE_URL_OWNER is not set. Migrations must run as fina_owner.');
  process.exit(1);
}
await runMigrations(ownerUrl, process.env.MIGRATIONS_DIR);
await seedRules(ownerUrl);
await repairPayees(ownerUrl);
await setupJobs(ownerUrl);
console.log('migrations, rules and job setup complete');
