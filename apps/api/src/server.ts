import { createAuthDb, createDb } from '@fina/db';
import process from 'node:process';
import { buildApp } from './app';
import { printCode } from './auth/send-code';
import { authConfig, ConfigError, loadConfig, type AuthConfig, type Config } from './config';
import { databaseCheck } from './readiness';
import { initSentry } from './sentry';

function configOrExit(): [Config, AuthConfig] {
  try {
    const config = loadConfig(process.env);
    return [config, authConfig(config)];
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }
}

const [config, authSettings] = configOrExit();
initSentry(config, 'api');

const main = createDb(config.DATABASE_URL, { max: 10 });
const authHandle = createAuthDb(config.DATABASE_URL, { max: 5 });
const app = await buildApp({
  version: config.APP_VERSION,
  commit: config.GIT_COMMIT,
  checkDatabase: databaseCheck(main.pool),
  auth: {
    ...authSettings,
    db: main.db,
    authDb: authHandle.db,
    dataRegion: config.DATA_REGION,
    // Until an email service exists, only local development can send codes.
    ...(config.APP_ENV === 'local' && { sendCode: printCode }),
  },
  logLevel: config.APP_ENV === 'test' ? 'silent' : 'info',
  ...(config.CORS_ORIGINS && { corsOrigins: config.CORS_ORIGINS }),
});

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await Promise.all([main.close(), authHandle.close()]);
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port: config.PORT, host: config.HOST });
