import { PgBoss } from 'pg-boss';

export const JOBS_SCHEMA = 'pgboss';

export const HEARTBEAT = 'heartbeat';
export const HEARTBEAT_CRON = '*/5 * * * *';

/**
 * Installs or upgrades the pg-boss schema and registers queues and schedules.
 * Runs with the migrations, as fina_owner, because it creates tables.
 */
export async function setupJobs(ownerUrl: string): Promise<void> {
  const boss = new PgBoss({
    connectionString: ownerUrl,
    schema: JOBS_SCHEMA,
    supervise: false,
    schedule: false,
  });
  await boss.start();
  try {
    if (!(await boss.getQueue(HEARTBEAT))) {
      await boss.createQueue(HEARTBEAT);
    }
    await boss.schedule(HEARTBEAT, HEARTBEAT_CRON);
  } finally {
    await boss.stop({ graceful: false });
  }
}

/** A pg-boss client for the worker, connected as fina_app. It never runs DDL. */
export function createWorkerBoss(appUrl: string): PgBoss {
  return new PgBoss({
    connectionString: appUrl,
    schema: JOBS_SCHEMA,
    migrate: false,
    createSchema: false,
  });
}
