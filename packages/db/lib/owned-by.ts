import { sql, type AnyColumn, type SQL } from "drizzle-orm";

/** An absent owner is not "every row": refuse it before a query is built. */
export class EmptyOwnerIdError extends Error {
  readonly code = "EMPTY_OWNER_ID";

  constructor() {
    super("ownedBy requires a non-empty userId");
    this.name = "EmptyOwnerIdError";
  }
}

/**
 * The table shape a scoped query needs. Keeping the requirement in the type
 * means a repository cannot call this helper on an ownerless platform table.
 */
export interface OwnedTable {
  readonly userId: AnyColumn;
}

/**
 * The owner filter for a user-owned table. Spread the returned predicate into
 * the same `where` as the rest of the query; there is no RLS fallback (D139).
 *
 * The id is a bound parameter, never interpolated into SQL text.
 */
export function ownedBy(table: OwnedTable, userId: string): SQL {
  if (userId.length === 0) {
    throw new EmptyOwnerIdError();
  }
  return sql`${table.userId} = ${userId}`;
}
