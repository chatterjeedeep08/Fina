import process from 'node:process';
import { loadConfig } from './config';
import { createTestAccounts } from './test-accounts/create';

/** Local development only. Not in build.mjs, so the container image does not have it. */
try {
  const created = await createTestAccounts(loadConfig(process.env));
  console.log('\nTest accounts are ready:\n');
  for (const { email, situation } of created) console.log(`  ${email.padEnd(22)} ${situation}`);
  console.log('\nSign in with any of these addresses. The code is printed in the API terminal.\n');
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
