import { createAuthDb, createDb, eq, schema, sql, type DbHandle } from '@fina/db';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { buildApp } from '../app';
import { appUrl } from '../test/env';
import { keyedHash, type AuthOptions } from './auth';
import type { CodeMessage } from './send-code';

const WEB = 'http://localhost:8081';
const SECRET = 'test-secret-test-secret-test-secret';
const { users, sessions, verifications, codeSendLimits } = schema;

let main: DbHandle;
let auth: DbHandle;
let app: FastifyInstance;
const sent: CodeMessage[] = [];
const logs: string[] = [];
const emails: string[] = [];

const authOptions = (): AuthOptions => ({
  db: main.db,
  authDb: auth.db,
  secret: SECRET,
  publicUrl: 'http://localhost:3000',
  trustedOrigins: [WEB, 'fina://'],
  webUrl: WEB,
  dataRegion: 'in',
  sendCode: (message) => {
    sent.push(message);
    return Promise.resolve();
  },
});

const build = (options: AuthOptions) =>
  buildApp({
    version: '1',
    commit: 'c',
    checkDatabase: () => Promise.resolve(),
    corsOrigins: [WEB],
    auth: options,
    logStream: new Writable({
      write(chunk: Buffer, _enc, cb) {
        logs.push(chunk.toString());
        cb();
      },
    }),
  });

beforeAll(async () => {
  main = createDb(appUrl, { max: 4 });
  auth = createAuthDb(appUrl, { max: 4 });
  app = await build(authOptions());
});

afterAll(async () => {
  for (const email of emails) await auth.db.delete(users).where(eq(users.email, email));
  await app.close();
  await main.close();
  await auth.close();
});

let email: string;
beforeEach(() => {
  sent.length = 0;
  email = `${randomUUID()}@example.test`;
  emails.push(email);
});

const post = (url: string, payload: object, headers: InjectOptions['headers'] = {}) =>
  app.inject({ method: 'POST', url, payload, headers: { origin: WEB, ...headers } });
const askForCode = (to = email) =>
  post('/auth/email-otp/send-verification-otp', { email: to, type: 'sign-in' });
const enterCode = (otp: string, to = email) => post('/auth/sign-in/email-otp', { email: to, otp });
const lastCode = () => {
  const message = sent.at(-1);
  if (!message) throw new Error('no code was sent');
  return message.code;
};
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

const sessionCookie = (res: { headers: Record<string, unknown> }) => {
  const header = [res.headers['set-cookie']].flat() as string[];
  const cookie = header.find((c) => c.startsWith('fina.session_token='));
  if (!cookie) throw new Error('no session cookie');
  return cookie;
};
const cookieValue = (cookie: string) => cookie.split(';')[0] ?? '';

async function signIn(): Promise<string> {
  await askForCode();
  const res = await enterCode(lastCode());
  expect(res.statusCode).toBe(200);
  return cookieValue(sessionCookie(res));
}
const me = (cookie?: string) =>
  app.inject({ url: '/me', headers: cookie === undefined ? {} : { cookie } });

