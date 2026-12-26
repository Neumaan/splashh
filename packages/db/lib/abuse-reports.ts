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
  notExists,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { schema } from "../schema";
import { addDays } from "./dates";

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
  return now.toISOString().slice(0, 10);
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

export async function findReportablePageBySlug(
  db: Db,
  slug: string,
): Promise<ReportablePageContext | undefined> {
  const activeSuspension = db
    .select({ one: sql`1` })
    .from(schema.pageSuspensions)
    .where(
      and(
        eq(schema.pageSuspensions.pageId, schema.pages.id),
        isNull(schema.pageSuspensions.liftedAt),
      ),
    );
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
    .innerJoin(
      schema.pageRevisions,
      and(
        eq(schema.pages.publishedVersionId, schema.pageRevisions.id),
        eq(schema.pageRevisions.pageId, schema.pages.id),
      ),
    )
    .innerJoin(schema.user, eq(schema.pages.userId, schema.user.id))
    .where(
      and(
        eq(schema.pages.slug, slug),
        eq(schema.pages.status, "live"),
        eq(schema.user.banned, false),
        notExists(activeSuspension),
      ),
    )
    .limit(1);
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
  for (const candidate of candidates) {
    let currentId: string | undefined = candidate.caseId;
    let earliestMs = Number.POSITIVE_INFINITY;
    let rootStatus: AbuseReportCaseStatus | undefined;
    let rootErasedAt: Date | null = null;
    const seen = new Set<string>();
    while (currentId !== undefined && !seen.has(currentId)) {
      seen.add(currentId);
      const [row] = await tx
        .select({
          id: schema.abuseCases.id,
          mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
          status: schema.abuseCases.status,
          erasedAt: schema.abuseCases.erasedAt,
          firstSubmissionAt: schema.abuseCases.firstSubmissionAt,
        })
        .from(schema.abuseCases)
        .where(eq(schema.abuseCases.id, currentId))
        .limit(1)
        .for("share");
      if (row === undefined) {
        currentId = undefined;
        break;
      }
      earliestMs = Math.min(earliestMs, row.firstSubmissionAt.getTime());
      if (row.mergedIntoCaseId === null) {
        rootStatus = row.status;
        rootErasedAt = row.erasedAt;
        break;
      }
      currentId = row.mergedIntoCaseId;
    }
    if (
      currentId === undefined ||
      rootStatus !== "open" ||
      rootErasedAt !== null ||
      !Number.isFinite(earliestMs)
    ) {
      continue;
    }
    const nowMs = input.now.getTime();
    if (nowMs >= earliestMs && nowMs - earliestMs <= windowMs) {
      return { reportId: candidate.reportId, caseId: currentId };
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
    const now = input.now;
    let caseId: string;
    let followUpForReportId: string | null = null;
    let submissionKind: "report" | "follow_up" = "report";
    if (root !== undefined) {
      caseId = root.caseId;
      followUpForReportId = root.reportId;
      submissionKind = "follow_up";
    } else {
      const [createdCase] = await tx
        .insert(schema.abuseCases)
        .values({
          pageId: input.pageId,
          ownerUserId: input.ownerUserId,
          targetKind: input.targetKind,
          targetId: input.targetId,
          status: "open",
          firstSubmissionAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: schema.abuseCases.id });
      if (createdCase === undefined) {
        throw new Error("Expected abuse_cases insert to return row");
      }
      caseId = createdCase.id;
    }

    const expiresAt = receiptExpiry(now, input.creatorDeletionDeadline);
    const [created] = await tx
      .insert(schema.abuseReports)
      .values({
        caseId,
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
        followUpForReportId,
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
    await incrementTotals(tx, {
      now,
      category: input.category,
      targetKind: input.targetKind,
      submissionKind,
      submitted: 1,
    });
    return {
      kind: "created",
      reportId: created.id,
      caseId: created.caseId,
      revisionStatus: created.revisionStatus,
      expiresAt,
    } as const;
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

export async function listAbuseCasesForOperator(
  db: Db,
  input: {
    readonly status?: AbuseReportCaseStatus | undefined;
    readonly now: Date;
    readonly limit?: number | undefined;
  },
): Promise<readonly ModerationCaseRecord[]> {
  const caseRows = await db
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
  if (caseRows.length === 0) {
    return [];
  }
  const caseIds = caseRows.map((row) => row.id);
  const submissionRows = await db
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
  const decisionRows = await db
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

  const byId = new Map(caseRows.map((row) => [row.id, row] as const));
  const roots = new Map<
    string,
    {
      mergedCaseIds: string[];
      submissions: ModerationSubmissionRecord[];
      decisions: ModerationDecisionRecord[];
    }
  >();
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
    const row = byId.get(submission.caseId);
    if (row === undefined) {
      continue;
    }
    const rootId = resolveRootCaseId(submission.caseId, byId);
    roots.get(rootId)?.submissions.push(submission);
  }
  for (const decision of decisionRows) {
    if (decision.caseId === null) {
      continue;
    }
    const row = byId.get(decision.caseId);
    if (row === undefined) {
      continue;
    }
    const rootId = resolveRootCaseId(decision.caseId, byId);
    roots.get(rootId)?.decisions.push(decision);
  }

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
    const group = roots.get(row.id) ?? {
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
      .where(eq(schema.abuseCases.id, input.caseId))
      .limit(1)
      .for("update");
    if (found === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    if (found.erasedAt !== null) {
      throw new AppError("CONFLICT", "Case was erased");
    }
    if (found.status !== "open") {
      throw new AppError("CONFLICT", "Case is already closed");
    }

    const caseLinks = await tx
      .select({
        id: schema.abuseCases.id,
        mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
      })
      .from(schema.abuseCases);
    const caseById = new Map(caseLinks.map((row) => [row.id, row] as const));
    const groupCaseIds = caseLinks
      .map((row) => row.id)
      .filter((id) => resolveRootCaseId(id, caseById) === found.id);
    if (!groupCaseIds.includes(found.id)) {
      groupCaseIds.push(found.id);
    }
    const submissions = await tx
      .select({
        id: schema.abuseReports.id,
        category: schema.abuseReports.category,
        targetKind: schema.abuseReports.targetKind,
        followUpForReportId: schema.abuseReports.followUpForReportId,
        resolvedAt: schema.abuseReports.resolvedAt,
      })
      .from(schema.abuseReports)
      .where(inArray(schema.abuseReports.caseId, groupCaseIds));
    const resolutionDeadline = addDays(
      input.now,
      limits.abuseReports.retentionResolutionDays,
    );
    await tx
      .update(schema.abuseReports)
      .set({
        resolvedAt: input.now,
        expiresAt: sql`least(${schema.abuseReports.expiresAt}, ${resolutionDeadline})`,
      })
      .where(inArray(schema.abuseReports.caseId, groupCaseIds));

    let disabledLinkCount = 0;
    let pageSuspended = false;
    let pageSlug: string | null = null;
    if (found.pageId !== null) {
      const [page] = await tx
        .select({ slug: schema.pages.slug })
        .from(schema.pages)
        .where(eq(schema.pages.id, found.pageId))
        .limit(1);
      pageSlug = page?.slug ?? null;
    }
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
        throw new AppError(
          "VALIDATION_FAILED",
          "Cannot suspend an erased page",
        );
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
      .where(eq(schema.abuseCases.id, found.id));

    await tx.insert(schema.abuseReportDecisions).values({
      caseId: found.id,
      actorUserId: input.actorUserId,
      decision: input.decision,
      reason: input.reason,
      decidedAt: input.now,
      createdAt: input.now,
    });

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
        now: input.now,
        category: total.category,
        targetKind: total.targetKind,
        submissionKind: total.submissionKind,
        resolved: total.count,
      });
    }

    return {
      caseId: found.id,
      outcome: input.decision,
      resolvedAt: input.now,
      pageId: found.pageId,
      pageSlug,
      disabledLinkCount,
      pageSuspended,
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
    const [found] = await tx
      .select({
        id: schema.abuseCases.id,
        status: schema.abuseCases.status,
        erasedAt: schema.abuseCases.erasedAt,
      })
      .from(schema.abuseCases)
      .where(eq(schema.abuseCases.id, input.caseId))
      .limit(1)
      .for("update");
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
    await tx.insert(schema.abuseReportDecisions).values({
      caseId: found.id,
      actorUserId: input.actorUserId,
      decision: "reopened",
      reason: input.reason,
      decidedAt: input.now,
      createdAt: input.now,
    });
    return { caseId: found.id, reopened: true } as const;
  });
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
    const rows = await tx
      .select({
        id: schema.abuseCases.id,
        status: schema.abuseCases.status,
        mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
        erasedAt: schema.abuseCases.erasedAt,
      })
      .from(schema.abuseCases)
      .where(
        inArray(schema.abuseCases.id, [
          input.sourceCaseId,
          input.targetCaseId,
        ]),
      )
      .for("update");
    const source = rows.find((row) => row.id === input.sourceCaseId);
    const target = rows.find((row) => row.id === input.targetCaseId);
    if (source === undefined || target === undefined) {
      throw new AppError("NOT_FOUND", "Case not found");
    }
    if (source.erasedAt !== null || target.erasedAt !== null) {
      throw new AppError("CONFLICT", "Cannot merge an erased case");
    }
    if (source.status !== "open" || target.status !== "open") {
      throw new AppError("CONFLICT", "Both cases must be open to merge");
    }
    if (target.mergedIntoCaseId !== null) {
      throw new AppError("CONFLICT", "Target case is already merged");
    }
    const submissions = await tx
      .select({ id: schema.abuseReports.id })
      .from(schema.abuseReports)
      .where(eq(schema.abuseReports.caseId, source.id));
    if (submissions.length === 0) {
      throw new AppError(
        "VALIDATION_FAILED",
        "Case has no submissions to merge",
      );
    }
    // Only the case grouping link changes; every submission row, its evidence,
    // contact and deadline stays on the original row untouched.
    await tx
      .update(schema.abuseCases)
      .set({
        status: "merged",
        mergedIntoCaseId: target.id,
        updatedAt: input.now,
      })
      .where(eq(schema.abuseCases.id, source.id));
    await tx.insert(schema.abuseReportDecisions).values({
      caseId: source.id,
      actorUserId: input.actorUserId,
      decision: "merged",
      reason: input.reason,
      decidedAt: input.now,
      createdAt: input.now,
    });
    return { merged: true, movedCount: submissions.length } as const;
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
      pageId: null,
      ownerUserId: null,
      targetId: null,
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
    const [found] = await tx
      .select({
        id: schema.abuseCases.id,
        status: schema.abuseCases.status,
        erasedAt: schema.abuseCases.erasedAt,
      })
      .from(schema.abuseCases)
      .where(eq(schema.abuseCases.id, input.caseId))
      .limit(1)
      .for("update");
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
    const caseLinks = await tx
      .select({
        id: schema.abuseCases.id,
        mergedIntoCaseId: schema.abuseCases.mergedIntoCaseId,
      })
      .from(schema.abuseCases);
    const caseById = new Map(caseLinks.map((row) => [row.id, row] as const));
    const caseIds = caseLinks
      .map((row) => row.id)
      .filter((id) => resolveRootCaseId(id, caseById) === found.id);
    if (!caseIds.includes(found.id)) {
      caseIds.push(found.id);
    }
    for (const caseId of caseIds) {
      await scrubReportsInCase(tx, caseId, input.now);
      await scrubCaseMetadata(tx, caseId, input.now, true);
    }
    await tx.insert(schema.abuseReportDecisions).values({
      caseId: null,
      actorUserId: input.actorUserId,
      decision: "erased",
      reason: input.reason,
      decidedAt: input.now,
      createdAt: input.now,
    });
  });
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
  const userPages = tx
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(eq(schema.pages.userId, input.userId));
  const reportRows = await tx
    .select({
      id: schema.abuseReports.id,
      caseId: schema.abuseReports.caseId,
    })
    .from(schema.abuseReports)
    .where(
      and(
        isNull(schema.abuseReports.scrubbedAt),
        or(
          eq(schema.abuseReports.ownerUserId, input.userId),
          inArray(schema.abuseReports.pageId, userPages),
        ),
      ),
    )
    .for("update");
  if (reportRows.length === 0) {
    return [];
  }
  // Erase only the rows that identify this creator; sibling or resolved
  // submissions in a merged/multi-report case keep their own evidence.
  const reportIds = reportRows.map((row) => row.id);
  await tx
    .update(schema.abuseReports)
    .set({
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
      scrubbedAt: input.now,
    })
    .where(inArray(schema.abuseReports.id, reportIds));

  const affectedCaseIds = [
    ...new Set(reportRows.map((row) => row.caseId)),
  ];
  const erasedCaseIds: string[] = [];
  for (const caseId of affectedCaseIds) {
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
    if (remaining === undefined) {
      await scrubCaseMetadata(tx, caseId, input.now, true);
      erasedCaseIds.push(caseId);
    }
  }
  await promoteUnmergedChildren(tx, erasedCaseIds, input.now);
  await tx.insert(schema.abuseReportDecisions).values({
    caseId: null,
    actorUserId: input.actorUserId ?? null,
    decision: "erased",
    reason: input.reason,
    decidedAt: input.now,
    createdAt: input.now,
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

export async function scrubExpiredAbuseReports(
  db: Db,
  now: Date,
): Promise<{ readonly scrubbedCount: number }> {
  return db.transaction(async (tx) => {
    const expired = await tx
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
    if (expired.length === 0) {
      return { scrubbedCount: 0 } as const;
    }
    const ids = expired.map((row) => row.id);
    await tx
      .update(schema.abuseReports)
      .set({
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
        scrubbedAt: now,
      })
      .where(inArray(schema.abuseReports.id, ids));
    const affectedCaseIds = [...new Set(expired.map((row) => row.caseId))];
    for (const caseId of affectedCaseIds) {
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
      if (remaining === undefined) {
        await tx
          .update(schema.abuseCases)
          .set({
            pageId: null,
            ownerUserId: null,
            targetId: null,
            scrubbedAt: sql`coalesce(${schema.abuseCases.scrubbedAt}, ${now})`,
            updatedAt: now,
          })
          .where(eq(schema.abuseCases.id, caseId));
      }
    }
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
