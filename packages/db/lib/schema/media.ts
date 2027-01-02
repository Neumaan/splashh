import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import {
  mediaAssetKind,
  mediaAssetStatus,
  mediaHoldReleaseMode,
  mediaHoldScopeKind,
  mediaReferenceKind,
} from "./enums";
import { pages } from "./pages";

/**
 * Owner-scoped image and font assets (T06.11, D228/D238/D239; fonts T08.03).
 * One upload is one asset; reserved bytes and count are written at init before
 * any upload access is issued, and only a verified, re-encoded object becomes
 * `ready`. A font asset additionally requires its licence acknowledgement at
 * reservation and records the sanitized rebuilt WOFF2 as its only deliverable
 * (the original upload is never public).
 */
export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    kind: mediaAssetKind("kind").notNull().default("image"),
    status: mediaAssetStatus("status").notNull().default("processing"),
    contentType: text("content_type"),
    byteLength: integer("byte_length").notNull(),
    width: integer("width"),
    height: integer("height"),
    failureReason: text("failure_reason"),
    suggestedAlt: text("suggested_alt").notNull().default(""),
    /** T08.03: the rebuilt sanitized WOFF2 deliverable; null unless a ready font. */
    sanitizedKey: text("sanitized_key"),
    sanitizedByteLength: integer("sanitized_byte_length"),
    /** T08.03: when the creator attested holding the rights to a font upload. */
    licenceAcknowledgedAt: timestamp("licence_acknowledged_at", {
      withTimezone: true,
    }),
    uploadKey: text("upload_key").notNull(),
    originalKey: text("original_key"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    deletionClaimedAt: timestamp("deletion_claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("media_assets_user_created_idx").on(
      table.userId,
      table.createdAt,
      table.id,
    ),
    index("media_assets_user_status_idx").on(table.userId, table.status),
    check("media_assets_byte_length_positive", sql`${table.byteLength} > 0`),
    check(
      "media_assets_dimensions_positive",
      sql`(${table.width} is null or ${table.width} > 0) and (${table.height} is null or ${table.height} > 0)`,
    ),
    check(
      "media_assets_sanitized_pair",
      sql`(${table.sanitizedKey} is null) = (${table.sanitizedByteLength} is null)`,
    ),
    check(
      "media_assets_sanitized_positive",
      sql`${table.sanitizedKey} is null or ${table.sanitizedByteLength} > 0`,
    ),
    check(
      "media_assets_font_licence_acknowledged",
      sql`${table.kind} <> 'font' or ${table.licenceAcknowledgedAt} is not null`,
    ),
  ],
);

/** Re-encoded WebP variants derived from one private original (D238). */
export const mediaAssetVariants = pgTable(
  "media_asset_variants",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    byteLength: integer("byte_length").notNull(),
    format: text("format").notNull().default("webp"),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("media_asset_variants_asset_width_unique").on(
      table.assetId,
      table.width,
    ),
    index("media_asset_variants_user_idx").on(table.userId),
    check(
      "media_variants_dimensions_positive",
      sql`${table.width} > 0 and ${table.height} > 0`,
    ),
    check("media_variants_byte_length_positive", sql`${table.byteLength} > 0`),
  ],
);

/**
 * Durable references from a page block to an asset. Draft and live placements
 * share one row per (page, block, kind); deleting an asset is blocked while any
 * row exists.
 */
export const mediaPlacements = pgTable(
  "media_placements",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    blockId: uuid("block_id").notNull(),
    kind: mediaReferenceKind("kind").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("media_placements_page_block_kind_unique").on(
      table.pageId,
      table.blockId,
      table.kind,
    ),
    index("media_placements_user_asset_idx").on(table.userId, table.assetId),
    index("media_placements_asset_idx").on(table.assetId),
  ],
);

/**
 * Durable working-copy / page holds (D239). Acquiring a hold is serialized
 * with a deletion claim on the asset row; release requires an explicit mode.
 */
export const mediaHolds = pgTable(
  "media_holds",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    scopeKind: mediaHoldScopeKind("scope_kind").notNull(),
    scopeId: text("scope_id").notNull(),
    /** D239: the page whose recovery this hold protects, released on deletion. */
    pageId: uuid("page_id").references(() => pages.id, {
      onDelete: "set null",
    }),
    acquiredAt: timestamp("acquired_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    releaseMode: mediaHoldReleaseMode("release_mode"),
  },
  (table) => [
    uniqueIndex("media_holds_active_unique")
      .on(table.assetId, table.scopeKind, table.scopeId)
      .where(sql`${table.releasedAt} is null`),
    index("media_holds_user_asset_idx").on(table.userId, table.assetId),
    index("media_holds_user_page_idx").on(table.userId, table.pageId),
    check(
      "media_holds_release_consistency",
      sql`(${table.releasedAt} is null and ${table.releaseMode} is null) or (${table.releasedAt} is not null and ${table.releaseMode} is not null)`,
    ),
  ],
);
