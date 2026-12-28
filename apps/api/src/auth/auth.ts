import { CODE_ATTEMPTS } from '@fina/contracts';
import { schema, type Database } from '@fina/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import type { FastifyBaseLogger } from 'fastify';
import { createHmac } from 'node:crypto';
import { safeError } from '../logger';
import type { SendCode } from './send-code';

export const CODE_LENGTH = 6;
export const CODE_MINUTES = 10;
export const SESSION_DAYS = 30;

const DAY = 60 * 60 * 24;

export interface AuthOptions {
  /** From createAuthDb(): the only connections allowed to read sign-in tables. */
  authDb: Database;
  /** From createDb(): what request handlers use, through withUser(). */
  db: Database;
  secret: string;
  /** Where clients reach this API, e.g. https://app.example/api. */
  publicUrl: string;
  /** Origins besides publicUrl's own that may call the sign-in routes. */
  trustedOrigins: string[];
  /** Where the web app is served, no trailing slash. Google sign-in returns there. */
  webUrl: string;
  /** Without these, Google sign-in answers 503. */
  google?: { clientId: string; clientSecret: string };
  /** Which regional cell new users belong to, e.g. in. */
  dataRegion: string;
  /** Delivers a code. Without one, asking for a code answers 503. */
  sendCode?: SendCode;
}

/** A keyed hash, so a leaked row cannot be matched to an email or a code. */
export function keyedHash(secret: string, purpose: string, value: string): string {
  return createHmac('sha256', secret).update(`${purpose}:${value}`).digest('base64url');
}

/**
 * Whether Google vouches that this person holds the address today. Google
 * does for Gmail and Workspace addresses. A Google account can also be opened
 * with any other address; that was checked once, and the address may have
 * passed to someone else since. Fina treats an address as the account, so
 * those people use an email code instead.
 * https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
 */
export function googleVouchesFor(profile: Record<string, unknown> | undefined): boolean {
  if (profile?.email_verified !== true || typeof profile.email !== 'string') return false;
  return (
    /@gmail\.com$/i.test(profile.email) || (typeof profile.hd === 'string' && profile.hd !== '')
  );
}

export function createAuth(opts: AuthOptions, log: FastifyBaseLogger) {
  const hash = (purpose: string) => (value: string) =>
    Promise.resolve(keyedHash(opts.secret, purpose, value));

  return betterAuth({
    appName: 'Fina',
    baseURL: `${opts.publicUrl}/auth`,
    secret: opts.secret,
    trustedOrigins: opts.trustedOrigins,
    database: drizzleAdapter(opts.authDb, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    user: {
      additionalFields: {
        dataRegion: {
          type: 'string',
          required: true,
          input: false,
          returned: false,
          defaultValue: opts.dataRegion,
        },
      },
      // Runs before Google creates an account or joins an existing one. Later
      // sign-ins go by Google's account ID, not the address.
      validateUserInfo: ({ source }) => {
        if (source.oauth?.providerId !== 'google' || source.action === 'sign-in') return;
        if (!googleVouchesFor(source.oauth.profile)) return { error: 'email_not_vouched' };
      },
    },
    ...(opts.google && {
      socialProviders: {
        google: {
          ...opts.google,
          // Fina does not use the person's name or photo: do not ask for
          // them, and do not keep them if Google sends them anyway.
          mapProfileToUser: () => ({ name: '', image: undefined }),
          disableDefaultScope: true,
          scope: ['openid', 'email'],
          includeGrantedScopes: false,
          // Always ask which account, so signing out on a shared computer
          // does not leave the next person one click from getting in.
          prompt: 'select_account' as const,
        },
      },
    }),
    // Fina calls no Google API, so Google's tokens are dropped, not stored.
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      account: {
        create: {
          before: (account) =>
            Promise.resolve({
              data: {
                ...account,
                accessToken: null,
                refreshToken: null,
                idToken: null,
                accessTokenExpiresAt: null,
                refreshTokenExpiresAt: null,
              },
            }),
        },
      },
    },
    onAPIError: { errorURL: `${opts.webUrl}/sign-in` },
    session: {
      // Sliding: a session used at least once every 30 days never ends, and
      // the expiry moves at most once a day.
      expiresIn: SESSION_DAYS * DAY,
      updateAge: DAY,
    },
    verification: { storeIdentifier: { hash: hash('identifier') } },
    // Per address, in send-limit.ts. Limits per client address belong at the
    // edge: this API neither stores nor logs IPs.
    rateLimit: { enabled: false },
    advanced: {
      cookiePrefix: 'fina',
      database: { generateId: 'uuid' },
      ipAddress: { disableIpTracking: true },
      // Better Auth turns these checks off under NODE_ENV=test unless told.
      disableCSRFCheck: false,
      disableOriginCheck: false,
    },
    telemetry: { enabled: false },
    logger: {
      log: (level, message, ...args: unknown[]) => {
        const err = args.find((a) => a instanceof Error);
        log[level]({ ...(err && { err: safeError(err) }) }, `better-auth: ${message}`);
      },
    },
    plugins: [
      emailOTP({
        otpLength: CODE_LENGTH,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: CODE_ATTEMPTS,
        storeOTP: { hash: hash('code') },
        sendVerificationOTP: async ({ email, otp }) => {
          if (!opts.sendCode) throw new Error('no way to send codes is configured');
          await opts.sendCode({ email, code: otp, minutes: CODE_MINUTES });
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
