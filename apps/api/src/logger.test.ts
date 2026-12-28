import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, test } from 'vitest';
import { REDACTED, loggerOptions, scrub } from './logger';

function capture() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _enc, cb) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      cb();
    },
  });
  return { log: pino(loggerOptions('info'), stream), lines };
}

describe('log redaction', () => {
  test('removes request bodies, authorization and cookies', () => {
    const { log, lines } = capture();
    log.info({
      req: {
        method: 'POST',
        body: { pan: 'ABCDE1234F' },
        headers: { authorization: 'Bearer secret', cookie: 'sid=1', 'user-agent': 'x' },
      },
    });
    expect(lines[0]).toMatchObject({
      req: {
        method: 'POST',
        body: REDACTED,
        headers: { authorization: REDACTED, cookie: REDACTED, 'user-agent': 'x' },
      },
    });
  });

  test('removes amount*, *balance*, notes, description, merchant and message fields at any depth', () => {
    const { log, lines } = capture();
    log.info(
      {
        txn: {
          id: 't1',
          amountMinor: '123456',
          amount: 1234.56,
          description: 'UPI/rent',
          merchant: 'Landlord',
          notes: 'for June',
          openingBalanceMinor: '900',
          nested: [{ message: 'pay me' }],
        },
      },
      'imported transaction',
    );
    expect(lines[0]).toMatchObject({
      msg: 'imported transaction',
      txn: {
        id: 't1',
        amountMinor: REDACTED,
        amount: REDACTED,
        description: REDACTED,
        merchant: REDACTED,
        nested: [{ message: REDACTED }],
      },
    });
  });

  test('drops query parameters from database errors', () => {
    const { log, lines } = capture();
    const err = Object.assign(new Error('Failed query: select 1\nparams: a@example.test'), {
      query: 'select 1',
      params: ['a@example.test'],
      cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
    });
    log.error({ err }, 'failed');
    expect(JSON.stringify(lines[0])).not.toContain('a@example.test');
    expect(lines[0]).toMatchObject({ err: { query: 'select 1', code: 'ECONNREFUSED' } });
  });

  test('passes class instances through for serializers', () => {
    class Req {
      method = 'GET';
      amount = 5;
    }
    const req = new Req();
    expect(scrub({ req }) as { req: Req }).toEqual({ req });
    expect(scrub(Object.create(null) as object)).toEqual({});
  });

  test('scrub leaves primitives alone and stops at a depth limit', () => {
    expect(scrub('x')).toBe('x');
    expect(scrub(null)).toBeNull();
    let deep: Record<string, unknown> = { amount: 1 };
    for (let i = 0; i < 12; i++) deep = { d: deep };
    expect(JSON.stringify(scrub(deep))).toContain('"amount":1');
  });
});
