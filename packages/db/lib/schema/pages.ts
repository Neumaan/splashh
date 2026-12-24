import { limits } from "@saas/config/limits";
import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH } from "@saas/config/routes";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import {
  pageLifecycleStatus,
  pagePublicationStatus,
  pagePublicationStepKind,
  pagePublicationStepStatus,
} from "./enums";

const uuidv7Id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`);
const ownedPageId = () =>
  uuid("page_id")
    .notNull()
    .references(() => pages.id, { onDelete: "cascade" });
const ownedUserId = () =>
  uuid("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/**
 * Minimal creator page row introduced in Spec 4 (D191) so ACC-02 claims the
 * first slug atomically while preserving D7's 1:N user -> page model. Spec 6
 * (D234) adds the dashboard management title and the lifecycle status; draft
 * content lives outside Postgres (D231), while Spec 7's published snapshot is
 * the immutable revision referenced by `published_version_id` (T07.02).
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
    title: text("title"),
    status: pageLifecycleStatus("status").notNull().default("unpublished"),
    publishedVersionId: uuid("published_version_id").references(
      (): AnyPgColumn => pageRevisions.id,
    ),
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
    check(
      "pages_live_requires_published_at",
      sql`${table.status} <> 'live' or ${table.publishedAt} is not null`,
    ),
    check(
      "pages_live_requires_published_snapshot",
      sql`${table.status} <> 'live' or ${table.publishedVersionId} is not null`,
    ),
  ],
);

/**
 * Immutable published snapshots in submission order (T07.02, Spec 7). Drafts
 * remain in R2 (D231); only validated publish-complete documents land here.
 * A revision row is never edited or reused for another submission.
 */
export const pageRevisions = pgTable(
  "page_revisions",
  {
    id: uuidv7Id(),
    pageId: ownedPageId(),
    userId: ownedUserId(),
    revisionNumber: integer("revision_number").notNull(),
    document: jsonb("document").$type<unknown>().notNull(),
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("page_revisions_page_number_unique").on(
      table.pageId,
      table.revisionNumber,
    ),
    index("page_revisions_page_created_idx").on(table.pageId, table.createdAt),
    index("page_revisions_user_idx").on(table.userId),
    check("page_revisions_number_positive", sql`${table.revisionNumber} > 0`),
    check(
      "page_revisions_content_hash_present",
      sql`char_length(${table.contentHash}) > 0`,
    ),
  ],
);

/**
 * One publication operation per saved revision. Several queued revisions may
 * wait for the current attempt; a partial unique index allows at most one
 * publishing revision per page. State changes are fenced by the publication
 * row so a superseded revision can never update the live page again.
 */
export const pagePublications = pgTable(
  "page_publications",
  {
    id: uuidv7Id(),
    pageId: ownedPageId(),
    userId: ownedUserId(),
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => pageRevisions.id, { onDelete: "cascade" }),
    revisionNumber: integer("revision_number").notNull(),
    status: pagePublicationStatus("status").notNull().default("queued"),
    attemptStartedAt: timestamp("attempt_started_at", { withTimezone: true }),
    attemptDeadlineAt: timestamp("attempt_deadline_at", { withTimezone: true }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("page_publications_revision_unique").on(table.revisionId),
    uniqueIndex("page_publications_page_revision_unique").on(
      table.pageId,
      table.revisionNumber,
    ),
    uniqueIndex("page_publications_one_publishing")
      .on(table.pageId)
      .where(sql`${table.status} = 'publishing'`),
    index("page_publications_page_status_idx").on(table.pageId, table.status),
    index("page_publications_user_idx").on(table.userId),
    check(
      "page_publications_revision_number_positive",
      sql`${table.revisionNumber} > 0`,
    ),
    check(
      "page_publications_attempt_window_consistent",
      sql`(${table.attemptStartedAt} is null and ${table.attemptDeadlineAt} is null) or (${table.attemptStartedAt} is not null and ${table.attemptDeadlineAt} is not null and ${table.attemptDeadlineAt} >= ${table.attemptStartedAt})`,
    ),
    check(
      "page_publications_failure_reason_length",
      sql`${table.failureReason} is null or char_length(${table.failureReason}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
  ],
);

/**
 * Idempotent step state per publication operation (T07.02). Required steps
 * block publication confirmation; share-image and sitemap steps are async and
 * never block required publish steps. Completed steps survive retries.
 */
export const pagePublicationSteps = pgTable(
  "page_publication_steps",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    publicationId: uuid("publication_id")
      .notNull()
      .references(() => pagePublications.id, { onDelete: "cascade" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: pagePublicationStepKind("kind").notNull(),
    required: boolean("required").notNull(),
    status: pagePublicationStepStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("page_publication_steps_publication_kind_unique").on(
      table.publicationId,
      table.kind,
    ),
    index("page_publication_steps_page_kind_idx").on(table.pageId, table.kind),
    index("page_publication_steps_user_idx").on(table.userId),
    check(
      "page_publication_steps_attempts_nonnegative",
      sql`${table.attempts} >= 0`,
    ),
    check(
      "page_publication_steps_required_kind_consistent",
      sql`${table.required} = (${table.kind} in ('short_links', 'origin_activation', 'cache_purge'))`,
    ),
    check(
      "page_publication_steps_last_error_length",
      sql`${table.lastError} is null or char_length(${table.lastError}) <= ${sql.raw(String(limits.ops.errorMaxChars))}`,
    ),
  ],
);
