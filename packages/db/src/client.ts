import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

export interface DbHandle {
  db: Database;
  pool: pg.Pool;
  close: () => Promise<void>;
}

export function createDb(connectionString: string, options: pg.PoolConfig = {}): DbHandle {
  const pool = new pg.Pool({ connectionString, ...options });
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}

/**
 * The pool Better Auth uses, and nothing else. Sign-in has to find a user by
 * email and a session by token before any user id is known, so these
 * connections start with app.auth_service = 'on', which the auth_service
 * policies accept. Request handlers use createDb() with withUser().
 */
export function createAuthDb(connectionString: string, options: pg.PoolConfig = {}): DbHandle {
  return createDb(connectionString, { ...options, options: '-c app.auth_service=on' });
}
