import { createDb } from '@fina/db';
import process from 'node:process';
import { buildApp } from './app';
import { ConfigError, loadConfig, type Config } from './config';
import { databaseCheck } from './readiness';
import { initSentry } from './sentry';

function configOrExit(): Config {
  try {
    return loadConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }
}

const config = configOrExit();
initSentry(config, 'api');

const { pool, close } = createDb(config.DATABASE_URL, { max: 10 });
const app = await buildApp({
  version: config.APP_VERSION,
  commit: config.GIT_COMMIT,
  checkDatabase: databaseCheck(pool),
  logLevel: config.APP_ENV === 'test' ? 'silent' : 'info',
  ...(config.CORS_ORIGINS && { corsOrigins: config.CORS_ORIGINS }),
});

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await close();
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port: config.PORT, host: config.HOST });
