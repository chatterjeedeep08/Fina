import { createAuthDb, createDb, eq, schema, withUser, type DbHandle } from '@fina/db';
import { consentPurposes, india, isRequired, type ConsentPurpose } from '@fina/jurisdictions';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { buildApp } from '../app';
import { appUrl } from '../test/env';

const { consents, users } = schema;

let main: DbHandle;
let auth: DbHandle;
let app: FastifyInstance;
let code = '';
const emails: string[] = [];

beforeAll(async () => {
  main = createDb(appUrl, { max: 2 });
  auth = createAuthDb(appUrl, { max: 2 });
  app = await buildApp({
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
      dataRegion: 'in',
      sendCode: (message) => {
        code = message.code;
        return Promise.resolve();
      },
    },
  });
});

afterAll(async () => {
  for (const email of emails) await auth.db.delete(users).where(eq(users.email, email));
  await app.close();
  await main.close();
  await auth.close();
});

interface User {
  id: string;
  cookie: string;
}

async function signUp(): Promise<User> {
  const email = `${randomUUID()}@example.test`;
  emails.push(email);
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  await post('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  const res = await post('/auth/sign-in/email-otp', { email, otp: code });
  const cookie = [res.headers['set-cookie']].flat()[0]?.split(';')[0] ?? '';
  return { id: res.json<{ user: { id: string } }>().user.id, cookie };
}

interface Consents {
  complete: boolean;
  items: { purpose: ConsentPurpose; granted: boolean; decidedAt: string | null }[];
}

let user: User;
beforeEach(async () => {
  user = await signUp();
});

const read = async (who = user) =>
  (await app.inject({ url: '/consents', headers: { cookie: who.cookie } })).json<Consents>();

const decide = (
  answers: Partial<Record<ConsentPurpose, boolean>>,
  { source = 'signup', version }: { source?: string; version?: string } = {},
) =>
  app.inject({
    method: 'POST',
    url: '/consents',
    headers: { cookie: user.cookie },
    payload: {
      source,
      decisions: Object.entries(answers).map(([purpose, granted]) => ({
        purpose,
        version: version ?? india.legal[purpose as ConsentPurpose].version,
        granted,
      })),
    },
  });

const required = Object.fromEntries(consentPurposes.filter(isRequired).map((p) => [p, true]));
const signupAnswers: Partial<Record<ConsentPurpose, boolean>> = {
  ...required,
  analytics: false,
  marketing: false,
};

const rows = () =>
  withUser(main.db, user.id, (tx) => tx.select().from(consents).orderBy(consents.id));

describe('at sign-up', () => {
  test('nothing is agreed to until the person says so', async () => {
    const { complete, items } = await read();
    expect(complete).toBe(false);
    expect(items.map((i) => i.purpose)).toEqual([...consentPurposes]);
    expect(items.every((i) => !i.granted && i.decidedAt === null)).toBe(true);
  });

  test('every answer is recorded with its version, including a no', async () => {
    const res = await decide(signupAnswers);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(await read());
    expect((await read()).complete).toBe(true);

    const stored = await rows();
    expect(stored).toHaveLength(consentPurposes.length);
    for (const row of stored) {
      expect(row).toMatchObject({
        version: india.legal[row.purpose].version,
        granted: isRequired(row.purpose),
        source: 'signup',
      });
    }
  });

  test.each(consentPurposes.filter(isRequired))(
    'without %s nothing is recorded, whether it is refused or left out',
    async (purpose) => {
      const { [purpose]: _, ...others } = signupAnswers;
      for (const answers of [{ ...others, [purpose]: false }, others]) {
        const res = await decide(answers);
        expect(res.statusCode).toBe(400);
        expect(res.json()).toMatchObject({ code: 'CONSENT_REQUIRED' });
      }
      expect(await rows()).toEqual([]);
    },
  );

  test('agreeing to a text that has since changed is refused', async () => {
    const res = await decide(signupAnswers, { version: 'draft-0+000000000000' });
    expect(res.statusCode).toBe(409);
    expect(await rows()).toEqual([]);
  });

  test('sending the same answers twice records them once', async () => {
    await decide(signupAnswers);
    expect((await decide(signupAnswers)).statusCode).toBe(200);
    expect(await rows()).toHaveLength(consentPurposes.length);
  });

  test('malformed decisions are refused', async () => {
    const post = (payload: object) =>
      app.inject({ method: 'POST', url: '/consents', headers: { cookie: user.cookie }, payload });
    const terms = { purpose: 'terms', version: india.legal.terms.version, granted: true };
    for (const decisions of [[], [terms, terms], [{ ...terms, purpose: 'other' }]]) {
      expect((await post({ source: 'signup', decisions })).statusCode).toBe(400);
    }
  });
});

describe('later', () => {
  const granted = async (purpose: ConsentPurpose) =>
    (await read()).items.find((i) => i.purpose === purpose)?.granted;

  test('an optional consent can be given, withdrawn and given again', async () => {
    await decide(signupAnswers);
    for (const answer of [true, false, true]) {
      expect((await decide({ analytics: answer }, { source: 'settings' })).statusCode).toBe(200);
      expect(await granted('analytics')).toBe(answer);
    }
    const history = (await rows()).filter((r) => r.purpose === 'analytics');
    expect(history.map((r) => [r.granted, r.source])).toEqual([
      [false, 'signup'],
      [true, 'settings'],
      [false, 'settings'],
      [true, 'settings'],
    ]);
  });

  test('a required consent cannot be switched off', async () => {
    await decide(signupAnswers);
    expect((await decide({ privacy: false }, { source: 'settings' })).statusCode).toBe(400);
    expect((await read()).complete).toBe(true);
  });

  test('new wording means asking again', async () => {
    await withUser(main.db, user.id, (tx) =>
      tx.insert(consents).values(
        consentPurposes.map((purpose) => ({
          userId: user.id,
          purpose,
          version: purpose === 'terms' ? 'draft-0+old' : india.legal[purpose].version,
          granted: true,
          source: 'signup' as const,
        })),
      ),
    );
    expect(await read()).toMatchObject({ complete: false });
    expect(await granted('terms')).toBe(false);

    // Only the changed text needs an answer.
    expect((await decide({ terms: true })).json()).toMatchObject({ complete: true });
  });
});

test("one person's consents say nothing about another's", async () => {
  await decide(signupAnswers);
  expect((await read(await signUp())).complete).toBe(false);
});

test('signed out, there is nothing to read or record', async () => {
  expect((await app.inject({ url: '/consents' })).statusCode).toBe(401);
  user = { id: '', cookie: '' };
  expect((await decide(signupAnswers)).statusCode).toBe(401);
});
