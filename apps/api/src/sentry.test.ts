import type { ErrorEvent } from '@sentry/node';
import { expect, test } from 'vitest';
import { scrubEvent } from './sentry';

test('beforeSend strips a transaction from every place it could hide', () => {
  const txn = { amountMinor: '4500000', merchant: 'Acme Rentals', description: 'rent Dec' };
  const event: ErrorEvent = {
    type: undefined,
    message: 'import failed',
    request: {
      method: 'POST',
      url: 'https://api.fina.test/v1/transactions?merchant=Acme',
      query_string: 'merchant=Acme',
      data: JSON.stringify(txn),
      cookies: { sid: 'abc' },
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    },
    breadcrumbs: [
      { category: 'http', message: 'POST /v1/transactions', data: { body: txn } },
      { category: 'console', level: 'info', message: JSON.stringify(txn) },
    ],
    extra: { txn },
    user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' },
    contexts: { trace: { trace_id: 't', span_id: 's' }, txn },
  };

  const out = scrubEvent(event);
  const serialised = JSON.stringify(out);

  for (const secret of ['4500000', 'Acme', 'rent Dec', 'Bearer', 'sid', 'a@b.c', '1.2.3.4']) {
    expect(serialised).not.toContain(secret);
  }
  expect(out.request).toEqual({ method: 'POST', url: 'https://api.fina.test/v1/transactions' });
  expect(out.breadcrumbs).toEqual([{ category: 'http' }, { category: 'console', level: 'info' }]);
  expect(out.contexts).toEqual({ trace: { trace_id: 't', span_id: 's' } });
  expect(out.message).toBe('import failed');
});

test('beforeSend copes with a bare event', () => {
  expect(scrubEvent({ type: undefined, message: 'x' })).toEqual({ type: undefined, message: 'x' });
  expect(scrubEvent({ type: undefined, request: {} })).toEqual({ type: undefined, request: {} });
});
