import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { createDb } from './client';

export const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

/** Any constant works, as long as nothing else in this database uses it. */
const MIGRATION_LOCK = 7_346_201;

/**
 * Applies pending migrations. Must connect as fina_owner. The advisory lock
 * makes concurrent runs wait for each other; it ends with the connection.
 */
export async function runMigrations(
  ownerUrl: string,
  folder: string = migrationsFolder,
): Promise<void> {
  const { db, close } = createDb(ownerUrl, { max: 1 });
  try {
    await db.execute(sql`select pg_advisory_lock(${MIGRATION_LOCK})`);
    await migrate(db, { migrationsFolder: folder });
  } finally {
    await close();
  }
}
