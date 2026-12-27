import { limits } from "@saas/config/limits";
import { AppError } from "@saas/errors";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";
import { addDays } from "./dates";
import {
  livePublishedPageFilter,
  livePublishedRevisionJoin,
} from "./live-pages";

type Db = NodePgDatabase<typeof schema>;
export type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | DbTx;

export type AbuseReportCategory =
  (typeof schema.abuseReportCategory.enumValues)[number];
export type AbuseReportTargetKind =
  (typeof schema.abuseReportTargetKind.enumValues)[number];
export type AbuseReportRevisionStatus =
  (typeof schema.abuseReportRevisionStatus.enumValues)[number];
export type AbuseReportCaseStatus =
  (typeof schema.abuseReportCaseStatus.enumValues)[number];
export type AbuseReportOutcome =
  (typeof schema.abuseReportOutcome.enumValues)[number];
export type AbuseReportDecision =
  (typeof schema.abuseReportDecision.enumValues)[number];

export interface ReportablePageContext {
  readonly pageId: string;
  readonly userId: string;
  readonly slug: string;
  readonly publishedRevisionId: string;
  readonly publishedRevisionNumber: number;
  readonly publishedAt: Date;
  readonly document: unknown;
  readonly creatorDeletionDeadline: Date | null;
}

export interface PublishedRevisionContext {
  readonly revisionId: string;
  readonly revisionNumber: number;
  readonly document: unknown;
}

export interface AbuseSubmissionInput {
  readonly pageId: string;
  readonly ownerUserId: string;
  readonly targetKind: AbuseReportTargetKind;
  readonly targetId: string | null;
  readonly category: AbuseReportCategory;
  readonly details?: string | undefined;
  readonly reporterContact?: string | undefined;
  readonly submissionTokenHash: string;
  readonly followUpReferenceHash: string;
  readonly providedFollowUpReferenceHash?: string | undefined;
  readonly revisionId?: string | null | undefined;
  readonly revisionNumber?: number | null | undefined;
  readonly revisionStatus: AbuseReportRevisionStatus;
  readonly reportedDestination?: string | undefined;
  readonly creatorDeletionDeadline?: Date | null | undefined;
  readonly now: Date;
}

export interface AbuseSubmissionAckRecord {
  readonly reportId: string;
  readonly caseId: string;
  readonly revisionStatus: AbuseReportRevisionStatus;
  readonly expiresAt: Date;
}

export type SubmitAbuseReportResult =
  | ({ readonly kind: "created" } & AbuseSubmissionAckRecord)
  | ({ readonly kind: "existing" } & AbuseSubmissionAckRecord);

export interface ModerationSubmissionRecord {
  readonly id: string;
  readonly caseId: string;
  readonly category: AbuseReportCategory;
  readonly targetKind: AbuseReportTargetKind;
  readonly targetId: string | null;
  readonly revisionStatus: AbuseReportRevisionStatus;
  readonly revisionNumber: number | null;
  readonly details: string | null;
  readonly reporterContact: string | null;
  readonly reportedDestination: string | null;
  readonly followUpForReportId: string | null;
  readonly receivedAt: Date;
  readonly expiresAt: Date;
  readonly resolvedAt: Date | null;
  readonly scrubbedAt: Date | null;
}

export interface ModerationDecisionRecord {
  readonly id: string;
  readonly caseId: string | null;
  readonly actorUserId: string | null;
  readonly decision: AbuseReportDecision;
  readonly reason: string;
  readonly decidedAt: Date;
}

export interface ModerationCaseRecord {
  readonly id: string;
  readonly pageId: string | null;
  readonly pageSlug: string | null;
  readonly ownerUserId: string | null;
  readonly targetKind: AbuseReportTargetKind;
  readonly targetId: string | null;
  readonly status: AbuseReportCaseStatus;
  readonly outcome: AbuseReportOutcome | null;
  readonly firstSubmissionAt: Date;
  readonly resolvedAt: Date | null;
  readonly resolvedByUserId: string | null;
  readonly resolutionReason: string | null;
  readonly mergedIntoCaseId: string | null;
  readonly mergedCaseIds: readonly string[];
  readonly erasedAt: Date | null;
  readonly submissions: readonly ModerationSubmissionRecord[];
  readonly decisions: readonly ModerationDecisionRecord[];
}

export interface ResolveAbuseCaseResult {
  readonly caseId: string;
  readonly outcome: AbuseReportOutcome;
  readonly resolvedAt: Date;
  readonly pageId: string | null;
  readonly pageSlug: string | null;
  readonly disabledLinkCount: number;
  readonly pageSuspended: boolean;
}

export interface MergeAbuseCasesResult {
  readonly merged: true;
  readonly movedCount: number;
}

const MS_PER_HOUR = 3_600_000;
const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

/** Identifying report fields cleared on deadline expiry and D192 erasure. */
const CLEARED_REPORT_FIELDS = {
  pageId: null,
  ownerUserId: null,
  revisionId: null,
  revisionNumber: null,
  revisionStatus: "unknown",
  targetId: null,
  details: null,
  reporterContact: null,
  submissionTokenHash: null,
  followUpReferenceHash: null,
  followUpForReportId: null,
  reportedDestination: null,
} as const;

/** Identifying case metadata cleared when its reports are scrubbed. */
const CLEARED_CASE_FIELDS = {
  pageId: null,
  ownerUserId: null,
  targetId: null,
} as const;

interface ReportablePageRow {
  readonly pageId: string;
  readonly userId: string;
  readonly slug: string;
  readonly publishedRevisionId: string | null;
  readonly publishedAt: Date | null;
  readonly revisionNumber: number;
  readonly document: unknown;
  readonly deletionScheduledFor: Date | null;
}

