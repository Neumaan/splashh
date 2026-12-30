import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { mediaAssets } from "./media";

/**
 * Private named theme snapshots (T08.01, CUS-01): one creator-owned copy of a
 * page theme's appearance and block-type defaults. A snapshot never links
 * back to the page it came from — applying it later copies values, with no
 * linked updates and no public sharing.
 */
export const themeSnapshots = pgTable(
  "theme_snapshots",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** The validated theme snapshot document (appearance + type defaults). */
    theme: jsonb("theme").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("theme_snapshots_user_name_unique").on(
      table.userId,
      table.name,
    ),
    index("theme_snapshots_user_updated_idx").on(
      table.userId,
      table.updatedAt,
      table.id,
    ),
    check(
      "theme_snapshots_name_length",
      sql`char_length(${table.name}) between 1 and ${sql.raw(String(limits.themes.nameMaxChars))}`,
    ),
  ],
);

/**
 * Durable references from a theme snapshot to the media assets its
 * backdrops (and later fonts) use. New references are acquired before old
 * ones are released, inside the same transaction that holds the asset row
 * locks; deleting a snapshot releases its own references, never the
 * references held by pages that copied the theme (T08.01, D239).
 */
export const themeAssetReferences = pgTable(
  "theme_asset_references",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    themeSnapshotId: uuid("theme_snapshot_id")
      .notNull()
      .references(() => themeSnapshots.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("theme_asset_references_theme_asset_unique").on(
      table.themeSnapshotId,
      table.assetId,
    ),
    index("theme_asset_references_asset_idx").on(table.assetId),
    index("theme_asset_references_user_idx").on(table.userId),
  ],
);
