import type pg from 'pg';
import { expect, test } from 'vitest';
import { databaseCheck } from './readiness';

const poolAs = (role: string | undefined) =>
  ({
    query: () => Promise.resolve({ rows: role === undefined ? [] : [{ role }] }),
  }) as unknown as pg.Pool;

test('ready when connected as fina_app', async () => {
  await expect(databaseCheck(poolAs('fina_app'))()).resolves.toBeUndefined();
});

test('not ready when connected as a role that bypasses row-level security', async () => {
  await expect(databaseCheck(poolAs('fina_owner'))()).rejects.toThrow(/fina_owner/);
  await expect(databaseCheck(poolAs(undefined))()).rejects.toThrow(/undefined/);
});
