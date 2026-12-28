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
export const CODE_ATTEMPTS = 5;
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
  /** Which regional cell new users belong to, e.g. in. */
  dataRegion: string;
  /** Delivers a code. Without one, asking for a code answers 503. */
  sendCode?: SendCode;
}

/** A keyed hash, so a leaked row cannot be matched to an email or a code. */
export function keyedHash(secret: string, purpose: string, value: string): string {
  return createHmac('sha256', secret).update(`${purpose}:${value}`).digest('base64url');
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
    },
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
