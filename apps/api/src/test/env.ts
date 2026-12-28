import process from 'node:process';

export const ownerUrl =
  process.env.DATABASE_URL_OWNER ?? 'postgres://fina_owner:fina_owner_local@localhost:5432/fina';
export const appUrl =
  process.env.DATABASE_URL ?? 'postgres://fina_app:fina_app_local@localhost:5432/fina';
