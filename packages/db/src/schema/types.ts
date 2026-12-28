import { sql } from 'drizzle-orm';
import { customType } from 'drizzle-orm/pg-core';

/** Case-insensitive text, from the citext extension. */
export const citext = customType<{ data: string }>({
  dataType() {
    return 'citext';
  },
});

/** The list inside `check (column in (...))`. For constants in the schema only. */
export const oneOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));
