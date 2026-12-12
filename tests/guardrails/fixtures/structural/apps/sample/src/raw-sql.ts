import { sql } from "drizzle-orm";

/** `sql.raw` writes SQL in the app even when it is passed to a port. */
export function raw() {
  return sql.raw("select 1");
}
