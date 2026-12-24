import { index, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

import { pages } from "./pages";

/**
 * Published page snapshot (Spec 7, T07.01, D231). Postgres stores page
 * metadata and published content; working drafts stay outside Postgres. The
 * public host reads only this snapshot through a live page's slug, so the
 * snapshot does not duplicate the live slug column. Publishing, version
 * history and purge orchestration arrive with T07.02.
 */
export const publishedPageSnapshots = pgTable(
  "published_page_snapshots",
  {
    pageId: uuid("page_id")
      .primaryKey()
      .references(() => pages.id, { onDelete: "cascade" }),
    document: jsonb("document").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("published_page_snapshots_published_at_idx").on(table.publishedAt),
  ],
);
