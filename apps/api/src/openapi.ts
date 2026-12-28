// Writes the OpenAPI document to a file without a database or a listening
// server. Used to regenerate packages/api-client.
import { writeFile } from 'node:fs/promises';
import process from 'node:process';
import { createAuthDb, createDb } from '@fina/db';
import { buildApp } from './app';

const out = process.argv[2];
if (!out) {
  console.error('usage: openapi.ts <output.json>');
  process.exit(1);
}
// Pools connect on first query, and nothing here queries.
const nowhere = 'postgres://nobody@localhost:1/none';
const app = await buildApp({
  version: '0.0.0',
  commit: 'openapi',
  checkDatabase: () => Promise.resolve(),
  auth: {
    db: createDb(nowhere).db,
    authDb: createAuthDb(nowhere).db,
    secret: 'openapi-document-generation-only',
    publicUrl: 'http://localhost:3000',
    trustedOrigins: [],
    webUrl: 'http://localhost:8081',
    dataRegion: 'in',
  },
  logLevel: 'silent',
});
await app.ready();
await writeFile(out, JSON.stringify(app.swagger(), null, 2) + '\n');
await app.close();
