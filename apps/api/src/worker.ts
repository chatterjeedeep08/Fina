import process from 'node:process';
import pino from 'pino';
import { ConfigError, loadConfig } from './config';
import { HEARTBEAT, createWorkerBoss } from './jobs';
import { loggerOptions } from './logger';
import { initSentry } from './sentry';

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
initSentry(config, 'worker');

const log = pino(loggerOptions('info')).child({ process: 'worker', commit: config.GIT_COMMIT });
const boss = createWorkerBoss(config.DATABASE_URL);
boss.on('error', (err) => {
  log.error({ err }, 'pg-boss error');
});

await boss.start();
await boss.work(HEARTBEAT, async () => {
  log.info('heartbeat');
  await Promise.resolve();
});
log.info('worker started');

const shutdown = async (signal: string) => {
  log.info({ signal }, 'shutting down');
  await boss.stop({ graceful: true, timeout: 20_000 });
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
