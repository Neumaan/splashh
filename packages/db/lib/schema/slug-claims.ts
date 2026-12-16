import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH } from "@saas/config/routes";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { slugClaimStatus } from "./enums";
import { pages } from "./pages";

/**
 * Single namespace for active and cooling-down page slugs (D191). On account
 * deletion or rename, rows stay in `cooldown` until `reusable_at` with
 * `page_id` and `user_id` cleared so cooldown survives hard deletion.
 */
export const slugClaims = pgTable(
  "slug_claims",
  {
    slug: text("slug").primaryKey(),
    pageId: uuid("page_id").references(() => pages.id, {
      onDelete: "set null",
    }),
    userId: uuid("user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    status: slugClaimStatus("status").notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    reusableAt: timestamp("reusable_at", { withTimezone: true }),
  },
  (table) => [
    index("slug_claims_reusable_at_idx").on(table.reusableAt),
    index("slug_claims_user_id_idx").on(table.userId),
    check(
      "slug_claims_slug_length",
      sql`char_length(${table.slug}) between ${sql.raw(String(SLUG_MIN_LENGTH))} and ${sql.raw(String(SLUG_MAX_LENGTH))}`,
    ),
    check(
      "slug_claims_state_consistent",
      sql`(${table.status} = 'active' and ${table.pageId} is not null and ${table.reusableAt} is null) or (${table.status} = 'cooldown' and ${table.pageId} is null and ${table.reusableAt} is not null)`,
    ),
  ],
);
