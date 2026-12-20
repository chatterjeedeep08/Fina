import { expect, test } from 'vitest';
import { healthLabel } from './health';

test('shows status, version and a short commit', () => {
  expect(
    healthLabel({
      kind: 'ok',
      health: { status: 'ok', version: '0.1.0', commit: 'abcdef1234567890' },
    }),
  ).toBe('API: ok (v0.1.0, abcdef1)');
});

test('shows loading and error states', () => {
  expect(healthLabel({ kind: 'loading' })).toBe('API: checking…');
  expect(healthLabel({ kind: 'error', message: 'Network request failed' })).toBe(
    'API: unreachable (Network request failed)',
  );
});
