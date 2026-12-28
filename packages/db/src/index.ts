export { createAuthDb, createDb, type Database, type DbHandle } from './client';
export { withUser, type Tx } from './with-user';
export * as schema from './schema';
export { runMigrations, migrationsFolder } from './migrate';
// Query helpers for the api and worker, from the same drizzle-orm copy the
// schema uses. Importing drizzle-orm elsewhere can resolve to a second copy
// with incompatible types. (apps/api lists it only for Better Auth's adapter.)
export { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
