import { defineConfig } from 'vitest/config';

// Unit tests cover plain TypeScript in src/; screens are checked on devices.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
});
