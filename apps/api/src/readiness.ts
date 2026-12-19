import type pg from 'pg';

/**
 * Ready means the database answers, and answers as fina_app. Connecting as
 * any other role (the owner, a superuser) would bypass row-level security,
 * so that counts as not ready.
 */
export function databaseCheck(pool: pg.Pool, expectedRole = 'fina_app') {
  return async (): Promise<void> => {
    const { rows } = await pool.query<{ role: string }>('select current_user as role');
    const role = rows[0]?.role;
    if (role !== expectedRole) {
      throw new Error(`connected as ${String(role)}, expected ${expectedRole}`);
    }
  };
}
