import { sql } from "drizzle-orm";
import { uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";
import { pages } from "./pages";

/**
 * Shared primary-key and owner/page cascade columns for page-scoped tables.
 */
export function ownedPageColumns() {
  return {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
  };
}
