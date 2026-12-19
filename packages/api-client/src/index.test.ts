import { expect, test } from 'vitest';
import { createApiClient, getHealth } from './index';

const fakeFetch = (status: number, body: unknown) =>
  ((input: Request) => {
    expect(new URL(input.url).pathname).toBe('/health');
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as unknown as typeof fetch;

test('getHealth returns the parsed body', async () => {
  const body = { status: 'ok', version: '1.0.0', commit: 'abc' };
  const client = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(200, body) });
  await expect(getHealth(client)).resolves.toEqual(body);
});

test('getHealth throws on a non-200 answer', async () => {
  const client = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(500, {}) });
  await expect(getHealth(client)).rejects.toThrow('GET /health failed with 500');
});
