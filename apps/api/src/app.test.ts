import { afterEach, describe, expect, test } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

const make = (checkDatabase: () => Promise<void> = () => Promise.resolve()) =>
  buildApp({ version: '1.2.3', commit: 'abc123', checkDatabase, logLevel: 'silent' });

describe('health', () => {
  test('GET /health reports ok with version and commit', async () => {
    app = await make();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', version: '1.2.3', commit: 'abc123' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('echoes a well-formed incoming request id and replaces a bad one', async () => {
    app = await make();
    const good = await app.inject({ url: '/health', headers: { 'x-request-id': 'req-12345678' } });
    expect(good.headers['x-request-id']).toBe('req-12345678');
    const bad = await app.inject({ url: '/health', headers: { 'x-request-id': '<script>' } });
    expect(bad.headers['x-request-id']).not.toBe('<script>');
  });

  test('GET /health/ready is ok when the database check passes', async () => {
    app = await make();
    const res = await app.inject({ url: '/health/ready' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });

  test('GET /health/ready is 503 when the database check fails', async () => {
    app = await make(() => Promise.reject(new Error('connection refused')));
    const res = await app.inject({ url: '/health/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'unavailable', version: '1.2.3', commit: 'abc123' });
  });
});

test('GET /openapi.json describes the health routes', async () => {
  app = await make();
  const res = await app.inject({ url: '/openapi.json' });
  const doc = res.json<{ openapi: string; paths: Record<string, unknown> }>();
  expect(doc.openapi).toBe('3.1.0');
  expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/health/ready']));
  expect(doc.paths).not.toHaveProperty('/openapi.json');
});

test('request logs carry the path but not the query string or client address', async () => {
  const lines: string[] = [];
  const { Writable } = await import('node:stream');
  const stream = new Writable({
    write(chunk: Buffer, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  app = await buildApp({
    version: '1',
    commit: 'c',
    checkDatabase: () => Promise.resolve(),
    logStream: stream,
  });
  await app.inject({ url: '/health?merchant=Acme&amount=5' });
  const all = lines.join('');
  expect(all).toContain('"path":"/health"');
  expect(all).not.toContain('Acme');
  expect(all).not.toContain('remoteAddress');
});

describe('CORS', () => {
  test('is off unless origins are configured', async () => {
    app = await make();
    const res = await app.inject({ url: '/health', headers: { origin: 'http://localhost:8081' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('allows only the configured origins', async () => {
    app = await buildApp({
      version: '1',
      commit: 'c',
      checkDatabase: () => Promise.resolve(),
      logLevel: 'silent',
      corsOrigins: ['http://localhost:8081'],
    });
    const ok = await app.inject({ url: '/health', headers: { origin: 'http://localhost:8081' } });
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    const other = await app.inject({ url: '/health', headers: { origin: 'https://evil.test' } });
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