interface LockedAbuseCase {
  readonly id: string;
  readonly pageId: string | null;
  readonly targetKind: AbuseReportTargetKind;
  readonly targetId: string | null;
  readonly status: AbuseReportCaseStatus;
  readonly erasedAt: Date | null;
}

interface ResolutionSubmission {
  readonly category: AbuseReportCategory;
  readonly targetKind: AbuseReportTargetKind;
  readonly followUpForReportId: string | null;
  readonly resolvedAt: Date | null;
}

interface DecisionInput {
  readonly caseId: string | null;
  readonly actorUserId: string | null;
  readonly decision: AbuseReportDecision;
  readonly reason: string;
  readonly now: Date;
}

function receiptExpiry(
  now: Date,
  creatorDeletionDeadline: Date | null | undefined,
): Date {
  const retention = addDays(now, limits.abuseReports.retentionReceiptDays);
  if (
    creatorDeletionDeadline !== null &&
    creatorDeletionDeadline !== undefined &&
    creatorDeletionDeadline.getTime() < retention.getTime()
  ) {
    return creatorDeletionDeadline;
  }
  return retention;
}

function dayKey(now: Date): string {
  return now.toISOString().slice(0, ISO_DATE_LENGTH);
}

function targetMatches(targetId: string | null): SQL | undefined {
  return targetId === null
    ? isNull(schema.abuseReports.targetId)
    : eq(schema.abuseReports.targetId, targetId);
}

async function findExistingSubmission(
  db: Executor,
  submissionTokenHash: string,
): Promise<AbuseSubmissionAckRecord | undefined> {
  const [row] = await db
    .select({
      reportId: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
      revisionStatus: schema.abuseReports.revisionStatus,
      expiresAt: schema.abuseReports.expiresAt,
    })
    .from(schema.abuseReports)
    .where(eq(schema.abuseReports.submissionTokenHash, submissionTokenHash))
    .limit(1);
  return row;
}

export async function findAbuseReportBySubmissionTokenHash(
  db: Db,
  submissionTokenHash: string,
): Promise<AbuseSubmissionAckRecord | undefined> {
  return findExistingSubmission(db, submissionTokenHash);
}

function toReportablePageContext(
  row: ReportablePageRow | undefined,
): ReportablePageContext | undefined {
  if (
    row === undefined ||
    row.publishedRevisionId === null ||
    row.publishedAt === null ||
    !(row.publishedAt instanceof Date)
  ) {
    return undefined;
  }
  return {
    pageId: row.pageId,
    userId: row.userId,
    slug: row.slug,
    publishedRevisionId: row.publishedRevisionId,
    publishedRevisionNumber: row.revisionNumber,
    publishedAt: row.publishedAt,
    document: row.document,
    creatorDeletionDeadline:
      row.deletionScheduledFor instanceof Date
        ? row.deletionScheduledFor
        : null,
  };
}

export async function findReportablePageBySlug(
  db: Db,
  slug: string,
): Promise<ReportablePageContext | undefined> {
  const [row] = await db
    .select({
      pageId: schema.pages.id,
      userId: schema.pages.userId,
      slug: schema.pages.slug,
      publishedRevisionId: schema.pages.publishedVersionId,
      publishedAt: schema.pages.publishedAt,
      revisionNumber: schema.pageRevisions.revisionNumber,
      document: schema.pageRevisions.document,
      deletionScheduledFor: schema.user.deletionScheduledFor,
    })
    .from(schema.pages)
    .innerJoin(schema.pageRevisions, livePublishedRevisionJoin())
    .innerJoin(schema.user, eq(schema.pages.userId, schema.user.id))
    .where(and(eq(schema.pages.slug, slug), livePublishedPageFilter(db)))
    .limit(1);
  return toReportablePageContext(row);
}

export async function findPublishedRevisionForReport(
  db: Db,
  pageId: string,
  revisionId: string,
): Promise<PublishedRevisionContext | undefined> {
  const [row] = await db
    .select({
      revisionId: schema.pageRevisions.id,
      revisionNumber: schema.pageRevisions.revisionNumber,
      document: schema.pageRevisions.document,
    })
    .from(schema.pageRevisions)
    .innerJoin(
      schema.pagePublications,
      and(
        eq(schema.pagePublications.revisionId, schema.pageRevisions.id),
        eq(schema.pagePublications.pageId, schema.pageRevisions.pageId),
      ),
    )
    .where(
      and(
        eq(schema.pageRevisions.pageId, pageId),
        eq(schema.pageRevisions.id, revisionId),
        eq(schema.pagePublications.status, "published"),
      ),
    )
    .limit(1);
  return row;
}

interface CaseRootWalk {
  readonly rootId: string;
  readonly rootStatus: AbuseReportCaseStatus;
  readonly rootErasedAt: Date | null;
  readonly earliestFirstSubmissionMs: number;
}

async function readCaseRowForRoot(tx: DbTx, caseId: string) {
  const [row] = await tx
    .select({
      id: schema.abuseCases.id,
      mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
      status: schema.abuseCases.status,
      erasedAt: schema.abuseCases.erasedAt,
      firstSubmissionAt: schema.abuseCases.firstSubmissionAt,
    })
    .from(schema.abuseCases)
    .where(eq(schema.abuseCases.id, caseId))
    .limit(1)
    .for("share");
  return row;
}

