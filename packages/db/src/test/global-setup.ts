import pg from 'pg';
import { runMigrations } from '../migrate';
import { ownerUrl } from './env';

export default async function setup(): Promise<void> {
  await runMigrations(ownerUrl);
  // TRUNCATE is not subject to row-level security, so the owner can reset.
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query('TRUNCATE users CASCADE');
  } finally {
    await client.end();
  }
}
