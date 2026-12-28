import { createAuthDb, createDb, eq, schema, type DbHandle } from '@fina/db';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { buildApp } from '../app';
import { appUrl } from '../test/env';
import type { AuthOptions } from './auth';

const WEB = 'http://localhost:8081';
const API = 'http://localhost:3000';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const { users, accounts } = schema;

let main: DbHandle;
let auth: DbHandle;
let app: FastifyInstance;
let code = '';
const logs: string[] = [];
const emails: string[] = [];

const authOptions = (): AuthOptions => ({
  db: main.db,
  authDb: auth.db,
  secret: 'test-secret-test-secret-test-secret',
  publicUrl: API,
  trustedOrigins: [WEB],
  webUrl: WEB,
  google: { clientId: 'test-client', clientSecret: 'test-google-secret' },
  dataRegion: 'in',
  sendCode: (message) => {
    code = message.code;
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
  main = createDb(appUrl, { max: 2 });
  auth = createAuthDb(appUrl, { max: 2 });
  app = await build(authOptions());
});
afterAll(async () => {
  for (const email of emails) await auth.db.delete(users).where(eq(users.email, email));
  await app.close();
  await main.close();
  await auth.close();
});

/** What Google's token endpoint says about whoever signs in. Null: it refuses. */
let person: Record<string, unknown> | null;
const tokenRequests: URLSearchParams[] = [];
let email: string;

beforeEach(() => {
  email = `${randomUUID()}@gmail.com`;
  emails.push(email);
  person = { sub: randomUUID(), email, email_verified: true, name: 'A Person', picture: 'x' };
  tokenRequests.length = 0;
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== TOKEN_URL) throw new Error(`unexpected request to ${url}`);
    tokenRequests.push(new URLSearchParams(init?.body as URLSearchParams));
    if (!person)
      return Promise.resolve(Response.json({ error: 'invalid_client' }, { status: 401 }));
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return Promise.resolve(
      Response.json({
        access_token: 'google-access-token',
        id_token: `${part({ alg: 'RS256' })}.${part(person)}.c2ln`,
        expires_in: 3600,
        scope: 'openid email',
        token_type: 'Bearer',
      }),
    );
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const cookiesOf = (res: { headers: Record<string, unknown> }) =>
  ([res.headers['set-cookie'] ?? []].flat() as string[]).map((c) => c.split(';')[0]).join('; ');

async function start(body: object = { provider: 'google' }) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/sign-in/social',
    payload: body,
    headers: { origin: WEB },
  });
  expect(res.statusCode).toBe(200);
  const url = new URL(res.json<{ url: string }>().url);
  return { url, state: url.searchParams.get('state') ?? '', cookie: cookiesOf(res) };
}
const comeBack = (query: Record<string, string>, cookie: string) =>
  app.inject({
    url: `/auth/callback/google?${new URLSearchParams(query).toString()}`,
    headers: { cookie },
  });
