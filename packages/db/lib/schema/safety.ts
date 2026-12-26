import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  boolean,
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
import { linkSafetyStatus, safetyAppealStatus, safetyFeedKind } from "./enums";
import { ownedPageColumns } from "./owned";

function lifecycleTimestamps() {
  return {
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  };
}

/**
 * Exact-destination safety verdicts scoped by owner and page (T07.05).
 * Draft and publish checks record `allow` (24-hour expiry) or `blocked`
 * (Postgres-generated UUIDv7 `flag_id`, never expires implicitly). Failed or
 * incomplete attempts update only `last_attempt_at` and `last_attempt_error`.
 * Cascades away on user/page hard deletion (D192).
 */
export const destinationSafetyVerdicts = pgTable(
  "destination_safety_verdicts",
  {
    ...ownedPageColumns(),
    targetUrl: text("target_url").notNull(),
    status: linkSafetyStatus("status").notNull().default("unknown"),
    flagId: uuid("flag_id"),
    reasonCode: text("reason_code"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    observedUrls: jsonb("observed_urls")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastAttemptError: text("last_attempt_error"),
    ...lifecycleTimestamps(),
  },
  (table) => [
    uniqueIndex("destination_safety_verdicts_page_target_unique").on(
      table.pageId,
      table.targetUrl,
    ),
    index("destination_safety_verdicts_user_id_idx").on(table.userId),
    index("destination_safety_verdicts_page_id_idx").on(table.pageId),
    index("destination_safety_verdicts_status_expires_idx").on(
      table.status,
      table.expiresAt,
    ),
    check(
      "destination_safety_verdicts_target_url_valid",
      sql`char_length(btrim(${table.targetUrl})) > 0 and char_length(${table.targetUrl}) <= ${sql.raw(String(limits.content.destinationChars))}`,
    ),
    check(
      "destination_safety_verdicts_evidence_consistent",
      sql`(${table.status} = 'unknown' and ${table.flagId} is null and ${table.checkedAt} is null and ${table.expiresAt} is null) or (${table.status} = 'blocked' and ${table.flagId} is not null and ${table.reasonCode} is not null and char_length(btrim(${table.reasonCode})) > 0 and ${table.checkedAt} is not null and ${table.expiresAt} is null) or (${table.status} = 'allow' and ${table.flagId} is null and ${table.reasonCode} is null and ${table.checkedAt} is not null and ${table.expiresAt} is not null and ${table.expiresAt} > ${table.checkedAt})`,
    ),
    check(
      "destination_safety_verdicts_reason_code_length",
      sql`${table.reasonCode} is null or char_length(${table.reasonCode}) <= ${sql.raw(String(limits.safety.reasonCodeMaxChars))}`,
    ),
    check(
      "destination_safety_verdicts_last_attempt_error_length",
      sql`${table.lastAttemptError} is null or char_length(${table.lastAttemptError}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
  ],
);

/**
 * False-positive appeals queued for T15.04 admin moderation (T07.05). Each
 * appeal binds to one exact `(page_id, flag_id, target_url)` and stays blocked
 * until authorized audited resolution plus a fresh passing check. Cascades
 * away on user/page deletion (D192).
 */
export const linkSafetyAppeals = pgTable(
  "link_safety_appeals",
  {
    ...ownedPageColumns(),
    verdictId: uuid("verdict_id")
      .notNull()
      .references(() => destinationSafetyVerdicts.id, { onDelete: "cascade" }),
    blockId: uuid("block_id"),
    targetUrl: text("target_url").notNull(),
    flagId: uuid("flag_id").notNull(),
    flagReasonCode: text("flag_reason_code").notNull(),
    creatorNote: text("creator_note").notNull(),
    status: safetyAppealStatus("status").notNull().default("pending"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    decisionReason: text("decision_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("link_safety_appeals_one_pending_per_flag")
      .on(table.pageId, table.flagId)
      .where(sql`${table.status} = 'pending'`),
    index("link_safety_appeals_user_id_idx").on(table.userId),
    index("link_safety_appeals_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    check(
      "link_safety_appeals_target_url_valid",
      sql`char_length(btrim(${table.targetUrl})) > 0 and char_length(${table.targetUrl}) <= ${sql.raw(String(limits.content.destinationChars))}`,
    ),
    check(
      "link_safety_appeals_flag_reason_valid",
      sql`char_length(btrim(${table.flagReasonCode})) > 0 and char_length(${table.flagReasonCode}) <= ${sql.raw(String(limits.safety.reasonCodeMaxChars))}`,
    ),
    check(
      "link_safety_appeals_creator_note_valid",
      sql`char_length(btrim(${table.creatorNote})) > 0 and char_length(${table.creatorNote}) <= ${sql.raw(String(limits.safety.appealNoteMaxChars))}`,
    ),
    check(
      "link_safety_appeals_resolution_consistent",
      sql`(${table.status} = 'pending' and ${table.reviewedByUserId} is null and ${table.reviewedAt} is null and ${table.decisionReason} is null) or (${table.status} in ('approved', 'rejected') and ${table.reviewedByUserId} is not null and ${table.reviewedAt} is not null and ${table.decisionReason} is not null and char_length(btrim(${table.decisionReason})) > 0 and char_length(${table.decisionReason}) <= ${sql.raw(String(limits.safety.appealDecisionReasonMaxChars))})`,
    ),
  ],
);

/**
 * Sync and freshness state for primary local threat lists and the supplemental
 * blocklist feed (T07.05). `last_verified_at` advances on verified unchanged
 * responses as well as changed diffs; `degraded` marks supplemental feeds past
 * the 24-hour verification window.
 */
export const safetyFeedState = pgTable(
  "safety_feed_state",
  {
    feedKey: text("feed_key").primaryKey(),
    kind: safetyFeedKind("kind").notNull(),
    versionToken: text("version_token"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastError: text("last_error"),
    degraded: boolean("degraded").notNull().default(false),
    degradedAlertedAt: timestamp("degraded_alerted_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "safety_feed_state_key_not_blank",
      sql`char_length(btrim(${table.feedKey})) > 0`,
    ),
    check(
      "safety_feed_state_last_error_length",
      sql`${table.lastError} is null or char_length(${table.lastError}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
    check(
      "safety_feed_state_valid_window",
      sql`${table.validUntil} is null or ${table.lastVerifiedAt} is null or ${table.validUntil} >= ${table.lastVerifiedAt}`,
    ),
  ],
);

/**
 * Installed threat-list hash prefixes (primary local Update lists) and
 * supplemental blocklist match keys (T07.05).
 */
export const safetyFeedEntries = pgTable(
  "safety_feed_entries",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    feedKey: text("feed_key")
      .notNull()
      .references(() => safetyFeedState.feedKey, { onDelete: "cascade" }),
    entryKey: text("entry_key").notNull(),
    threatType: text("threat_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("safety_feed_entries_feed_entry_unique").on(
      table.feedKey,
      table.entryKey,
    ),
    index("safety_feed_entries_entry_key_idx").on(table.entryKey),
    check(
      "safety_feed_entries_entry_key_not_blank",
      sql`char_length(btrim(${table.entryKey})) > 0`,
    ),
    check(
      "safety_feed_entries_threat_type_valid",
      sql`char_length(btrim(${table.threatType})) > 0 and char_length(${table.threatType}) <= ${sql.raw(String(limits.safety.reasonCodeMaxChars))}`,
    ),
  ],
);
