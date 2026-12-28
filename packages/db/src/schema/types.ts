import { sql } from 'drizzle-orm';
import { customType } from 'drizzle-orm/pg-core';

/** Case-insensitive text, from the citext extension. */
export const citext = customType<{ data: string }>({
  dataType() {
    return 'citext';
  },
});

/**
 * jsonb that can hold a bare string. Drizzle's own jsonb parses a string
 * again when reading, which turns '7.10' into the number 7.1.
 */
export const jsonValue = customType<{ data: unknown }>({
  dataType() {
    return 'jsonb';
  },
  toDriver(value) {
    return JSON.stringify(value);
  },
});

/** The list inside `check (column in (...))`. For constants in the schema only. */
export const oneOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));
