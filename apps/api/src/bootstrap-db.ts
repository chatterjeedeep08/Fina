// One-off, run once per database after Terraform creates it: creates the
// fina_owner and fina_app roles with the RDS master user, then applies
// packages/db/sql/roles.sql. Safe to run again; it also resets the two
// passwords to the ones in Secrets Manager.
//
// Env: PGHOST, PGUSER, PGPASSWORD, PGDATABASE, PGSSLMODE (read by pg),
// FINA_OWNER_PASSWORD, FINA_APP_PASSWORD, ROLES_SQL (path, optional).
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import pg from 'pg';

const ownerPassword = process.env.FINA_OWNER_PASSWORD;
const appPassword = process.env.FINA_APP_PASSWORD;
if (!ownerPassword || !appPassword) {
  console.error('FINA_OWNER_PASSWORD and FINA_APP_PASSWORD must be set.');
  process.exit(1);
}
const rolesSql = await readFile(process.env.ROLES_SQL ?? '/app/sql/roles.sql', 'utf8');

const client = new pg.Client();
await client.connect();

async function exec(statement: string, ...params: string[]): Promise<void> {
  // format() quotes identifiers (%I) and literals (%L) server-side, so the
  // passwords never need escaping here.
  const { rows } = await client.query<{ sql: string }>(
    `select format(${statement}) as sql`,
    params,
  );
  const sql = rows[0]?.sql;
  if (sql) await client.query(sql);
}

try {
  for (const [role, password] of [
    ['fina_owner', ownerPassword],
    ['fina_app', appPassword],
  ] as const) {
    const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [role]);
    await exec(
      `'${rowCount ? 'ALTER' : 'CREATE'} ROLE %I LOGIN PASSWORD %L', $1::text, $2::text`,
      role,
      password,
    );
    console.log(`${rowCount ? 'updated' : 'created'} role ${role}`);
  }

  // The RDS master user is not a true superuser: it must be a member of
  // fina_owner to hand it the database and schema.
  await client.query('GRANT fina_owner TO current_user');
  await exec(`'ALTER DATABASE %I OWNER TO fina_owner', current_database()`);
  await client.query('CREATE EXTENSION IF NOT EXISTS citext');
  await client.query('CREATE EXTENSION IF NOT EXISTS vector');
  await client.query(rolesSql);
  console.log('database bootstrap complete');
} finally {
  await client.end();
}