async function findCaseRoot(
  tx: DbTx,
  caseId: string,
  seen: ReadonlySet<string>,
): Promise<CaseRootWalk | undefined> {
  if (seen.has(caseId)) {
    return undefined;
  }
  const row = await readCaseRowForRoot(tx, caseId);
  if (row === undefined) {
    return undefined;
  }
  if (row.mergedIntoCaseId === null) {
    return {
      rootId: row.id,
      rootStatus: row.status,
      rootErasedAt: row.erasedAt,
      earliestFirstSubmissionMs: row.firstSubmissionAt.getTime(),
    };
  }
  const parent = await findCaseRoot(
    tx,
    row.mergedIntoCaseId,
    new Set([...seen, caseId]),
  );
  if (parent === undefined) {
    return undefined;
  }
  return {
    ...parent,
    earliestFirstSubmissionMs: Math.min(
      parent.earliestFirstSubmissionMs,
      row.firstSubmissionAt.getTime(),
    ),
  };
}

async function findFollowUpRoot(
  tx: DbTx,
  input: AbuseSubmissionInput,
): Promise<
  | {
      readonly reportId: string;
      readonly caseId: string;
    }
  | undefined
> {
  if (input.providedFollowUpReferenceHash === undefined) {
    return undefined;
  }
  const candidates = await tx
    .select({
      reportId: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
    })
    .from(schema.abuseReports)
    .where(
      and(
        eq(
          schema.abuseReports.followUpReferenceHash,
          input.providedFollowUpReferenceHash,
        ),
        eq(schema.abuseReports.pageId, input.pageId),
        eq(schema.abuseReports.targetKind, input.targetKind),
        targetMatches(input.targetId),
        isNull(schema.abuseReports.scrubbedAt),
        sql`${schema.abuseReports.expiresAt} > ${input.now}`,
      ),
    )
    .orderBy(asc(schema.abuseReports.receivedAt));
  const windowMs = limits.abuseReports.followUpWindowHours * MS_PER_HOUR;
  const nowMs = input.now.getTime();
  for (const candidate of candidates) {
    const root = await findCaseRoot(tx, candidate.caseId, new Set());
    if (
      root === undefined ||
      root.rootStatus !== "open" ||
      root.rootErasedAt !== null ||
      !Number.isFinite(root.earliestFirstSubmissionMs)
    ) {
      continue;
    }
    const earliestMs = root.earliestFirstSubmissionMs;
    if (nowMs >= earliestMs && nowMs - earliestMs <= windowMs) {
      return { reportId: candidate.reportId, caseId: root.rootId };
    }
  }
  return undefined;
}

async function incrementTotals(
  tx: DbTx,
  input: {
    readonly now: Date;
    readonly category: AbuseReportCategory;
    readonly targetKind: AbuseReportTargetKind;
    readonly submissionKind: "report" | "follow_up";
    readonly submitted?: number | undefined;
    readonly resolved?: number | undefined;
  },
): Promise<void> {
  const submitted = input.submitted ?? 0;
  const resolved = input.resolved ?? 0;
  await tx
    .insert(schema.abuseReportTotals)
    .values({
      day: dayKey(input.now),
      category: input.category,
      targetKind: input.targetKind,
      submissionKind: input.submissionKind,
      submitted,
      resolved,
    })
    .onConflictDoUpdate({
      target: [
        schema.abuseReportTotals.day,
        schema.abuseReportTotals.category,
        schema.abuseReportTotals.targetKind,
        schema.abuseReportTotals.submissionKind,
      ],
      set: {
        submitted: sql`${schema.abuseReportTotals.submitted} + ${submitted}`,
        resolved: sql`${schema.abuseReportTotals.resolved} + ${resolved}`,
      },
    });
}

interface SubmissionGrouping {
  readonly caseId: string;
  readonly followUpForReportId: string | null;
  readonly submissionKind: "report" | "follow_up";
}

