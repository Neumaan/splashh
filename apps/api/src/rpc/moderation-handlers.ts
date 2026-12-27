import type { ModerationCase, ModerationSubmission } from "@saas/api-contract";
import { contract } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { requireRole } from "@saas/auth";
import {
  eraseAbuseCase,
  listAbuseCasesForOperator,
  mergeAbuseCases,
  purgeExpiredAbuseReports,
  reopenAbuseCase,
  resolveAbuseCase,
  type ModerationCaseRecord,
  type ModerationSubmissionRecord,
  type PlatformDb,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import { warnIncompletePurge } from "../media/access";
import { requireActiveSession, type RpcContext, type RpcDeps } from "./context";

const base = implement(contract).$context<RpcContext>();
const MS_PER_HOUR = 3_600_000;

interface OperatorScope {
  readonly db: PlatformDb;
  readonly actorId: string;
  readonly now: Date;
}

async function requireOperator(
  deps: RpcDeps,
  context: RpcContext,
  action: "read" | "review" | "erase",
): Promise<OperatorScope> {
  const session = await requireActiveSession(deps, context);
  requireRole(
    {
      id: session.state.id,
      role: session.state.role,
      twoFactorEnabled: session.state.twoFactorEnabled,
    },
    "abuseReport",
    action,
  );
  if (deps.db === undefined) {
    throw new AppError("UPSTREAM_UNAVAILABLE");
  }
  return {
    db: deps.db,
    actorId: session.state.id,
    now: new Date(deps.nowMs()),
  };
}

function isUpcomingExpiry(expiresAt: Date, now: Date): boolean {
  const expiryWindowMs = limits.abuseReports.upcomingExpiryHours * MS_PER_HOUR;
  const expiresMs = expiresAt.getTime();
  return (
    expiresMs > now.getTime() && expiresMs - now.getTime() <= expiryWindowMs
  );
}

function toModerationSubmission(
  row: ModerationSubmissionRecord,
  now: Date,
): ModerationSubmission {
  return {
    id: row.id,
    caseId: row.caseId,
    category: row.category,
    targetKind: row.targetKind,
    targetId: row.targetId,
    revisionStatus: row.revisionStatus,
    revisionNumber: row.revisionNumber,
    details: row.details,
    reporterContact: row.reporterContact,
    reportedDestination: row.reportedDestination,
    followUpForReportId: row.followUpForReportId,
    receivedAt: row.receivedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    scrubbedAt: row.scrubbedAt?.toISOString() ?? null,
    upcomingExpiry:
      row.scrubbedAt === null && isUpcomingExpiry(row.expiresAt, now),
  };
}

function toModerationCase(
  row: ModerationCaseRecord,
  now: Date,
): ModerationCase {
  const submissions = row.submissions.map((submission) =>
    toModerationSubmission(submission, now),
  );
  return {
    id: row.id,
    pageId: row.pageId,
    slug: row.pageSlug,
    ownerUserId: row.ownerUserId,
    targetKind: row.targetKind,
    targetId: row.targetId,
    status: row.status,
    outcome: row.outcome,
    firstSubmissionAt: row.firstSubmissionAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    resolvedByUserId: row.resolvedByUserId,
    resolutionReason: row.resolutionReason,
    mergedCaseIds: [...row.mergedCaseIds],
    erasedAt: row.erasedAt?.toISOString() ?? null,
    submissions,
    decisions: row.decisions.map((decision) => ({
      id: decision.id,
      caseId: decision.caseId,
      actorUserId: decision.actorUserId,
      decision: decision.decision,
      reason: decision.reason,
      decidedAt: decision.decidedAt.toISOString(),
    })),
    upcomingExpiry: submissions.some((submission) => submission.upcomingExpiry),
  };
}

function buildCaseHandlers(deps: RpcDeps) {
  return {
    list: base.moderation.list.handler(async ({ input, context }) => {
      const operator = await requireOperator(deps, context, "read");
      const rows = await listAbuseCasesForOperator(operator.db, {
        status: input.status,
        now: operator.now,
      });
      return {
        cases: rows.map((row) => toModerationCase(row, operator.now)),
      };
    }),

    purgeExpired: base.moderation.purgeExpired.handler(async ({ context }) => {
      const operator = await requireOperator(deps, context, "review");
      return purgeExpiredAbuseReports(operator.db, operator.now);
    }),
  };
}

async function purgeSuspendedPage(
  deps: RpcDeps,
  reviewed: {
    readonly pageSuspended: boolean;
    readonly pageSlug: string | null;
    readonly pageId: string | null;
  },
): Promise<void> {
  if (
    !reviewed.pageSuspended ||
    reviewed.pageSlug === null ||
    deps.cachePurger === undefined
  ) {
    return;
  }
  const purge = await deps.cachePurger.purgeSlug(reviewed.pageSlug);
  warnIncompletePurge(deps.logger, {
    event: "moderation.suspend_purge_incomplete",
    pageId: reviewed.pageId ?? undefined,
    purge,
  });
}

function buildDecisionHandlers(deps: RpcDeps) {
  return {
    review: base.moderation.review.handler(async ({ input, context }) => {
      const operator = await requireOperator(deps, context, "review");
      const reviewed = await resolveAbuseCase(operator.db, {
        caseId: input.caseId,
        decision: input.decision,
        reason: input.reason,
        actorUserId: operator.actorId,
        now: operator.now,
      });
      await purgeSuspendedPage(deps, reviewed);
      return {
        reviewed: true,
        caseId: reviewed.caseId,
        outcome: reviewed.outcome,
        resolvedAt: reviewed.resolvedAt.toISOString(),
        disabledLinkCount: reviewed.disabledLinkCount,
        pageSuspended: reviewed.pageSuspended,
      };
    }),

    reopen: base.moderation.reopen.handler(async ({ input, context }) => {
      const operator = await requireOperator(deps, context, "review");
      const reopened = await reopenAbuseCase(operator.db, {
        caseId: input.caseId,
        reason: input.reason,
        actorUserId: operator.actorId,
        now: operator.now,
      });
      return { reopened: true, caseId: reopened.caseId };
    }),

    merge: base.moderation.merge.handler(async ({ input, context }) => {
      const operator = await requireOperator(deps, context, "review");
      const merged = await mergeAbuseCases(operator.db, {
        sourceCaseId: input.sourceCaseId,
        targetCaseId: input.targetCaseId,
        reason: input.reason,
        actorUserId: operator.actorId,
        now: operator.now,
      });
      return { merged: true, movedCount: merged.movedCount };
    }),

    erase: base.moderation.erase.handler(async ({ input, context }) => {
      const operator = await requireOperator(deps, context, "erase");
      await eraseAbuseCase(operator.db, {
        caseId: input.caseId,
        reason: input.reason,
        actorUserId: operator.actorId,
        now: operator.now,
      });
      return { erased: true };
    }),
  };
}

/**
 * Minimum operator moderation RPCs (T07.06/T15.04 forward): every request
 * passes `requireActiveSession` and `requireRole`, which refuses non-admins
 * and admins without enrolled 2FA. Decisions record actor/time/decision/reason
 * with no copied evidence; enforcement actually disables links or suspends the
 * page.
 */
export function buildModerationHandlers(deps: RpcDeps) {
  return {
    ...buildCaseHandlers(deps),
    ...buildDecisionHandlers(deps),
  };
}
