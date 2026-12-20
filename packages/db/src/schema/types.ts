import { customType } from 'drizzle-orm/pg-core';

/** Case-insensitive text, from the citext extension. */
export const citext = customType<{ data: string }>({
  dataType() {
    return 'citext';
  },
});
