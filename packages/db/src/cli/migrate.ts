import process from 'node:process';
import { runMigrations } from '../migrate';

const url = process.env.DATABASE_URL_OWNER;
if (!url) {
  console.error('DATABASE_URL_OWNER is not set. Migrations must run as fina_owner.');
  process.exit(1);
}
await runMigrations(url);
console.log('Migrations applied.');
