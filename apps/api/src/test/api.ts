import { createAuthDb, createDb, eq, schema, type Database, type DbHandle } from '@fina/db';
import { consentPurposes, india } from '@fina/jurisdictions';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { buildApp } from '../app';
import { appUrl } from './env';

const COMMIT_MS = 30;

export interface TestUser {
  id: string;
  cookie: string;
}

export interface TestApi {
  app: FastifyInstance;
  db: Database;
  /** Signs a new user up by email code. They are deleted by close(). */
  signUp: () => Promise<TestUser>;
  /** Agrees to everything on the consent screen. */
  agree: (user: TestUser) => Promise<void>;
  close: () => Promise<void>;
}

/** The API against the test database, with sign-in codes kept in memory. */
export async function startTestApi(): Promise<TestApi> {
  const main = createDb(appUrl, { max: 2 });
  slowCommits(main);
  const auth = createAuthDb(appUrl, { max: 2 });
  const emails: string[] = [];
  let code = '';
  const app = await buildApp({
    version: '1',
    commit: 'c',
    checkDatabase: () => Promise.resolve(),
    logLevel: 'silent',
    auth: {
      db: main.db,
      authDb: auth.db,
      secret: 'test-secret-test-secret-test-secret',
      publicUrl: 'http://localhost:3000',
      trustedOrigins: [],
      webUrl: 'http://localhost:8081',
      dataRegion: 'in',
      sendCode: (message) => {
        code = message.code;
        return Promise.resolve();
      },
    },
  });

  return {
    app,
    db: main.db,
    signUp: async () => {
      const email = `${randomUUID()}@example.test`;
      emails.push(email);
      const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
      await post('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
      const res = await post('/auth/sign-in/email-otp', { email, otp: code });
      const cookie = [res.headers['set-cookie']].flat()[0]?.split(';')[0] ?? '';
      return { id: res.json<{ user: { id: string } }>().user.id, cookie };
    },
    agree: async ({ cookie }) => {
      await app.inject({
        method: 'POST',
        url: '/consents',
        headers: { cookie },
        payload: {
          source: 'signup',
          decisions: consentPurposes.map((purpose) => ({
            purpose,
            version: india.legal[purpose].version,
            granted: true,
          })),
        },
      });
    },
    close: async () => {
      for (const email of emails) {
        await auth.db.delete(schema.users).where(eq(schema.users.email, email));
      }
      await app.close();
      await main.close();
      await auth.close();
    },
  };
}

/**
 * Makes commits that follow a change take a moment. A route that answers
 * before its changes are committed then fails the first test that reads them
 * back, instead of once in a while. Reads stay fast, or they would wait it out.
 */
function slowCommits({ pool }: DbHandle): void {
  pool.on('connect', (client) => {
    const query = client.query.bind(client) as (...args: unknown[]) => unknown;
    let changed = false;
    const slowed = async (...args: unknown[]) => {
      const [first] = args as [string | { text: string }];
      const text = typeof first === 'string' ? first : first.text;
      if (/^(insert|update|delete)/i.test(text)) changed = true;
      if (text === 'commit' && changed) {
        changed = false;
        await setTimeout(COMMIT_MS);
      }
      return query(...args);
    };
    client.query = slowed as typeof client.query;
  });
}
