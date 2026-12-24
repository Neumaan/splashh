import { limits } from "@saas/config/limits";
import { shortLinkSourceCategories } from "@saas/config/short-links";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { linkSafetyStatus, shortLinkStatus } from "./enums";
import { pages } from "./pages";

const CODE_PATTERN = `^[0-9a-z]{${String(limits.shortLinks.codeLength)}}$`;
const SOURCE_VALUES = shortLinkSourceCategories
  .map((source) => `'${source}'`)
  .join(", ");

/**
 * Public short links (T07.03, confirmed Spec 7 design). One row per published
 * link block `(page_id, block_id)` holds the stable code and the live target.
 * Draft edits never touch this table; publish-time sync updates the target and
 * resets safety evidence when the exact destination changes. The code is
 * reserved permanently in `short_code_reservations`, which survives hard
 * deletion, while this identifying row cascades away with its page and user.
 */
export const shortLink = pgTable(
  "short_link",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    blockId: uuid("block_id").notNull(),
    code: text("code").notNull(),
    targetUrl: text("target_url").notNull(),
    status: shortLinkStatus("status").notNull().default("active"),
    safetyStatus: linkSafetyStatus("safety_status")
      .notNull()
      .default("unknown"),
    safetyCheckedUrl: text("safety_checked_url"),
    safetyCheckedAt: timestamp("safety_checked_at", { withTimezone: true }),
    safetyExpiresAt: timestamp("safety_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("short_link_code_unique").on(table.code),
    uniqueIndex("short_link_page_block_unique").on(table.pageId, table.blockId),
    index("short_link_user_id_idx").on(table.userId),
    index("short_link_page_id_idx").on(table.pageId),
    check(
      "short_link_code_format",
      sql`${table.code} ~ ${sql.raw(`'${CODE_PATTERN}'`)}`,
    ),
    check(
      "short_link_target_url_not_blank",
      sql`char_length(btrim(${table.targetUrl})) > 0`,
    ),
    check(
      "short_link_safety_evidence_consistent",
      sql`(${table.safetyStatus} = 'unknown' and ${table.safetyCheckedUrl} is null and ${table.safetyCheckedAt} is null and ${table.safetyExpiresAt} is null) or (${table.safetyStatus} = 'blocked' and ${table.safetyCheckedUrl} = ${table.targetUrl} and ${table.safetyCheckedAt} is not null and ${table.safetyExpiresAt} is null) or (${table.safetyStatus} = 'allow' and ${table.safetyCheckedUrl} = ${table.targetUrl} and ${table.safetyCheckedAt} is not null and ${table.safetyExpiresAt} is not null and ${table.safetyExpiresAt} > ${table.safetyCheckedAt})`,
    ),
  ],
);

/**
 * Additive click totals per link, UTC hour-start period and normalized source
 * category. Only issued eligible redirects reach this table through the
 * D112-D113 memory → Upstash → Postgres buffer.
 */
export const clickCount = pgTable(
  "click_count",
  {
    linkId: uuid("link_id")
      .notNull()
      .references(() => shortLink.id, { onDelete: "cascade" }),
    period: timestamp("period", { withTimezone: true }).notNull(),
    source: text("source").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [
    primaryKey({
      name: "click_count_pk",
      columns: [table.linkId, table.period, table.source],
    }),
    check("click_count_non_negative", sql`${table.count} >= 0`),
    check(
      "click_count_source_allowed",
      sql`${table.source} in (${sql.raw(SOURCE_VALUES)})`,
    ),
  ],
);

/**
 * Permanent non-identifying reservation namespace for issued codes (T07.03).
 * No owner, page, link, target or timestamp beyond issuance is stored, so hard
 * deletion leaves only this row and a retired code can never be reissued.
 */
export const shortCodeReservations = pgTable(
  "short_code_reservations",
  {
    code: text("code").primaryKey(),
    reservedAt: timestamp("reserved_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "short_code_reservations_code_format",
      sql`${table.code} ~ ${sql.raw(`'${CODE_PATTERN}'`)}`,
    ),
  ],
);