describe('signing in with a code', () => {
  test('a new address gets an account, a session cookie and access to /me', async () => {
    const asked = await askForCode();
    expect(asked.statusCode).toBe(200);
    expect(sent).toEqual([
      { email, code: expect.stringMatching(/^\d{6}$/) as string, minutes: 10 },
    ]);

    const res = await enterCode(lastCode());
    expect(res.statusCode).toBe(200);
    const cookie = sessionCookie(res);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain(`Max-Age=${String(30 * 24 * 60 * 60)}`);

    const mine = await me(cookieValue(cookie));
    expect(mine.statusCode).toBe(200);
    expect(mine.json()).toMatchObject({ email, countryCode: null });

    const [row] = await auth.db.select().from(users).where(eq(users.email, email));
    expect(row).toMatchObject({ emailVerified: true, dataRegion: 'in' });
  });

  test('signing in again, in different letter case, reaches the same account', async () => {
    const first = (await me(await signIn())).json<{ id: string }>();
    const shouted = email.toUpperCase();
    await askForCode(shouted);
    const res = await enterCode(lastCode(), shouted);
    const second = (await me(cookieValue(sessionCookie(res)))).json<{ id: string }>();
    expect(second.id).toBe(first.id);
  });

  test('a code works once', async () => {
    await signIn();
    const res = await enterCode(lastCode());
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'INVALID_OTP' });
  });

  test('a new code replaces the old one', async () => {
    await askForCode();
    const old = lastCode();
    await askForCode();
    if (old !== lastCode()) expect((await enterCode(old)).statusCode).toBe(400);
    expect((await enterCode(lastCode())).statusCode).toBe(200);
  });

  test('an expired code is refused', async () => {
    await askForCode();
    // Only this address: other test files have codes pending at the same time.
    const identifier = keyedHash(SECRET, 'identifier', `sign-in-otp-${email}`);
    const expired = await auth.db
      .update(verifications)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(verifications.identifier, identifier))
      .returning();
    expect(expired).toHaveLength(1);
    const res = await enterCode(lastCode());
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'OTP_EXPIRED' });
  });

  test('after five wrong attempts even the right code is refused', async () => {
    await askForCode();
    const code = lastCode();
    for (let i = 0; i < 5; i++) {
      expect((await enterCode(wrong(code))).json()).toMatchObject({ code: 'INVALID_OTP' });
    }
    const res = await enterCode(code);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    expect((await enterCode(code)).statusCode).toBe(400);
  });

  test('an address gets three codes per 15 minutes, even when asked in parallel', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => askForCode()));
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 200, 200, 429, 429, 429]);
    const limited = await askForCode(email.toUpperCase());
    expect(limited.statusCode).toBe(429);
    const { retryAfterSeconds } = limited.json<{ retryAfterSeconds: number }>();
    expect(retryAfterSeconds).toBeGreaterThan(14 * 60);
    expect(retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
    expect(limited.headers['retry-after']).toBe(String(retryAfterSeconds));

    await auth.db
      .update(codeSendLimits)
      .set({ windowStart: sql`${codeSendLimits.windowStart} - interval '15 minutes'` });
    expect((await askForCode()).statusCode).toBe(200);
  });

  test('the third code says how long until the next one', async () => {
    expect((await askForCode()).json()).toEqual({ success: true });
    expect((await askForCode()).json()).toEqual({ success: true });
    const third = await askForCode();
    expect(third.statusCode).toBe(200);
    const { nextSendInSeconds } = third.json<{ nextSendInSeconds: number }>();
    expect(nextSendInSeconds).toBeGreaterThan(14 * 60);
    expect(nextSendInSeconds).toBeLessThanOrEqual(15 * 60);
    expect((await enterCode(lastCode())).statusCode).toBe(200);
  });

  test('malformed input is refused before anything is sent or checked', async () => {
    expect((await askForCode('not-an-email')).statusCode).toBe(400);
    expect((await enterCode('12345')).statusCode).toBe(400);
    expect((await enterCode('abcdef')).statusCode).toBe(400);
    const reset = await post('/auth/email-otp/send-verification-otp', {
      email,
      type: 'forget-password',
    });
    expect(reset.statusCode).toBe(400);
    expect(sent).toEqual([]);
  });

  test('extra fields in the sign-in request cannot set account fields', async () => {
    await askForCode();
    const res = await post('/auth/sign-in/email-otp', {
      email,
      otp: lastCode(),
      dataRegion: 'eu',
      name: 'Injected',
    });
    expect(res.statusCode).toBe(200);
    const [row] = await auth.db.select().from(users).where(eq(users.email, email));
    expect(row).toMatchObject({ dataRegion: 'in', name: '' });
  });

  test('without a way to send codes, asking for one answers 503', async () => {
    const { sendCode: _, ...rest } = authOptions();
    const silent = await build(rest);
    const res = await silent.inject({
      method: 'POST',
      url: '/auth/email-otp/send-verification-otp',
      payload: { email, type: 'sign-in' },
    });
    expect(res.statusCode).toBe(503);
    await silent.close();
  });
});

