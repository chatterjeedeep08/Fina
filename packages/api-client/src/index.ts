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
