import { limits } from "@saas/config/limits";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import {
  abuseReportCaseStatus,
  abuseReportCategory,
  abuseReportDecision,
  abuseReportOutcome,
  abuseReportRevisionStatus,
  abuseReportSubmissionKind,
  abuseReportTargetKind,
} from "./enums";
import { user } from "./auth";
import { pages, pageRevisions } from "./pages";

const uuidv7Id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`);
const reasonMax = sql.raw(String(limits.abuseReports.reasonMaxChars));
const detailsMax = sql.raw(String(limits.abuseReports.detailsMaxChars));
const contactMax = sql.raw(String(limits.auth.emailMaxChars));
const destinationMax = sql.raw(
  String(limits.abuseReports.reportedDestinationMaxChars),
);
const targetIdMax = sql.raw(String(limits.abuseReports.targetIdMaxChars));

/**
 * Visitor report cases (Spec 7, T07.06). A case groups one or more anonymous
 * submissions about the same page/target. Only operator decisions can resolve,
 * merge or suspend; volume alone never triggers enforcement. Identifying links
 * are nullable so D192 erasure and deadline scrubbing can keep anonymized case
 * status, category and non-identifying totals without retaining the target.
 */
export const abuseCases = pgTable(
  "abuse_cases",
  {
    id: uuidv7Id(),
    pageId: uuid("page_id").references(() => pages.id, {
      onDelete: "set null",
    }),
    ownerUserId: uuid("owner_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    targetKind: abuseReportTargetKind("target_kind").notNull().default("page"),
    targetId: text("target_id"),
    status: abuseReportCaseStatus("status").notNull().default("open"),
    outcome: abuseReportOutcome("outcome"),
    firstSubmissionAt: timestamp("first_submission_at", {
      withTimezone: true,
    }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedByUserId: uuid("resolved_by_user_id"),
    resolutionReason: text("resolution_reason"),
    mergedIntoCaseId: uuid("merged_into_case_id").references(
      (): AnyPgColumn => abuseCases.id,
      { onDelete: "set null" },
    ),
    erasedAt: timestamp("erased_at", { withTimezone: true }),
    /** Set when every submission in the case reached its retention deadline. */
    scrubbedAt: timestamp("scrubbed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("abuse_cases_page_idx").on(table.pageId),
    index("abuse_cases_owner_idx").on(table.ownerUserId),
    index("abuse_cases_status_idx").on(table.status),
    index("abuse_cases_first_submission_idx").on(table.firstSubmissionAt),
    check(
      "abuse_cases_target_consistency",
      sql`(${table.targetKind} = 'page' and ${table.targetId} is null) or (${table.targetKind} <> 'page' and ${table.targetId} is not null and char_length(${table.targetId}) > 0) or (${table.erasedAt} is not null) or (${table.scrubbedAt} is not null)`,
    ),
    check(
      "abuse_cases_target_id_length",
      sql`${table.targetId} is null or char_length(${table.targetId}) <= ${targetIdMax}`,
    ),
    check(
      "abuse_cases_resolution_consistent",
      sql`(${table.status} = 'open' and ${table.resolvedAt} is null and ${table.outcome} is null) or (${table.status} = 'resolved' and ${table.resolvedAt} is not null and ${table.outcome} is not null) or (${table.status} = 'merged' and ${table.mergedIntoCaseId} is not null)`,
    ),
    check(
      "abuse_cases_resolution_reason_length",
      sql`${table.resolutionReason} is null or char_length(${table.resolutionReason}) between 1 and ${reasonMax}`,
    ),
  ],
);

/**
 * Individual anonymous visitor submissions. Each submission carries its own
 * token/follow-up hashes, revision reference and deadline. Rows are scrubbed
 * in place instead of deleted so case/aggregate history stays intact; the only
 * plaintext copy of the follow-up reference is the acknowledgement returned to
 * the visitor (the database stores hashes only).
 */
export const abuseReports = pgTable(
  "abuse_reports",
  {
    id: uuidv7Id(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => abuseCases.id, { onDelete: "restrict" }),
    pageId: uuid("page_id").references(() => pages.id, {
      onDelete: "set null",
    }),
    ownerUserId: uuid("owner_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    revisionId: uuid("revision_id").references(() => pageRevisions.id, {
      onDelete: "set null",
    }),
    revisionNumber: integer("revision_number"),
    revisionStatus: abuseReportRevisionStatus("revision_status")
      .notNull()
      .default("verified"),
    targetKind: abuseReportTargetKind("target_kind").notNull().default("page"),
    targetId: text("target_id"),
    category: abuseReportCategory("category").notNull(),
    details: text("details"),
    reporterContact: text("reporter_contact"),
    submissionTokenHash: text("submission_token_hash"),
    followUpReferenceHash: text("follow_up_reference_hash"),
    followUpForReportId: uuid("follow_up_for_report_id").references(
      (): AnyPgColumn => abuseReports.id,
      { onDelete: "set null" },
    ),
    reportedDestination: text("reported_destination"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    scrubbedAt: timestamp("scrubbed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("abuse_reports_submission_token_unique").on(
      table.submissionTokenHash,
    ),
    uniqueIndex("abuse_reports_follow_up_reference_unique").on(
      table.followUpReferenceHash,
    ),
    index("abuse_reports_case_idx").on(table.caseId),
    index("abuse_reports_page_idx").on(table.pageId),
    index("abuse_reports_owner_idx").on(table.ownerUserId),
    index("abuse_reports_expires_idx").on(table.expiresAt),
    index("abuse_reports_received_idx").on(table.receivedAt),
    check(
      "abuse_reports_target_consistency",
      sql`(${table.targetKind} = 'page' and ${table.targetId} is null) or (${table.targetKind} <> 'page' and ${table.targetId} is not null and char_length(${table.targetId}) > 0) or (${table.scrubbedAt} is not null)`,
    ),
    check(
      "abuse_reports_target_id_length",
      sql`${table.targetId} is null or char_length(${table.targetId}) <= ${targetIdMax}`,
    ),
    check(
      "abuse_reports_details_length",
      sql`${table.details} is null or char_length(${table.details}) <= ${detailsMax}`,
    ),
    check(
      "abuse_reports_contact_length",
      sql`${table.reporterContact} is null or char_length(${table.reporterContact}) <= ${contactMax}`,
    ),
    check(
      "abuse_reports_reported_destination_length",
      sql`${table.reportedDestination} is null or char_length(${table.reportedDestination}) <= ${destinationMax}`,
    ),
    check(
      "abuse_reports_expiry_after_receipt",
      sql`${table.expiresAt} >= ${table.receivedAt}`,
    ),
    check(
      "abuse_reports_revision_number_positive",
      sql`${table.revisionNumber} is null or ${table.revisionNumber} > 0`,
    ),
    check(
      "abuse_reports_hashes_before_scrub",
      sql`${table.scrubbedAt} is not null or (${table.submissionTokenHash} is not null and ${table.followUpReferenceHash} is not null)`,
    ),
  ],
);

/**
 * Minimal operator audit records: actor, time, decision and bounded reason.
 * Never copies report text, contact, revision content, destination or target
 * identifiers. D192 erasure clears `case_id` while preserving the non-
 * identifying decision history.
 */
export const abuseReportDecisions = pgTable(
  "abuse_report_decisions",
  {
    id: uuidv7Id(),
    caseId: uuid("case_id").references(() => abuseCases.id, {
      onDelete: "set null",
    }),
    actorUserId: uuid("actor_user_id"),
    decision: abuseReportDecision("decision").notNull(),
    reason: text("reason").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("abuse_report_decisions_case_idx").on(table.caseId),
    index("abuse_report_decisions_decided_idx").on(table.decidedAt),
    check(
      "abuse_report_decisions_reason_length",
      sql`char_length(${table.reason}) between 1 and ${reasonMax}`,
    ),
  ],
);

/**
 * Non-identifying daily operational totals. No page, reporter, revision, URL,
 * case or report id lives here, so totals survive deadline scrubbing and D192.
 */
export const abuseReportTotals = pgTable(
  "abuse_report_totals",
  {
    day: date("day").notNull(),
    category: abuseReportCategory("category").notNull(),
    targetKind: abuseReportTargetKind("target_kind").notNull(),
    submissionKind: abuseReportSubmissionKind("submission_kind").notNull(),
    submitted: integer("submitted").notNull().default(0),
    resolved: integer("resolved").notNull().default(0),
  },
  (table) => [
    primaryKey({
      name: "abuse_report_totals_pk",
      columns: [
        table.day,
        table.category,
        table.targetKind,
        table.submissionKind,
      ],
    }),
    check(
      "abuse_report_totals_non_negative",
      sql`${table.submitted} >= 0 and ${table.resolved} >= 0`,
    ),
  ],
);

/**
 * Effective page suspension (Spec 7, T07.06): public reads and short-link
 * redirects deny while an active (unlifted) row exists. Keeping suspension as
 * its own record preserves publication history and allows an operator lift.
 */
export const pageSuspensions = pgTable(
  "page_suspensions",
  {
    id: uuidv7Id(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    suspendedByUserId: uuid("suspended_by_user_id"),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
    liftedByUserId: uuid("lifted_by_user_id"),
  },
  (table) => [
    index("page_suspensions_page_idx").on(table.pageId),
    uniqueIndex("page_suspensions_one_active_per_page")
      .on(table.pageId)
      .where(sql`${table.liftedAt} is null`),
    check(
      "page_suspensions_reason_length",
      sql`char_length(${table.reason}) between 1 and ${reasonMax}`,
    ),
  ],
);
