import {
  linkDestinationKind,
  type SafetyAppealAdminItem,
  type SafetyListAppealsOutput,
  type SafetyReviewAppealOutput,
  type SafetySubmitAppealOutput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  findLinkSafetyAppealById,
  findOwnedPageById,
  findOwnedPagePublishedDocument,
  findUserSessionState,
  listLinkSafetyAppeals,
  resolveLinkSafetyAppeal,
  submitOwnedLinkSafetyAppeal,
  type LinkSafetyAppealRecord,
} from "@saas/db";
import { AppError } from "@saas/errors";

import {
  HOURS_TO_MS,
  collectRestoreBlockIds,
  mapQueueStatus,
  type HopEvaluationResult,
} from "./evaluate";
import type { SafetyNotifier } from "./notifications";
import type { SafetyDb } from "./providers";

export interface SafetyAppealsDeps {
  readonly db: SafetyDb;
  readonly allowVerdictHours: number;
  readonly notifier: SafetyNotifier;
  readonly evaluateLive: (
    targetUrl: string,
    now: Date,
  ) => Promise<HopEvaluationResult>;
}

async function toAdminQueueItem(
  db: SafetyDb,
  appeal: LinkSafetyAppealRecord,
): Promise<SafetyAppealAdminItem> {
  const detail = await findLinkSafetyAppealById(db, appeal.id);
  return {
    id: appeal.id,
    userId: appeal.userId,
    pageId: appeal.pageId,
    pageSlug: detail?.pageSlug ?? "",
    blockId: appeal.blockId,
    destination: appeal.targetUrl,
    flagId: appeal.flagId,
    flagReasonCode: appeal.flagReasonCode,
    creatorNote: appeal.creatorNote,
    status: appeal.status,
    currentVerdictStatus: mapQueueStatus(detail?.currentVerdictStatus),
    currentFlagId: detail?.currentFlagId ?? null,
    reviewedByUserId: appeal.reviewedByUserId,
    reviewedAt: appeal.reviewedAt?.toISOString() ?? null,
    decisionReason: appeal.decisionReason,
    createdAt: appeal.createdAt.toISOString(),
    updatedAt: appeal.updatedAt.toISOString(),
  };
}

async function assertAppealReviewable(
  db: SafetyDb,
  input: {
    readonly appealId: string;
    readonly flagId: string;
    readonly destination: string;
  },
) {
  const detail = await findLinkSafetyAppealById(db, input.appealId);
  if (detail === undefined) {
    throw new AppError("NOT_FOUND", "Appeal not found");
  }
  const matches =
    detail.appeal.status === "pending" &&
    detail.appeal.flagId === input.flagId &&
    detail.appeal.targetUrl === input.destination &&
    detail.currentVerdictStatus === "blocked" &&
    detail.currentFlagId === input.flagId &&
    detail.currentTargetUrl === input.destination;
  if (!matches) {
    throw new AppError(
      "CONFLICT",
      "Appeal has been superseded by a newer flag or destination edit",
    );
  }
  return detail;
}

async function prepareAppealApproval(
  deps: SafetyAppealsDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId: string | null;
    readonly destination: string;
    readonly now: Date;
  },
) {
  const liveCheck = await deps.evaluateLive(input.destination, input.now);
  if (liveCheck.verdict !== "allow") {
    throw new AppError(
      "CONFLICT",
      "Destination failed the required fresh safety check and cannot be approved",
    );
  }
  const rawPublished = await findOwnedPagePublishedDocument(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  return {
    checkedAt: input.now,
    expiresAt: new Date(
      input.now.getTime() + deps.allowVerdictHours * HOURS_TO_MS,
    ),
    observedUrls: liveCheck.observedUrls,
    restoreBlockIds: collectRestoreBlockIds(
      rawPublished,
      input.destination,
      input.blockId,
      input.now,
    ),
  };
}

export async function submitLinkAppeal(
  db: SafetyDb,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId?: string | null | undefined;
    readonly destination: string;
    readonly flagId: string;
    readonly note: string;
    readonly now: Date;
  },
): Promise<SafetySubmitAppealOutput> {
  if (linkDestinationKind(input.destination) !== "web") {
    throw new AppError(
      "VALIDATION_FAILED",
      "Appeals apply only to external web destinations",
    );
  }
  const page = await findOwnedPageById(db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  if (page === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  const res = await submitOwnedLinkSafetyAppeal(db, {
    userId: input.userId,
    pageId: input.pageId,
    blockId: input.blockId ?? null,
    targetUrl: input.destination,
    flagId: input.flagId,
    creatorNote: input.note,
    now: input.now,
  });
  if (!res.ok) {
    throw new AppError(
      "CONFLICT",
      res.reason === "already_pending"
        ? "An appeal is already pending for this flagged link"
        : "This link flag is no longer active or its URL changed",
    );
  }
  return {
    appealId: res.appeal.id,
    flagId: res.appeal.flagId,
    status: res.appeal.status,
    createdAt: res.appeal.createdAt.toISOString(),
  };
}

export async function listLinkAppealsQueue(
  db: SafetyDb,
  input: {
    readonly status?: "pending" | "approved" | "rejected" | undefined;
    readonly cursor?: string | undefined;
  },
): Promise<SafetyListAppealsOutput> {
  const res = await listLinkSafetyAppeals(db, {
    status: input.status,
    cursor: input.cursor,
    limit: limits.safety.appealsBatchSize,
  });
  if (!res.ok) {
    throw new AppError("VALIDATION_FAILED", "Invalid pagination cursor");
  }
  const appeals = await Promise.all(
    res.appeals.map((appeal) => toAdminQueueItem(db, appeal)),
  );
  return { appeals, nextCursor: res.nextCursor };
}

export async function reviewLinkAppeal(
  deps: SafetyAppealsDeps,
  input: {
    readonly reviewerUserId: string;
    readonly appealId: string;
    readonly flagId: string;
    readonly destination: string;
    readonly decision: "approved" | "rejected";
    readonly reason: string;
    readonly now: Date;
  },
): Promise<SafetyReviewAppealOutput> {
  const detail = await assertAppealReviewable(deps.db, input);
  const approval =
    input.decision === "approved"
      ? await prepareAppealApproval(deps, {
          userId: detail.appeal.userId,
          pageId: detail.appeal.pageId,
          blockId: detail.appeal.blockId,
          destination: input.destination,
          now: input.now,
        })
      : undefined;

  const resolved = await resolveLinkSafetyAppeal(deps.db, {
    appealId: input.appealId,
    reviewerUserId: input.reviewerUserId,
    decision: input.decision,
    decisionReason: input.reason,
    expectedFlagId: input.flagId,
    expectedTargetUrl: input.destination,
    ...(approval === undefined ? {} : approval),
    now: input.now,
  });
  if (!resolved.ok) {
    throw new AppError(
      "CONFLICT",
      "Appeal decision rejected because the flag or destination is no longer active",
    );
  }
  const owner = await findUserSessionState(deps.db, detail.appeal.userId);
  if (owner !== undefined) {
    await deps.notifier.notifyAppealDecision({
      email: owner.email,
      decision: input.decision,
      destination: input.destination,
      slug: detail.pageSlug,
      reason: input.reason,
    });
  }
  return {
    appealId: resolved.appeal.id,
    status: resolved.appeal.status,
    reviewedByUserId: input.reviewerUserId,
    reviewedAt: (resolved.appeal.reviewedAt ?? input.now).toISOString(),
    decisionReason: resolved.appeal.decisionReason ?? input.reason,
    restoredLinkIds: [...resolved.restoredLinkIds],
  };
}
