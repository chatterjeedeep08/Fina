import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./src/test/global-setup.ts'],
    // CI machines run these several times slower than a laptop, all at once.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
