import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  dbCredentials: {
    url:
      process.env.DATABASE_URL_OWNER ??
      'postgres://fina_owner:fina_owner_local@localhost:5432/fina',
  },
});