async function signInWithGoogle() {
  const { state, cookie } = await start();
  return comeBack({ code: 'one-time-code', state }, cookie);
}
const me = (cookie: string) => app.inject({ url: '/me', headers: { cookie } });
const userRow = async () => (await auth.db.select().from(users).where(eq(users.email, email)))[0];
async function signInWithCode() {
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  await post('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  return post('/auth/sign-in/email-otp', { email, otp: code });
}

describe('signing in with Google', () => {
  test('asks Google for the email address only, and which account to use', async () => {
    const { url } = await start();
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'test-client',
      redirect_uri: `${API}/auth/callback/google`,
      scope: 'openid email',
      prompt: 'select_account',
      code_challenge_method: 'S256',
    });
  });

  test('a new person gets an account and a session, and lands on the web app', async () => {
    const res = await signInWithGoogle();
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(`${WEB}/`);
    expect(tokenRequests[0]?.get('code')).toBe('one-time-code');
    expect((await me(cookiesOf(res))).json()).toMatchObject({ email });
    expect(await userRow()).toMatchObject({
      emailVerified: true,
      dataRegion: 'in',
      name: '',
      image: null,
    });
  });

  test("Google's tokens are not stored, on the first sign-in or later ones", async () => {
    await signInWithGoogle();
    await signInWithGoogle();
    const user = await userRow();
    const rows = await auth.db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, user?.id ?? ''));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      providerId: 'google',
      accountId: person?.sub,
      accessToken: null,
      refreshToken: null,
      idToken: null,
    });
  });

  test('Google and an email code reach the same account, in either order', async () => {
    const byCode = (await me(cookiesOf(await signInWithCode()))).json<{ id: string }>();
    const byGoogle = (await me(cookiesOf(await signInWithGoogle()))).json<{ id: string }>();
    expect(byGoogle.id).toBe(byCode.id);
    const again = (await me(cookiesOf(await signInWithCode()))).json<{ id: string }>();
    expect(again.id).toBe(byCode.id);
  });

  test.each([
    ['an unverified address', 'gmail.com', false],
    ['an address Google does not run', 'example.test', true],
  ])('%s neither creates an account nor opens an existing one', async (_, domain, verified) => {
    email = `${randomUUID()}@${domain}`;
    emails.push(email);
    person = { ...person, email, email_verified: verified };
    const refused = await signInWithGoogle();
    expect(new URL(refused.headers.location ?? '').searchParams.get('error')).toBe(
      'email_not_vouched',
    );
    expect(await userRow()).toBeUndefined();

    await signInWithCode();
    const stillRefused = await signInWithGoogle();
    expect(stillRefused.headers.location).toMatch(
      /\/sign-in\?error=(email_not_vouched|account_not_linked)(&|$)/,
    );
    expect(cookiesOf(stillRefused)).not.toContain('session_token');
  });

  test('a Workspace address works', async () => {
    email = `${randomUUID()}@example.test`;
    emails.push(email);
    person = { ...person, email, hd: 'example.test' };
    expect((await me(cookiesOf(await signInWithGoogle()))).json()).toMatchObject({ email });
  });
});

describe('when it goes wrong', () => {
  test('cancelling at Google returns to the sign-in screen', async () => {
    const { state, cookie } = await start();
    const res = await comeBack({ error: 'access_denied', state }, cookie);
    expect(res.headers.location).toBe(`${WEB}/sign-in?error=access_denied`);
  });

  test('a wrong client secret returns to the sign-in screen', async () => {
    person = null;
    const res = await signInWithGoogle();
    expect(res.headers.location).toBe(`${WEB}/sign-in?error=invalid_code`);
    expect(logs.join('')).toContain('Failed to validate authorization code');
  });

  test('a return works once, and only in the browser that started it', async () => {
    const { state, cookie } = await start();
    const query = { code: 'one-time-code', state };
    const stolen = await comeBack(query, '');
    expect(stolen.headers.location).toBe(`${WEB}/sign-in?error=state_mismatch`);
    expect((await comeBack(query, cookie)).headers.location).toBe(`${WEB}/`);
    expect((await comeBack(query, cookie)).headers.location).toBe(
      `${WEB}/sign-in?error=state_mismatch`,
    );
    expect((await comeBack({ code: 'x' }, '')).headers.location).toBe(
      `${WEB}/sign-in?error=state_not_found`,
    );
  });

  test('the caller cannot choose where people land, or widen what Google is asked', async () => {
    const { url, state, cookie } = await start({
      provider: 'google',
      callbackURL: 'https://evil.test/',
      errorCallbackURL: 'https://evil.test/',
      scopes: ['https://www.googleapis.com/auth/drive'],
    });
    expect(url.searchParams.get('scope')).toBe('openid email');
    const res = await comeBack({ code: 'one-time-code', state }, cookie);
    expect(res.headers.location).toBe(`${WEB}/`);
  });

  test('another website cannot start it, and other providers do not exist', async () => {
    const post = (payload: object, origin: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/sign-in/social',
        payload,
        headers: { origin, cookie: 'a=b' },
      });
    expect((await post({ provider: 'google' }, 'https://evil.test')).statusCode).toBe(403);
    expect((await post({ provider: 'github' }, WEB)).statusCode).toBe(400);
  });

  test('without Google credentials it answers 503', async () => {
    const { google: _, ...rest } = authOptions();
    const without = await build(rest);
    const res = await without.inject({
      method: 'POST',
      url: '/auth/sign-in/social',
      payload: { provider: 'google' },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ code: 'GOOGLE_UNAVAILABLE' });
    await without.close();
  });
});

test('the logs hold no address, one-time code, token or secret', async () => {
  await signInWithGoogle();
  const all = logs.join('');
  expect(all).toContain('/auth/callback/google');
  for (const secret of [email, 'one-time-code', 'google-access-token', 'test-google-secret']) {
    expect(all).not.toContain(secret);
  }
});