describe('sessions', () => {
  const session = (cookie: string) =>
    app.inject({ url: '/auth/get-session', headers: { cookie, origin: WEB } });
  const rowFor = async () => {
    const [row] = await auth.db
      .select({ id: sessions.id, expiresAt: sessions.expiresAt, ip: sessions.ipAddress })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(users.email, email));
    if (!row) throw new Error('no session row');
    return row;
  };

  test.each(['/me', '/auth/get-session'])(
    'using %s after a day extends the session and its cookie',
    async (url) => {
      const cookie = await signIn();
      const fresh = await app.inject({ url, headers: { cookie } });
      expect(fresh.headers['set-cookie']).toBeUndefined();

      // As if the session was created five days ago.
      const { id, expiresAt } = await rowFor();
      await auth.db
        .update(sessions)
        .set({ expiresAt: new Date(expiresAt.getTime() - 5 * 86_400_000) })
        .where(eq(sessions.id, id));

      const res = await app.inject({ url, headers: { cookie } });
      expect(res.statusCode).toBe(200);
      expect(sessionCookie(res)).toContain(`Max-Age=${String(30 * 24 * 60 * 60)}`);
      const days = ((await rowFor()).expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.9);
    },
  );

  test('an expired session is signed out', async () => {
    const cookie = await signIn();
    const { id } = await rowFor();
    await auth.db
      .update(sessions)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(sessions.id, id));
    expect((await me(cookie)).statusCode).toBe(401);
  });

  test('signing out ends the session on the server', async () => {
    const cookie = await signIn();
    expect((await post('/auth/sign-out', {}, { cookie })).statusCode).toBe(200);
    expect((await me(cookie)).statusCode).toBe(401);
    expect((await session(cookie)).json()).toBeNull();
  });

  test('/me needs a session, and a tampered cookie is not one', async () => {
    expect((await me()).json()).toMatchObject({ code: 'UNAUTHENTICATED' });
    const cookie = await signIn();
    expect((await me(`${cookie.slice(0, -6)}AAAAAA`)).statusCode).toBe(401);
  });

  test('no IP address is stored', async () => {
    await signIn();
    expect((await rowFor()).ip).toBeFalsy();
  });
});

describe('who may call', () => {
  test('another website cannot sign someone out or in', async () => {
    const cookie = await signIn();
    const evil = { origin: 'https://evil.test' };
    expect((await post('/auth/sign-out', {}, { cookie, ...evil })).statusCode).toBe(403);
    expect((await me(cookie)).statusCode).toBe(200);
    const ask = await post(
      '/auth/email-otp/send-verification-otp',
      { email, type: 'sign-in' },
      evil,
    );
    expect(ask.statusCode).toBe(403);
  });

  test('the mobile app is recognised by its URL scheme', async () => {
    const cookie = await signIn();
    const signOut = (scheme: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/sign-out',
        payload: {},
        headers: { cookie, 'expo-origin': scheme },
      });
    expect((await signOut('other://')).statusCode).toBe(403);
    expect((await signOut('fina://')).statusCode).toBe(200);
  });

  test('a website cannot pass itself off as the mobile app', async () => {
    const cookie = await signIn();
    const res = await post(
      '/auth/sign-out',
      {},
      { cookie, origin: 'https://evil.test', 'expo-origin': 'fina://' },
    );
    expect(res.statusCode).toBe(403);
  });

  test('CORS lets the web app send its cookie', async () => {
    const res = await app.inject({ url: '/health', headers: { origin: WEB } });
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test.each(['/auth/sign-up/email', '/auth/update-user', '/auth/email-otp/check-verification-otp'])(
    'the unused endpoint %s does not exist',
    async (url) => {
      expect((await post(url, {})).statusCode).toBe(404);
    },
  );
});

test('neither the database nor the logs hold codes or addresses in the clear', async () => {
  await askForCode();
  const pending = JSON.stringify(await auth.db.select().from(verifications));
  const limits = JSON.stringify(await auth.db.select().from(codeSendLimits));
  expect(pending).not.toContain(lastCode());
  expect(pending).not.toContain(email);
  expect(limits).not.toContain(email);
  const all = logs.join('');
  expect(all).toContain('/auth/email-otp/send-verification-otp');
  expect(all).not.toContain('@example.test');
});
