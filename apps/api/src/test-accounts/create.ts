import type { Account, TransactionPage } from '@fina/contracts';
import { createAuthDb, createDb, eq, schema } from '@fina/db';
import { consentPurposes, india, isRequired } from '@fina/jurisdictions';
import type { FastifyInstance } from 'fastify';
import type { z } from 'zod';
import { buildApp } from '../app';
import { keyedHash } from '../auth/auth';
import { authConfig, type Config } from '../config';
import { monthStart, readLines, STATEMENT_COLUMNS, toStatement } from './lines';
import { inr, people, type TestAccount, type TestPerson } from './people';

/** .test is reserved, so no such address can ever belong to anyone. */
export const TEST_DOMAIN = 'fina.test';

const THIS_COMPUTER = ['localhost', '127.0.0.1', '[::1]'];

/** Throws unless this is local development with a database on this computer. */
export function assertLocal(config: Pick<Config, 'APP_ENV' | 'DATABASE_URL'>): void {
  if (config.APP_ENV !== 'local') {
    throw new Error(`Test accounts are for APP_ENV=local only, not ${config.APP_ENV}.`);
  }
  const { hostname, searchParams } = new URL(config.DATABASE_URL);
  // A host in the query string would win over the one in the address.
  if (!THIS_COMPUTER.includes(hostname) || searchParams.has('host')) {
    throw new Error('Test accounts need a database on this computer.');
  }
}

export interface CreatedPerson {
  email: string;
  situation: string;
}

/**
 * Creates the test accounts through the API's own routes, so they hold only
 * what the app itself could have saved. Any that exist are deleted first, with
 * whatever was changed in them. Nobody else's data is touched.
 */
export async function createTestAccounts(
  config: Config,
  { domain = TEST_DOMAIN, today = new Date().toISOString().slice(0, 10) } = {},
): Promise<CreatedPerson[]> {
  assertLocal(config);
  const settings = authConfig(config);
  const main = createDb(config.DATABASE_URL, { max: 2 });
  const auth = createAuthDb(config.DATABASE_URL, { max: 2 });
  let code = '';
  const app = await buildApp({
    version: config.APP_VERSION,
    commit: config.GIT_COMMIT,
    checkDatabase: () => Promise.resolve(),
    logLevel: 'silent',
    auth: {
      ...settings,
      db: main.db,
      authDb: auth.db,
      dataRegion: config.DATA_REGION,
      sendCode: (message) => {
        code = message.code;
        return Promise.resolve();
      },
    },
  });

  /** So that signing in here does not use up the address's codes. */
  const forgetSends = (email: string) =>
    auth.db
      .delete(schema.codeSendLimits)
      .where(eq(schema.codeSendLimits.emailHash, keyedHash(settings.secret, 'send-limit', email)));

  try {
    const created: CreatedPerson[] = [];
    for (const person of people) {
      const email = `${person.name}@${domain}`;
      await auth.db.delete(schema.users).where(eq(schema.users.email, email));
      await forgetSends(email);
      const call = caller(app, new URL(settings.publicUrl).origin);
      await call('POST', '/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
      await call('POST', '/auth/sign-in/email-otp', { email, otp: code });
      await fill(call, person, today);
      await call('POST', '/auth/sign-out', {});
      await forgetSends(email);
      created.push({ email, situation: person.situation });
    }
    return created;
  } finally {
    await app.close();
    await main.close();
    await auth.close();
  }
}

type Call = <T>(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => Promise<T>;

/** Sends requests as one browser would, keeping its cookie. Throws on any refusal. */
function caller(app: FastifyInstance, origin: string): Call {
  let cookie = '';
  return async <T>(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => {
    const res = await app.inject({
      method,
      url,
      headers: { cookie, origin },
      ...(payload && { payload }),
    });
    if (res.statusCode >= 300) {
      throw new Error(`${method} ${url} answered ${String(res.statusCode)}: ${res.body}`);
    }
    cookie = [res.headers['set-cookie']].flat()[0]?.split(';')[0] ?? cookie;
    return res.json<T>();
  };
}

async function fill(call: Call, person: TestPerson, today: string): Promise<void> {
  const { agreesTo } = person;
  if (agreesTo === null) return;
  await call('POST', '/consents', {
    source: 'signup',
    decisions: consentPurposes.map((purpose) => ({
      purpose,
      version: india.legal[purpose].version,
      granted: isRequired(purpose) || agreesTo.includes(purpose),
    })),
  });
  for (const answer of person.answers) await call('PATCH', '/profile', answer);
  for (const account of person.accounts) await addAccount(call, account, today);
  for (const [search, category] of person.corrections ?? []) {
    const { transactions } = await call<z.input<typeof TransactionPage>>(
      'GET',
      `/transactions?search=${encodeURIComponent(search)}`,
    );
    const [first] = transactions;
    if (!first) throw new Error(`no transaction has ${search} in it`);
    await call('PATCH', `/transactions/${first.id}/category`, { category, remember: true });
  }
}

async function addAccount(call: Call, account: TestAccount, today: string): Promise<void> {
  const { type, name, last4, opening, startsInMonth = 0, statement, byHand } = account;
  const { id: accountId } = await call<z.input<typeof Account>>('POST', '/accounts', {
    type,
    name,
    last4,
    openingBalance: inr(opening),
    openingDate: monthStart(today, startsInMonth),
  });
  if (statement !== undefined) {
    await call('POST', '/imports', {
      accountId,
      file: Buffer.from(toStatement(readLines(statement, today))).toString('base64'),
      fileName: `${name} test statement.csv`,
      columns: STATEMENT_COLUMNS,
      includeMatches: false,
    });
  }
  for (const line of byHand === undefined ? [] : readLines(byHand, today)) {
    await call('POST', '/transactions', {
      accountId,
      bookedOn: line.bookedOn,
      amount: { amountMinor: line.amountMinor.toString(), currency: 'INR' },
      description: line.description,
      notes: null,
    });
  }
}
