import createClient, { type Client } from 'openapi-fetch';
import type { components, operations, paths } from './schema';

export type { components, operations, paths };
export type ApiClient = Client<paths>;

export interface ApiClientOptions {
  baseUrl: string;
  /** `include` sends the session cookie from a browser on another origin. */
  credentials?: 'include';
  /** Override for tests or platforms with their own fetch. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Typed client for the Fina API, generated from apps/api's OpenAPI document.
 * Regenerate with `pnpm --filter @fina/api-client generate`.
 */
export function createApiClient({ baseUrl, credentials, fetch }: ApiClientOptions): ApiClient {
  return createClient<paths>({
    baseUrl,
    ...(credentials && { credentials }),
    ...(fetch && { fetch }),
  });
}

export type Health = paths['/health']['get']['responses'][200]['content']['application/json'];

/** GET /health. Throws if the API does not answer 200. */
export async function getHealth(client: ApiClient): Promise<Health> {
  const { data, error, response } = await client.GET('/health');
  if (data === undefined) {
    throw new Error(`GET /health failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

export type Me = paths['/me']['get']['responses'][200]['content']['application/json'];

/** GET /me, the signed-in user. Throws if signed out or on any other failure. */
export async function getMe(client: ApiClient): Promise<Me> {
  const { data, error, response } = await client.GET('/me');
  if (data === undefined) {
    throw new Error(`GET /me failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

export type Consents = paths['/consents']['get']['responses'][200]['content']['application/json'];
export type ConsentItem = Consents['items'][number];
export type ConsentDecisions =
  paths['/consents']['post']['requestBody']['content']['application/json'];

/** GET /consents: what the signed-in user is asked to agree to, and their answers. */
export async function getConsents(client: ApiClient): Promise<Consents> {
  const { data, error, response } = await client.GET('/consents');
  if (data === undefined) {
    throw new Error(`GET /consents failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

/** POST /consents. Returns every item as it now stands. */
export async function recordConsents(client: ApiClient, body: ConsentDecisions): Promise<Consents> {
  const { data, error, response } = await client.POST('/consents', { body });
  if (data === undefined) {
    throw new Error(`POST /consents failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

export type Profile = paths['/profile']['get']['responses'][200]['content']['application/json'];
export type StepAnswer = paths['/profile']['patch']['requestBody']['content']['application/json'];

/** GET /profile: the signed-in user's answers so far, and the step they are on. */
export async function getProfile(client: ApiClient): Promise<Profile> {
  const { data, error, response } = await client.GET('/profile');
  if (data === undefined) {
    throw new Error(`GET /profile failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

/** PATCH /profile: answers one step. Returns the whole profile as it now stands. */
export async function answerProfileStep(client: ApiClient, body: StepAnswer): Promise<Profile> {
  const { data, error, response } = await client.PATCH('/profile', { body });
  if (data === undefined) {
    throw new Error(`PATCH /profile failed with ${String(response.status)}`, { cause: error });
  }
  return data;
}

export type AccountList =
  paths['/accounts']['get']['responses'][200]['content']['application/json'];
export type Account = AccountList['accounts'][number];
export type NewAccount = paths['/accounts']['post']['requestBody']['content']['application/json'];
export type AccountChange = NonNullable<
  paths['/accounts/{id}']['patch']['requestBody']
>['content']['application/json'];

/** GET /accounts: every account with its balance. */
export async function getAccounts(client: ApiClient): Promise<AccountList> {
  return dataOf('GET /accounts', await client.GET('/accounts'));
}

export async function addAccount(client: ApiClient, body: NewAccount): Promise<Account> {
  return dataOf('POST /accounts', await client.POST('/accounts', { body }));
}

export async function changeAccount(
  client: ApiClient,
  id: string,
  body: AccountChange,
): Promise<Account> {
  return dataOf(
    'PATCH /accounts/:id',
    await client.PATCH('/accounts/{id}', { params: { path: { id } }, body }),
  );
}

/** Deletes the account's transactions too. */
export async function deleteAccount(client: ApiClient, id: string): Promise<void> {
  assertOk(
    'DELETE /accounts/:id',
    await client.DELETE('/accounts/{id}', { params: { path: { id } } }),
  );
}

export type TransactionPage =
  paths['/transactions']['get']['responses'][200]['content']['application/json'];
export type Transaction = TransactionPage['transactions'][number];
export type TransactionQuery = NonNullable<paths['/transactions']['get']['parameters']['query']>;
export type NewTransaction =
  paths['/transactions']['post']['requestBody']['content']['application/json'];
export type TransactionChange = NonNullable<
  paths['/transactions/{id}']['patch']['requestBody']
>['content']['application/json'];

/** GET /transactions: one page, newest first. */
export async function getTransactions(
  client: ApiClient,
  query: TransactionQuery,
): Promise<TransactionPage> {
  return dataOf('GET /transactions', await client.GET('/transactions', { params: { query } }));
}

export async function getTransaction(client: ApiClient, id: string): Promise<Transaction> {
  return dataOf(
    'GET /transactions/:id',
    await client.GET('/transactions/{id}', { params: { path: { id } } }),
  );
}

export async function addTransaction(
  client: ApiClient,
  body: NewTransaction,
): Promise<Transaction> {
  return dataOf('POST /transactions', await client.POST('/transactions', { body }));
}

export async function changeTransaction(
  client: ApiClient,
  id: string,
  body: TransactionChange,
): Promise<Transaction> {
  return dataOf(
    'PATCH /transactions/:id',
    await client.PATCH('/transactions/{id}', { params: { path: { id } }, body }),
  );
}

export type CategoryChoice =
  paths['/transactions/{id}/category']['patch']['requestBody']['content']['application/json'];
export type AlikeTransactions =
  paths['/transactions/{id}/alike']['get']['responses'][200]['content']['application/json'];

/** GET /transactions/:id/alike: how many others a remembered category would change. */
export async function getAlike(client: ApiClient, id: string): Promise<AlikeTransactions> {
  return dataOf(
    'GET /transactions/:id/alike',
    await client.GET('/transactions/{id}/alike', { params: { path: { id } } }),
  );
}

export async function chooseCategory(
  client: ApiClient,
  id: string,
  body: CategoryChoice,
): Promise<Transaction> {
  return dataOf(
    'PATCH /transactions/:id/category',
    await client.PATCH('/transactions/{id}/category', { params: { path: { id } }, body }),
  );
}

/** GET /transactions/unsorted: how many transactions have no category. */
export async function countUnsorted(client: ApiClient): Promise<number> {
  const { count } = dataOf(
    'GET /transactions/unsorted',
    await client.GET('/transactions/unsorted'),
  );
  return count;
}

export async function deleteTransaction(client: ApiClient, id: string): Promise<void> {
  assertOk(
    'DELETE /transactions/:id',
    await client.DELETE('/transactions/{id}', { params: { path: { id } } }),
  );
}

export type StatementFile =
  paths['/imports/layout']['post']['requestBody']['content']['application/json'];
export type StatementLayout =
  paths['/imports/layout']['post']['responses'][200]['content']['application/json'];
export type StatementCheck =
  paths['/imports/review']['post']['requestBody']['content']['application/json'];
export type StatementReview =
  paths['/imports/review']['post']['responses'][200]['content']['application/json'];
export type StatementColumns = StatementCheck['columns'];
export type NewImport = paths['/imports']['post']['requestBody']['content']['application/json'];
export type ImportList = paths['/imports']['get']['responses'][200]['content']['application/json'];
export type Import = ImportList['imports'][number];

/** POST /imports/layout: a statement's columns, and which is probably which. */
export async function readStatementLayout(
  client: ApiClient,
  body: StatementFile,
): Promise<StatementLayout> {
  return dataOf('POST /imports/layout', await client.POST('/imports/layout', { body }));
}

/** POST /imports/review: what importing the statement would do. Changes nothing. */
export async function reviewStatement(
  client: ApiClient,
  body: StatementCheck,
): Promise<StatementReview> {
  return dataOf('POST /imports/review', await client.POST('/imports/review', { body }));
}

export async function importStatement(client: ApiClient, body: NewImport): Promise<Import> {
  return dataOf('POST /imports', await client.POST('/imports', { body }));
}

/** GET /imports: statements imported into the account, newest first. */
export async function getImports(client: ApiClient, accountId: string): Promise<ImportList> {
  return dataOf('GET /imports', await client.GET('/imports', { params: { query: { accountId } } }));
}

/** Deletes the import and every transaction it added. */
export async function undoImport(client: ApiClient, id: string): Promise<void> {
  assertOk(
    'DELETE /imports/:id',
    await client.DELETE('/imports/{id}', { params: { path: { id } } }),
  );
}

interface Answer<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Throws unless the API answered 2xx. The error's cause is the body: `{ code, message }`. */
function assertOk(call: string, { error, response }: Answer<unknown>): void {
  if (!response.ok) {
    throw new Error(`${call} failed with ${String(response.status)}`, { cause: error });
  }
}

function dataOf<T>(call: string, answer: Answer<T>): T {
  assertOk(call, answer);
  if (answer.data === undefined) throw new Error(`${call} answered without a body`);
  return answer.data;
}
