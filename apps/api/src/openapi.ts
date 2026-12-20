// Writes the OpenAPI document to a file without a database or a listening
// server. Used to regenerate packages/api-client.
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { buildApp } from './app';

const out = process.argv[2];
if (!out) {
  console.error('usage: openapi.ts <output.json>');
  process.exit(1);
}
const app = await buildApp({
  version: '0.0.0',
  commit: 'openapi',
  checkDatabase: () => Promise.resolve(),
  logLevel: 'silent',
});
await app.ready();
await writeFile(out, JSON.stringify(app.swagger(), null, 2) + '\n');
await app.close();
