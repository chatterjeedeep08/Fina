import { expect, test } from 'vitest';
import { packageName } from './index';

test('package is wired up', () => {
  expect(packageName).toBe('@fina/api-client');
});
