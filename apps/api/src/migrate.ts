import { runMigrations } from '@fina/db';
import process from 'node:process';
import { setupJobs } from './jobs';

/**
 * One-off task run before each deploy, as fina_owner: schema migrations,
 * then the pg-boss schema and schedules.
 */
const ownerUrl = process.env.DATABASE_URL_OWNER;
if (!ownerUrl) {
  console.error('DATABASE_URL_OWNER is not set. Migrations must run as fina_owner.');
  process.exit(1);
}
await runMigrations(ownerUrl, process.env.MIGRATIONS_DIR);
await setupJobs(ownerUrl);
console.log('migrations and job setup complete');