async function resolveSubmissionGrouping(
  tx: DbTx,
  input: AbuseSubmissionInput,
  root: { readonly reportId: string; readonly caseId: string } | undefined,
): Promise<SubmissionGrouping> {
  if (root !== undefined) {
    return {
      caseId: root.caseId,
      followUpForReportId: root.reportId,
      submissionKind: "follow_up",
    };
  }
  const [createdCase] = await tx
    .insert(schema.abuseCases)
    .values({
      pageId: input.pageId,
      ownerUserId: input.ownerUserId,
      targetKind: input.targetKind,
      targetId: input.targetId,
      status: "open",
      firstSubmissionAt: input.now,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning({ id: schema.abuseCases.id });
  if (createdCase === undefined) {
    throw new Error("Expected abuse_cases insert to return row");
  }
  return {
    caseId: createdCase.id,
    followUpForReportId: null,
    submissionKind: "report",
  };
}

async function insertSubmissionRow(
  tx: DbTx,
  input: AbuseSubmissionInput,
  grouping: SubmissionGrouping,
  expiresAt: Date,
): Promise<AbuseSubmissionAckRecord> {
  const now = input.now;
  const [created] = await tx
    .insert(schema.abuseReports)
    .values({
      caseId: grouping.caseId,
      pageId: input.pageId,
      ownerUserId: input.ownerUserId,
      revisionId: input.revisionId ?? null,
      revisionNumber: input.revisionNumber ?? null,
      revisionStatus: input.revisionStatus,
      targetKind: input.targetKind,
      targetId: input.targetId,
      category: input.category,
      details: input.details ?? null,
      reporterContact: input.reporterContact ?? null,
      submissionTokenHash: input.submissionTokenHash,
      followUpReferenceHash: input.followUpReferenceHash,
      followUpForReportId: grouping.followUpForReportId,
      reportedDestination: input.reportedDestination ?? null,
      receivedAt: now,
      expiresAt,
      createdAt: now,
    })
    .returning({
      id: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
      revisionStatus: schema.abuseReports.revisionStatus,
    });
  if (created === undefined) {
    throw new Error("Expected abuse_reports insert to return row");
  }
  return {
    reportId: created.id,
    caseId: created.caseId,
    revisionStatus: created.revisionStatus,
    expiresAt,
  };
}

export async function submitAbuseReport(
  db: Db,
  input: AbuseSubmissionInput,
): Promise<SubmitAbuseReportResult> {
  return db.transaction(async (tx) => {
    // Serialize concurrent retries of the same submission token so only one
    // attempt creates a case/report row and increments operational totals.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${input.submissionTokenHash}))`,
    );
    const existing = await findExistingSubmission(
      tx,
      input.submissionTokenHash,
    );
    if (existing !== undefined) {
      return { kind: "existing", ...existing } as const;
    }
    const root = await findFollowUpRoot(tx, input);
    const grouping = await resolveSubmissionGrouping(tx, input, root);
    const expiresAt = receiptExpiry(input.now, input.creatorDeletionDeadline);
    const ack = await insertSubmissionRow(tx, input, grouping, expiresAt);
    await incrementTotals(tx, {
      now: input.now,
      category: input.category,
      targetKind: input.targetKind,
      submissionKind: grouping.submissionKind,
      submitted: 1,
    });
    return { kind: "created", ...ack } as const;
  });
}

function resolveRootCaseId(
  startId: string,
  byId: ReadonlyMap<
    string,
    { readonly id: string; readonly mergedIntoCaseId: string | null }
  >,
): string {
  let current = byId.get(startId);
  const seen = new Set<string>();
  while (
    current !== undefined &&
    current.mergedIntoCaseId !== null &&
    !seen.has(current.id)
  ) {
    seen.add(current.id);
    const next = byId.get(current.mergedIntoCaseId);
    if (next === undefined) {
      break;
    }
    current = next;
  }
  return current?.id ?? startId;
}

async function selectModerationCaseRows(db: Db) {
  return db
    .select({
      id: schema.abuseCases.id,
      pageId: schema.abuseCases.pageId,
      pageSlug: schema.pages.slug,
      ownerUserId: schema.abuseCases.ownerUserId,
      targetKind: schema.abuseCases.targetKind,
      targetId: schema.abuseCases.targetId,
      status: schema.abuseCases.status,
      outcome: schema.abuseCases.outcome,
      firstSubmissionAt: schema.abuseCases.firstSubmissionAt,
      resolvedAt: schema.abuseCases.resolvedAt,
      resolvedByUserId: schema.abuseCases.resolvedByUserId,
      resolutionReason: schema.abuseCases.resolutionReason,
      mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
      erasedAt: schema.abuseCases.erasedAt,
    })
    .from(schema.abuseCases)
    .leftJoin(schema.pages, eq(schema.abuseCases.pageId, schema.pages.id))
    .orderBy(desc(schema.abuseCases.firstSubmissionAt));
}

type ModerationCaseRow = Awaited<
  ReturnType<typeof selectModerationCaseRows>
>[number];

async function selectModerationSubmissionRows(
  db: Db,
  caseIds: readonly string[],
) {
  return db
    .select({
      id: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
      category: schema.abuseReports.category,
      targetKind: schema.abuseReports.targetKind,
      targetId: schema.abuseReports.targetId,
      revisionStatus: schema.abuseReports.revisionStatus,
      revisionNumber: schema.abuseReports.revisionNumber,
      details: schema.abuseReports.details,
      reporterContact: schema.abuseReports.reporterContact,
      reportedDestination: schema.abuseReports.reportedDestination,
      followUpForReportId: schema.abuseReports.followUpForReportId,
      receivedAt: schema.abuseReports.receivedAt,
      expiresAt: schema.abuseReports.expiresAt,
      resolvedAt: schema.abuseReports.resolvedAt,
      scrubbedAt: schema.abuseReports.scrubbedAt,
    })
    .from(schema.abuseReports)
    .where(inArray(schema.abuseReports.caseId, caseIds))
    .orderBy(asc(schema.abuseReports.receivedAt));
}

type ModerationSubmissionRow = Awaited<
  ReturnType<typeof selectModerationSubmissionRows>
>[number];

async function selectModerationDecisionRows(db: Db) {
  return db
    .select({
      id: schema.abuseReportDecisions.id,
      caseId: schema.abuseReportDecisions.caseId,
      actorUserId: schema.abuseReportDecisions.actorUserId,
      decision: schema.abuseReportDecisions.decision,
      reason: schema.abuseReportDecisions.reason,
      decidedAt: schema.abuseReportDecisions.decidedAt,
    })
    .from(schema.abuseReportDecisions)
    .orderBy(asc(schema.abuseReportDecisions.decidedAt));
}

type ModerationDecisionRow = Awaited<
  ReturnType<typeof selectModerationDecisionRows>
>[number];

interface ModerationCaseGroup {
  readonly mergedCaseIds: string[];
  readonly submissions: ModerationSubmissionRecord[];
  readonly decisions: ModerationDecisionRecord[];
}

function groupModerationCases(
  caseRows: readonly ModerationCaseRow[],
  submissionRows: readonly ModerationSubmissionRow[],
  decisionRows: readonly ModerationDecisionRow[],
): ReadonlyMap<string, ModerationCaseGroup> {
  const byId = new Map(caseRows.map((row) => [row.id, row] as const));
  const roots = new Map<string, ModerationCaseGroup>();
  for (const row of caseRows) {
    const rootId = resolveRootCaseId(row.id, byId);
    let group = roots.get(rootId);
    if (group === undefined) {
      group = { mergedCaseIds: [], submissions: [], decisions: [] };
      roots.set(rootId, group);
    }
    if (row.id !== rootId) {
      group.mergedCaseIds.push(row.id);
    }
  }
  for (const submission of submissionRows) {
    if (!byId.has(submission.caseId)) {
      continue;
    }
    roots
      .get(resolveRootCaseId(submission.caseId, byId))
      ?.submissions.push(submission);
  }
  for (const decision of decisionRows) {
    if (decision.caseId === null || !byId.has(decision.caseId)) {
      continue;
    }
    roots
      .get(resolveRootCaseId(decision.caseId, byId))
      ?.decisions.push(decision);
  }
  return roots;
}

export async function listAbuseCasesForOperator(
  db: Db,
  input: {
    readonly status?: AbuseReportCaseStatus | undefined;
    readonly now: Date;
    readonly limit?: number | undefined;
  },
): Promise<readonly ModerationCaseRecord[]> {
  const caseRows = await selectModerationCaseRows(db);
  if (caseRows.length === 0) {
    return [];
  }
  const caseIds = caseRows.map((row) => row.id);
  const submissionRows = await selectModerationSubmissionRows(db, caseIds);
  const decisionRows = await selectModerationDecisionRows(db);
  const groups = groupModerationCases(caseRows, submissionRows, decisionRows);
  const limit = Math.max(
    1,
    Math.min(
      input.limit ?? limits.abuseReports.operatorListLimit,
      limits.abuseReports.operatorListLimit,
    ),
  );
  const result: ModerationCaseRecord[] = [];
  for (const row of caseRows) {
    if (row.mergedIntoCaseId !== null) {
      continue;
    }
    if (input.status !== undefined && row.status !== input.status) {
      continue;
    }
    const group = groups.get(row.id) ?? {
      mergedCaseIds: [],
      submissions: [],
      decisions: [],
    };
    result.push({
      ...row,
      mergedCaseIds: group.mergedCaseIds,
      submissions: group.submissions,
      decisions: group.decisions,
    });
    if (result.length >= limit) {
      break;
    }
  }
  return result;
}

export async function disableShortLinkForPageBlock(
  db: Executor,
  input: {
    readonly pageId: string;
    readonly blockId?: string | null | undefined;
  },
): Promise<number> {
  const where =
    input.blockId === undefined || input.blockId === null
      ? and(
          eq(schema.shortLink.pageId, input.pageId),
          eq(schema.shortLink.status, "active"),
        )
      : and(
          eq(schema.shortLink.pageId, input.pageId),
          eq(schema.shortLink.blockId, input.blockId),
          eq(schema.shortLink.status, "active"),
        );
  const disabled = await db
    .update(schema.shortLink)
    .set({ status: "disabled" })
    .where(where)
    .returning({ id: schema.shortLink.id });
  return disabled.length;
}

async function lockAbuseCaseForUpdate(
  tx: DbTx,
  caseId: string,
): Promise<LockedAbuseCase | undefined> {
  const [found] = await tx
    .select({
      id: schema.abuseCases.id,
      pageId: schema.abuseCases.pageId,
      targetKind: schema.abuseCases.targetKind,
      targetId: schema.abuseCases.targetId,
      status: schema.abuseCases.status,
      erasedAt: schema.abuseCases.erasedAt,
    })
    .from(schema.abuseCases)
    .where(eq(schema.abuseCases.id, caseId))
    .limit(1)
    .for("update");
  return found;
}

async function loadCaseGroupIds(
  tx: DbTx,
  rootCaseId: string,
): Promise<readonly string[]> {
  const caseLinks = await tx
    .select({
      id: schema.abuseCases.id,
      mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
    })
    .from(schema.abuseCases);
  const caseById = new Map(caseLinks.map((row) => [row.id, row] as const));
  const caseIds = caseLinks
    .map((row) => row.id)
    .filter((id) => resolveRootCaseId(id, caseById) === rootCaseId);
  if (!caseIds.includes(rootCaseId)) {
    caseIds.push(rootCaseId);
  }
  return caseIds;
}

async function insertDecision(tx: DbTx, input: DecisionInput): Promise<void> {
  await tx.insert(schema.abuseReportDecisions).values({
    caseId: input.caseId,
    actorUserId: input.actorUserId,
    decision: input.decision,
    reason: input.reason,
    decidedAt: input.now,
    createdAt: input.now,
  });
}

async function markGroupSubmissionsResolved(
  tx: DbTx,
  groupCaseIds: readonly string[],
  now: Date,
): Promise<readonly ResolutionSubmission[]> {
  const submissions = await tx
    .select({
      category: schema.abuseReports.category,
      targetKind: schema.abuseReports.targetKind,
      followUpForReportId: schema.abuseReports.followUpForReportId,
      resolvedAt: schema.abuseReports.resolvedAt,
    })
    .from(schema.abuseReports)
    .where(inArray(schema.abuseReports.caseId, groupCaseIds));
  const resolutionDeadline = addDays(
    now,
    limits.abuseReports.retentionResolutionDays,
  );
  await tx
    .update(schema.abuseReports)
    .set({
      resolvedAt: now,
      expiresAt: sql`least(${schema.abuseReports.expiresAt}, ${resolutionDeadline})`,
    })
    .where(inArray(schema.abuseReports.caseId, groupCaseIds));
  return submissions;
}

async function readPageSlug(
  tx: DbTx,
  pageId: string | null,
): Promise<string | null> {
  if (pageId === null) {
    return null;
  }
  const [page] = await tx
    .select({ slug: schema.pages.slug })
    .from(schema.pages)
    .where(eq(schema.pages.id, pageId))
    .limit(1);
  return page?.slug ?? null;
}

async function applyResolutionEnforcement(
  tx: DbTx,
  found: LockedAbuseCase,
  input: {
    readonly decision: AbuseReportOutcome;
    readonly actorUserId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<{
  readonly disabledLinkCount: number;
  readonly pageSuspended: boolean;
}> {
  let disabledLinkCount = 0;
  let pageSuspended = false;
  if (input.decision === "link_disabled") {
    if (found.pageId === null) {
      throw new AppError(
        "VALIDATION_FAILED",
        "Cannot disable a link for an erased page",
      );
    }
    const blockId = found.targetKind === "page" ? null : found.targetId;
    disabledLinkCount = await disableShortLinkForPageBlock(tx, {
      pageId: found.pageId,
      blockId,
    });
  }
  if (input.decision === "page_suspended") {
    if (found.pageId === null) {
      throw new AppError("VALIDATION_FAILED", "Cannot suspend an erased page");
    }
    await tx
      .insert(schema.pageSuspensions)
      .values({
        pageId: found.pageId,
        suspendedByUserId: input.actorUserId,
        reason: input.reason,
        createdAt: input.now,
      })
      .onConflictDoNothing();
    pageSuspended = true;
  }
  return { disabledLinkCount, pageSuspended };
}

async function recordCaseResolution(
  tx: DbTx,
  caseId: string,
  input: {
    readonly decision: AbuseReportOutcome;
    readonly actorUserId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<void> {
  await tx
    .update(schema.abuseCases)
    .set({
      status: "resolved",
      outcome: input.decision,
      resolvedAt: input.now,
      resolvedByUserId: input.actorUserId,
      resolutionReason: input.reason,
      updatedAt: input.now,
    })
    .where(eq(schema.abuseCases.id, caseId));
  await insertDecision(tx, {
    caseId,
    actorUserId: input.actorUserId,
    decision: input.decision,
    reason: input.reason,
    now: input.now,
  });
}

async function recordResolvedTotals(
  tx: DbTx,
  submissions: readonly ResolutionSubmission[],
  now: Date,
): Promise<void> {
  // Non-identifying resolved totals preserve category/target/submission kind
  // only; no case, page or visitor identifier is written here.
  const resolvedTotals = new Map<
    string,
    {
      readonly category: AbuseReportCategory;
      readonly targetKind: AbuseReportTargetKind;
      readonly submissionKind: "report" | "follow_up";
      count: number;
    }
  >();
  for (const submission of submissions) {
    // A reopened case resolves its reports again; only count submissions
    // that were still unresolved so the non-identifying total increments once.
    if (submission.resolvedAt !== null) {
      continue;
    }
    const submissionKind =
      submission.followUpForReportId === null ? "report" : "follow_up";
    const key = `${submission.category}|${submission.targetKind}|${submissionKind}`;
    const existing = resolvedTotals.get(key);
    if (existing === undefined) {
      resolvedTotals.set(key, {
        category: submission.category,
        targetKind: submission.targetKind,
        submissionKind,
        count: 1,
      });
    } else {
      existing.count += 1;
    }
  }
  for (const total of resolvedTotals.values()) {
    await incrementTotals(tx, {
      now,
      category: total.category,
      targetKind: total.targetKind,
      submissionKind: total.submissionKind,
      resolved: total.count,
    });
  }
}

export async function resolveAbuseCase(
  db: Db,
  input: {
    readonly caseId: string;
    readonly actorUserId: string;
    readonly decision: AbuseReportOutcome;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<ResolveAbuseCaseResult> {
  return db.transaction(async (tx) => {
    const found = await lockAbuseCaseForUpdate(tx, input.caseId);
    if (found === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    if (found.erasedAt !== null) {
      throw new AppError("CONFLICT", "Case was erased");
    }
    if (found.status !== "open") {
      throw new AppError("CONFLICT", "Case is already closed");
    }
    const groupCaseIds = await loadCaseGroupIds(tx, found.id);
    const submissions = await markGroupSubmissionsResolved(
      tx,
      groupCaseIds,
      input.now,
    );
    const pageSlug = await readPageSlug(tx, found.pageId);
    const enforcement = await applyResolutionEnforcement(tx, found, input);
    await recordCaseResolution(tx, found.id, input);
    await recordResolvedTotals(tx, submissions, input.now);
    return {
      caseId: found.id,
      outcome: input.decision,
      resolvedAt: input.now,
      pageId: found.pageId,
      pageSlug,
      ...enforcement,
    };
  });
}

export async function reopenAbuseCase(
  db: Db,
  input: {
    readonly caseId: string;
    readonly actorUserId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<{ readonly caseId: string; readonly reopened: true }> {
  return db.transaction(async (tx) => {
    const found = await lockAbuseCaseForUpdate(tx, input.caseId);
    if (found === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    if (found.erasedAt !== null) {
      throw new AppError("CONFLICT", "Case was erased");
    }
    if (found.status !== "resolved") {
      throw new AppError("CONFLICT", "Only resolved cases can be reopened");
    }
    // Reopening never changes any submission's expiry deadline.
    await tx
      .update(schema.abuseCases)
      .set({
        status: "open",
        outcome: null,
        resolvedAt: null,
        resolvedByUserId: null,
        resolutionReason: null,
        updatedAt: input.now,
      })
      .where(eq(schema.abuseCases.id, found.id));
    await insertDecision(tx, {
      caseId: found.id,
      actorUserId: input.actorUserId,
      decision: "reopened",
      reason: input.reason,
      now: input.now,
    });
    return { caseId: found.id, reopened: true } as const;
  });
}

interface MergeCandidateRow {
  readonly id: string;
  readonly status: AbuseReportCaseStatus;
  readonly mergedIntoCaseId: string | null;
  readonly erasedAt: Date | null;
}

async function lockMergeCandidates(
  tx: DbTx,
  input: { readonly sourceCaseId: string; readonly targetCaseId: string },
): Promise<
  | { readonly source: MergeCandidateRow; readonly target: MergeCandidateRow }
  | undefined
> {
  const rows = await tx
    .select({
      id: schema.abuseCases.id,
      status: schema.abuseCases.status,
      mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
      erasedAt: schema.abuseCases.erasedAt,
    })
    .from(schema.abuseCases)
    .where(
      inArray(schema.abuseCases.id, [input.sourceCaseId, input.targetCaseId]),
    )
    .for("update");
  const source = rows.find((row) => row.id === input.sourceCaseId);
  const target = rows.find((row) => row.id === input.targetCaseId);
  if (source === undefined || target === undefined) {
    throw new AppError("NOT_FOUND", "Case not found");
  }
  return { source, target };
}

function assertMergeable(
  source: MergeCandidateRow,
  target: MergeCandidateRow,
): void {
  if (source.erasedAt !== null || target.erasedAt !== null) {
    throw new AppError("CONFLICT", "Cannot merge an erased case");
  }
  if (source.status !== "open" || target.status !== "open") {
    throw new AppError("CONFLICT", "Both cases must be open to merge");
  }
  if (target.mergedIntoCaseId !== null) {
    throw new AppError("CONFLICT", "Target case is already merged");
  }
}

async function markCaseMerged(
  tx: DbTx,
  sourceId: string,
  targetId: string,
  input: {
    readonly actorUserId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<number> {
  const submissions = await tx
    .select({ id: schema.abuseReports.id })
    .from(schema.abuseReports)
    .where(eq(schema.abuseReports.caseId, sourceId));
  if (submissions.length === 0) {
    throw new AppError("VALIDATION_FAILED", "Case has no submissions to merge");
  }
  // Only the case grouping link changes; every submission row, its evidence,
  // contact and deadline stays on the original row untouched.
  await tx
    .update(schema.abuseCases)
    .set({
      status: "merged",
      mergedIntoCaseId: targetId,
      updatedAt: input.now,
    })
    .where(eq(schema.abuseCases.id, sourceId));
  await insertDecision(tx, {
    caseId: sourceId,
    actorUserId: input.actorUserId,
    decision: "merged",
    reason: input.reason,
    now: input.now,
  });
  return submissions.length;
}

export async function mergeAbuseCases(
  db: Db,
  input: {
    readonly sourceCaseId: string;
    readonly targetCaseId: string;
    readonly reason: string;
    readonly actorUserId: string;
    readonly now: Date;
  },
): Promise<MergeAbuseCasesResult> {
  if (input.sourceCaseId === input.targetCaseId) {
    throw new AppError("VALIDATION_FAILED", "Cannot merge a case into itself");
  }
  return db.transaction(async (tx) => {
    const candidates = await lockMergeCandidates(tx, input);
    if (candidates === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    assertMergeable(candidates.source, candidates.target);
    const movedCount = await markCaseMerged(
      tx,
      candidates.source.id,
      candidates.target.id,
      input,
    );
    return { merged: true, movedCount } as const;
  });
}

async function scrubReportsInCase(
  tx: DbTx,
  caseId: string,
  now: Date,
): Promise<void> {
  await tx
    .update(schema.abuseReports)
    .set({
      ...CLEARED_REPORT_FIELDS,
      scrubbedAt: sql`coalesce(${schema.abuseReports.scrubbedAt}, ${now})`,
    })
    .where(eq(schema.abuseReports.caseId, caseId));
}

async function scrubCaseMetadata(
  tx: DbTx,
  caseId: string,
  now: Date,
  erase: boolean,
): Promise<void> {
  await tx
    .update(schema.abuseCases)
    .set({
      ...CLEARED_CASE_FIELDS,
      ...(erase ? { erasedAt: now } : {}),
      scrubbedAt: sql`coalesce(${schema.abuseCases.scrubbedAt}, ${now})`,
      updatedAt: now,
    })
    .where(eq(schema.abuseCases.id, caseId));
  await tx
    .update(schema.abuseReportDecisions)
    .set({ caseId: null })
    .where(eq(schema.abuseReportDecisions.caseId, caseId));
}

async function promoteUnmergedChildren(
  tx: DbTx,
  erasedCaseIds: readonly string[],
  now: Date,
): Promise<void> {
  if (erasedCaseIds.length === 0) {
    return;
  }
  const ids = [...erasedCaseIds];
  await tx
    .update(schema.abuseCases)
    .set({ status: "open", mergedIntoCaseId: null, updatedAt: now })
    .where(
      and(
        inArray(schema.abuseCases.mergedIntoCaseId, ids),
        notInArray(schema.abuseCases.id, ids),
        eq(schema.abuseCases.status, "merged"),
      ),
    );
}

export async function eraseAbuseCase(
  db: Db,
  input: {
    readonly caseId: string;
    readonly actorUserId: string;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<void> {
  await db.transaction(async (tx) => {
    const found = await lockAbuseCaseForUpdate(tx, input.caseId);
    if (found === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    if (found.erasedAt !== null) {
      throw new AppError("CONFLICT", "Case was already erased");
    }
    if (found.status !== "open") {
      throw new AppError("CONFLICT", "Only unresolved cases can be erased");
    }
    // Include every merged source case already grouped under this open case.
    const caseIds = await loadCaseGroupIds(tx, found.id);
    for (const caseId of caseIds) {
      await scrubReportsInCase(tx, caseId, input.now);
      await scrubCaseMetadata(tx, caseId, input.now, true);
    }
    await insertDecision(tx, {
      caseId: null,
      actorUserId: input.actorUserId,
      decision: "erased",
      reason: input.reason,
      now: input.now,
    });
  });
}

async function selectOwnerReportIdsForErasure(
  tx: DbTx,
  userId: string,
): Promise<readonly { readonly id: string; readonly caseId: string }[]> {
  const userPages = tx
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(eq(schema.pages.userId, userId));
  return tx
    .select({
      id: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
    })
    .from(schema.abuseReports)
    .where(
      and(
        isNull(schema.abuseReports.scrubbedAt),
        or(
          eq(schema.abuseReports.ownerUserId, userId),
          inArray(schema.abuseReports.pageId, userPages),
        ),
      ),
    )
    .for("update");
}

async function scrubReportsByIds(
  tx: DbTx,
  reportIds: readonly string[],
  now: Date,
): Promise<void> {
  await tx
    .update(schema.abuseReports)
    .set({ ...CLEARED_REPORT_FIELDS, scrubbedAt: now })
    .where(inArray(schema.abuseReports.id, reportIds));
}

async function caseHasUnscrubbedReports(
  tx: DbTx,
  caseId: string,
): Promise<boolean> {
  const [remaining] = await tx
    .select({ id: schema.abuseReports.id })
    .from(schema.abuseReports)
    .where(
      and(
        eq(schema.abuseReports.caseId, caseId),
        isNull(schema.abuseReports.scrubbedAt),
      ),
    )
    .limit(1);
  return remaining !== undefined;
}

async function eraseCasesWithoutRemainingReports(
  tx: DbTx,
  caseIds: readonly string[],
  now: Date,
): Promise<readonly string[]> {
  const erasedCaseIds: string[] = [];
  for (const caseId of caseIds) {
    if (!(await caseHasUnscrubbedReports(tx, caseId))) {
      await scrubCaseMetadata(tx, caseId, now, true);
      erasedCaseIds.push(caseId);
    }
  }
  return erasedCaseIds;
}

export async function eraseAbuseReportsForOwnerInTransaction(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly actorUserId?: string | undefined;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<readonly string[]> {
  const reportRows = await selectOwnerReportIdsForErasure(tx, input.userId);
  if (reportRows.length === 0) {
    return [];
  }
  // Erase only the rows that identify this creator; sibling or resolved
  // submissions in a merged/multi-report case keep their own evidence.
  await scrubReportsByIds(
    tx,
    reportRows.map((row) => row.id),
    input.now,
  );
  const affectedCaseIds = [...new Set(reportRows.map((row) => row.caseId))];
  const erasedCaseIds = await eraseCasesWithoutRemainingReports(
    tx,
    affectedCaseIds,
    input.now,
  );
  await promoteUnmergedChildren(tx, erasedCaseIds, input.now);
  await insertDecision(tx, {
    caseId: null,
    actorUserId: input.actorUserId ?? null,
    decision: "erased",
    reason: input.reason,
    now: input.now,
  });
  return erasedCaseIds;
}

export async function eraseAbuseReportsForOwner(
  db: Db,
  input: {
    readonly userId: string;
    readonly actorUserId?: string | undefined;
    readonly reason: string;
    readonly now: Date;
  },
): Promise<{ readonly erasedCaseCount: number }> {
  return db.transaction(async (tx) => {
    const caseIds = await eraseAbuseReportsForOwnerInTransaction(tx, input);
    return { erasedCaseCount: caseIds.length };
  });
}

async function lockExpiredReports(
  tx: DbTx,
  now: Date,
): Promise<readonly { readonly id: string; readonly caseId: string }[]> {
  return tx
    .select({
      id: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
    })
    .from(schema.abuseReports)
    .where(
      and(
        lte(schema.abuseReports.expiresAt, now),
        isNull(schema.abuseReports.scrubbedAt),
      ),
    )
    .for("update");
}

async function scrubCaseAfterExpiry(
  tx: DbTx,
  caseIds: readonly string[],
  now: Date,
): Promise<void> {
  for (const caseId of caseIds) {
    if (await caseHasUnscrubbedReports(tx, caseId)) {
      continue;
    }
    await tx
      .update(schema.abuseCases)
      .set({
        ...CLEARED_CASE_FIELDS,
        scrubbedAt: sql`coalesce(${schema.abuseCases.scrubbedAt}, ${now})`,
        updatedAt: now,
      })
      .where(eq(schema.abuseCases.id, caseId));
  }
}

export async function scrubExpiredAbuseReports(
  db: Db,
  now: Date,
): Promise<{ readonly scrubbedCount: number }> {
  return db.transaction(async (tx) => {
    const expired = await lockExpiredReports(tx, now);
    if (expired.length === 0) {
      return { scrubbedCount: 0 } as const;
    }
    await scrubReportsByIds(
      tx,
      expired.map((row) => row.id),
      now,
    );
    const affectedCaseIds = [...new Set(expired.map((row) => row.caseId))];
    await scrubCaseAfterExpiry(tx, affectedCaseIds, now);
    return { scrubbedCount: expired.length } as const;
  });
}

/**
 * Earlier name retained for callers that redact by deadline; delegates to the
 * idempotent scrub job so every identifying field and hash is cleared.
 */
export async function purgeExpiredAbuseReports(
  db: Db,
  now: Date,
): Promise<{ readonly redactedCount: number }> {
  const result = await scrubExpiredAbuseReports(db, now);
  return { redactedCount: result.scrubbedCount };
}
