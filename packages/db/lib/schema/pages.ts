import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH } from "@saas/config/routes";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * Minimal creator page row introduced in Spec 4 (D191) so ACC-02 claims the
 * first slug atomically while preserving D7's 1:N user -> page model.
 */
export const pages = pgTable(
  "pages",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("pages_slug_unique").on(table.slug),
    index("pages_user_id_idx").on(table.userId),
    check(
      "pages_slug_length",
      sql`char_length(${table.slug}) between ${sql.raw(String(SLUG_MIN_LENGTH))} and ${sql.raw(String(SLUG_MAX_LENGTH))}`,
    ),
  ],
);
