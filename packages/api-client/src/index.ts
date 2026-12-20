import createClient, { type Client } from 'openapi-fetch';
import type { components, operations, paths } from './schema';

export type { components, operations, paths };
export type ApiClient = Client<paths>;

export interface ApiClientOptions {
  baseUrl: string;
  /** Override for tests or platforms with their own fetch. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Typed client for the Fina API, generated from apps/api's OpenAPI document.
 * Regenerate with `pnpm --filter @fina/api-client generate`.
 */
export function createApiClient({ baseUrl, fetch }: ApiClientOptions): ApiClient {
  return createClient<paths>({ baseUrl, ...(fetch && { fetch }) });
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
