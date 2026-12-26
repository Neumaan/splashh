import {
  linkDestinationKind,
  pageDocumentV1PublishSchema,
  type DestinationSafetyAppealSummary,
  type DestinationSafetyStatusItem,
  type LinkSafetyVerdictStatus,
  type PageDocumentV1Publish,
  type SafetyAppealAdminItem,
  type SafetyListAppealsOutput,
  type SafetyReviewAppealOutput,
  type SafetySubmitAppealOutput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  findLinkSafetyAppealById,
  findOwnedDestinationSafetyVerdicts,
  findOwnedPageById,
  findOwnedPagePublishedDocument,
  findUserSessionState,
  invalidateOwnedDestinationSafetyVerdicts,
  listLinkSafetyAppeals,
  listOwnedLinkSafetyAppeals,
  listOwnedPageDestinationSafetyVerdicts,
  listShortLinksDueForSafetyRecheck,
  recordOwnedDestinationSafetyAllow,
  recordOwnedDestinationSafetyAttemptFailure,
  recordOwnedDestinationSafetyBlocked,
  resolveLinkSafetyAppeal,
  submitOwnedLinkSafetyAppeal,
  type DestinationSafetyVerdictRecord,
  type LinkSafetyAppealRecord,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { inspectUserUrlChain } from "@saas/security";

import {
  sendPlainEmail,
  type ResendEnv,
  type ResendPoster,
} from "../email/resend-rest";
import type { AnalyticsTracker } from "../observability/posthog";
import {
  collectPublishDestinations,
  isPublishableWebDestination,
} from "../publish/destinations";
import type {
  PublicationDestinationChecker,
  PublicationDestinationVerdict,
} from "../publish/ports";
import type {
  PrimarySafetyProvider,
  ProviderCheckOutcome,
  SafetyDb,
  SupplementalRefreshResult,
  SupplementalSafetyProvider,
} from "./providers";

const HOURS_TO_MS = 3_600_000;
const PRIMARY_UNQUALIFIED_REASON = "primary_provider_unqualified";

export interface ChainCheckOutcome {
  readonly ok: boolean;
  readonly observedUrls: readonly string[];
  readonly failureReason?: string | undefined;
}

export type ChainInspector = (url: string) => Promise<ChainCheckOutcome>;

export interface LinkSafetyLogger {
  info(value: unknown): void;
  warn(value: unknown): void;
}

export interface LinkSafetyServiceOptions {
  readonly db: SafetyDb;
  readonly primary: PrimarySafetyProvider;
  readonly supplemental: SupplementalSafetyProvider;
  readonly inspectChain?: ChainInspector | undefined;
  readonly analytics?: AnalyticsTracker | undefined;
  readonly emailEnv?: ResendEnv | undefined;
  readonly emailPost?: ResendPoster | undefined;
  readonly logger?: LinkSafetyLogger | undefined;
  readonly recheckAfterHours?: number | undefined;
  readonly allowVerdictHours?: number | undefined;
}

interface HopEvaluationResult {
  readonly verdict: "allow" | "blocked" | "unknown";
  readonly reasonCode?: string | undefined;
  readonly unknownReason?: string | undefined;
  readonly observedUrls: readonly string[];
}

interface AppliedEvaluationResult {
  readonly status: LinkSafetyVerdictStatus;
  readonly disabledLinksCount: number;
  readonly shouldNotifyCreator: boolean;
  readonly unknownReason?: string | undefined;
}

async function defaultInspectChain(url: string): Promise<ChainCheckOutcome> {
  const result = await inspectUserUrlChain(url);
  return {
    ok: result.complete,
    observedUrls: result.observedUrls.map((entry) => entry.href),
    ...(result.complete ? {} : { failureReason: result.error.reason }),
  };
}

function toAppealSummary(
  appeal: LinkSafetyAppealRecord | undefined,
): DestinationSafetyAppealSummary | null {
  if (appeal === undefined) {
    return null;
  }
  return {
    id: appeal.id,
    status: appeal.status,
    decisionReason: appeal.decisionReason,
    createdAt: appeal.createdAt.toISOString(),
    reviewedAt: appeal.reviewedAt?.toISOString() ?? null,
  };
}

function effectiveVerdictStatus(
  record: DestinationSafetyVerdictRecord,
  now: Date,
): LinkSafetyVerdictStatus {
  if (record.status === "blocked") {
    return "blocked";
  }
  if (
    record.status === "allow" &&
    record.expiresAt !== null &&
    record.expiresAt.getTime() > now.getTime()
  ) {
    return "safe";
  }
  return "unknown";
}

function toStatusItem(
  record: DestinationSafetyVerdictRecord,
  appeal: LinkSafetyAppealRecord | undefined,
  now: Date,
): DestinationSafetyStatusItem {
  return {
    destination: record.targetUrl,
    status: effectiveVerdictStatus(record, now),
    reasonCode: record.reasonCode,
    flagId: record.flagId,
    checkedAt: record.checkedAt?.toISOString() ?? null,
    expiresAt: record.expiresAt?.toISOString() ?? null,
    appeal: toAppealSummary(appeal),
  };
}

function isUnexpiredAllow(
  record: DestinationSafetyVerdictRecord | undefined,
  now: Date,
): boolean {
  return (
    record !== undefined &&
    record.status === "allow" &&
    record.expiresAt !== null &&
    record.expiresAt.getTime() > now.getTime()
  );
}

function isFreshAllow(
  record: DestinationSafetyVerdictRecord | undefined,
  now: Date,
  recheckAfterHours: number,
): boolean {
  if (!isUnexpiredAllow(record, now) || record?.checkedAt === null) {
    return false;
  }
  const recheckCutoff = now.getTime() - recheckAfterHours * HOURS_TO_MS;
  return (record?.checkedAt?.getTime() ?? 0) >= recheckCutoff;
}

function uniqueUrls(urls: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const trimmed = raw.trim();
    if (trimmed.length > 0 && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function collectRestoreBlockIds(
  document: PageDocumentV1Publish | undefined,
  targetUrl: string,
  appealBlockId: string | null,
  now: Date,
): string[] {
  const blockIds = new Set<string>();
  if (appealBlockId !== null) {
    blockIds.add(appealBlockId);
  }
  if (document !== undefined) {
    for (const entry of collectPublishDestinations(document, now)) {
      if (entry.destination === targetUrl && entry.blockId !== null) {
        blockIds.add(entry.blockId);
      }
    }
  }
  return [...blockIds];
}

function directSafeItem(
  target: string,
  now: Date,
): DestinationSafetyStatusItem {
  return {
    destination: target,
    status: "safe",
    reasonCode: null,
    flagId: null,
    checkedAt: now.toISOString(),
    expiresAt: null,
    appeal: null,
  };
}

function emptyUnknownItem(target: string): DestinationSafetyStatusItem {
  return {
    destination: target,
    status: "unknown",
    reasonCode: null,
    flagId: null,
    checkedAt: null,
    expiresAt: null,
    appeal: null,
  };
}

function mapQueueStatus(status: string | undefined): LinkSafetyVerdictStatus {
  if (status === "allow") return "safe";
  if (status === "blocked") return "blocked";
  return "unknown";
}

/**
 * T07.05 link-safety orchestrator: inspects creator destinations & redirect
 * chains via `@saas/security`, evaluates local + primary threat-list providers,
 * persists owner-scoped verdicts/appeals, gates publish & short links, disables
 * turned-unsafe links on 6-hourly rechecks, notifies creators, and enforces
 * moderation workflows.
 */
export class LinkSafetyService implements PublicationDestinationChecker {
  private readonly db: SafetyDb;
  private readonly primary: PrimarySafetyProvider;
  private readonly supplemental: SupplementalSafetyProvider;
  private readonly inspectChain: ChainInspector;
  private readonly analytics: AnalyticsTracker | undefined;
  private readonly emailEnv: ResendEnv | undefined;
  private readonly emailPost: ResendPoster | undefined;
  private readonly logger: LinkSafetyLogger | undefined;
  private readonly recheckAfterHours: number;
  private readonly allowVerdictHours: number;

  constructor(options: LinkSafetyServiceOptions) {
    this.db = options.db;
    this.primary = options.primary;
    this.supplemental = options.supplemental;
    this.inspectChain = options.inspectChain ?? defaultInspectChain;
    this.analytics = options.analytics;
    this.emailEnv = options.emailEnv;
    this.emailPost = options.emailPost;
    this.logger = options.logger;
    this.recheckAfterHours =
      options.recheckAfterHours ?? limits.safety.recheckHours;
    this.allowVerdictHours =
      options.allowVerdictHours ?? limits.safety.allowVerdictHours;
  }

  private async runChainSafe(targetUrl: string): Promise<ChainCheckOutcome> {
    try {
      return await this.inspectChain(targetUrl);
    } catch (error) {
      return {
        ok: false,
        observedUrls: [targetUrl],
        failureReason:
          error instanceof Error ? error.message : "CHAIN_INSPECTION_FAILED",
      };
    }
  }

  private async checkSingleHop(
    hopUrl: string,
    now: Date,
  ): Promise<ProviderCheckOutcome> {
    const supp = await this.supplemental
      .checkUrl(hopUrl, now)
      .catch((error: unknown) => ({
        verdict: "unknown" as const,
        reason:
          error instanceof Error ? error.message : "supplemental_check_error",
      }));
    if (supp.verdict === "blocked") {
      return supp;
    }
    return this.primary.checkUrl(hopUrl, now).catch((error: unknown) => ({
      verdict: "unknown" as const,
      reason: error instanceof Error ? error.message : "primary_check_error",
    }));
  }

  private async evaluateLiveUrls(
    targetUrl: string,
    now: Date,
  ): Promise<HopEvaluationResult> {
    const chain = await this.runChainSafe(targetUrl);
    const observedUrls = uniqueUrls([targetUrl, ...chain.observedUrls]);
    let unknownReason: string | undefined;

    for (const hopUrl of observedUrls) {
      const outcome = await this.checkSingleHop(hopUrl, now);
      if (outcome.verdict === "blocked") {
        return {
          verdict: "blocked",
          reasonCode: outcome.reasonCode,
          observedUrls,
        };
      }
      if (outcome.verdict === "unknown" && unknownReason === undefined) {
        unknownReason = outcome.reason;
      }
    }

    if (!chain.ok) {
      return {
        verdict: "unknown",
        unknownReason: chain.failureReason ?? unknownReason ?? "chain_failed",
        observedUrls,
      };
    }
    if (unknownReason !== undefined) {
      return { verdict: "unknown", unknownReason, observedUrls };
    }
    if (!isPublishableWebDestination(targetUrl)) {
      return {
        verdict: "unknown",
        unknownReason: "https_required_for_publish",
        observedUrls,
      };
    }
    return { verdict: "allow", observedUrls };
  }

  private async persistBlockedOutcome(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly now: Date;
    readonly disableShortLinks: boolean;
    readonly reasonCode: string;
    readonly observedUrls: readonly string[];
  }): Promise<AppliedEvaluationResult> {
    const recorded = await recordOwnedDestinationSafetyBlocked(this.db, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      reasonCode: input.reasonCode,
      checkedAt: input.now,
      observedUrls: input.observedUrls,
      disableShortLinks: input.disableShortLinks,
    });
    if (!recorded.ok) {
      return {
        status: "unknown",
        disabledLinksCount: 0,
        shouldNotifyCreator: false,
      };
    }
    this.analytics?.trackLinkSafetyBlocked(
      input.userId,
      input.pageId,
      input.reasonCode,
    );
    return {
      status: "blocked",
      disabledLinksCount: recorded.disabledLinks.length,
      shouldNotifyCreator: recorded.disabledLinks.length > 0,
    };
  }

  private async applyLiveEvaluation(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly now: Date;
    readonly disableShortLinks: boolean;
  }): Promise<AppliedEvaluationResult> {
    const evalResult = await this.evaluateLiveUrls(input.targetUrl, input.now);
    if (evalResult.verdict === "blocked") {
      return this.persistBlockedOutcome({
        ...input,
        reasonCode: evalResult.reasonCode ?? "unsafe_destination",
        observedUrls: evalResult.observedUrls,
      });
    }
    if (evalResult.verdict === "unknown") {
      await recordOwnedDestinationSafetyAttemptFailure(this.db, {
        userId: input.userId,
        pageId: input.pageId,
        targetUrl: input.targetUrl,
        attemptedAt: input.now,
        error: evalResult.unknownReason ?? "verification_unavailable",
      });
      return {
        status: "unknown",
        disabledLinksCount: 0,
        shouldNotifyCreator: false,
        unknownReason: evalResult.unknownReason,
      };
    }
    const expiresAt = new Date(
      input.now.getTime() + this.allowVerdictHours * HOURS_TO_MS,
    );
    const allowRes = await recordOwnedDestinationSafetyAllow(this.db, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      checkedAt: input.now,
      expiresAt,
      observedUrls: evalResult.observedUrls,
    });
    if (!allowRes.ok) {
      return {
        status: allowRes.reason === "blocked" ? "blocked" : "unknown",
        disabledLinksCount: 0,
        shouldNotifyCreator: false,
      };
    }
    return {
      status: "safe",
      disabledLinksCount: 0,
      shouldNotifyCreator: false,
    };
  }

  private async notifyCreator(input: {
    readonly email: string;
    readonly subject: string;
    readonly text: string;
  }): Promise<void> {
    if (this.emailEnv === undefined) {
      return;
    }
    await sendPlainEmail(
      { to: input.email, subject: input.subject, text: input.text },
      this.emailEnv,
      this.logger,
      this.emailPost,
    );
  }

  private async resolveSinglePublishDestination(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly targetUrl: string;
    readonly existing: DestinationSafetyVerdictRecord | undefined;
    readonly now: Date;
    readonly recheckAfterHours: number;
  }): Promise<PublicationDestinationVerdict> {
    if (linkDestinationKind(input.targetUrl) !== "web") {
      return "allow";
    }
    if (!isPublishableWebDestination(input.targetUrl)) {
      return "unresolved";
    }
    if (input.existing?.status === "blocked") {
      return "block";
    }
    if (isFreshAllow(input.existing, input.now, input.recheckAfterHours)) {
      return "allow";
    }
    const live = await this.applyLiveEvaluation({
      userId: input.userId,
      pageId: input.pageId,
      targetUrl: input.targetUrl,
      now: input.now,
      disableShortLinks: true,
    });
    if (live.status === "blocked") return "block";
    if (live.status === "safe") return "allow";
    if (
      live.unknownReason !== PRIMARY_UNQUALIFIED_REASON &&
      isUnexpiredAllow(input.existing, input.now)
    ) {
      return "allow";
    }
    return "unresolved";
  }

  /**
   * Implements `PublicationDestinationChecker` for the T07.02 publish pipeline.
   */
  async checkDestinations(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly destinations: readonly string[];
    readonly now: Date;
    readonly recheckAfterHours: number;
    readonly evidenceHours: number;
  }): Promise<ReadonlyMap<string, PublicationDestinationVerdict>> {
    const unique = uniqueUrls(input.destinations);
    if (unique.length === 0) {
      return new Map();
    }
    const existingRows = await findOwnedDestinationSafetyVerdicts(this.db, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrls: unique,
    });
    const existingByUrl = new Map(
      existingRows.map((row) => [row.targetUrl, row]),
    );
    const verdicts = new Map<string, PublicationDestinationVerdict>();
    for (const targetUrl of unique) {
      verdicts.set(
        targetUrl,
        await this.resolveSinglePublishDestination({
          userId: input.userId,
          pageId: input.pageId,
          targetUrl,
          existing: existingByUrl.get(targetUrl),
          now: input.now,
          recheckAfterHours: input.recheckAfterHours,
        }),
      );
    }
    return verdicts;
  }

  private async ensureFreshVerdictsForWebTargets(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly webTargets: readonly string[];
    readonly now: Date;
  }): Promise<void> {
    if (input.webTargets.length === 0) {
      return;
    }
    const existingRows = await findOwnedDestinationSafetyVerdicts(this.db, {
      userId: input.userId,
      pageId: input.pageId,
      targetUrls: input.webTargets,
    });
    const byUrl = new Map(existingRows.map((r) => [r.targetUrl, r]));
    for (const targetUrl of input.webTargets) {
      const existing = byUrl.get(targetUrl);
      if (
        existing?.status !== "blocked" &&
        !isFreshAllow(existing, input.now, this.recheckAfterHours)
      ) {
        await this.applyLiveEvaluation({
          userId: input.userId,
          pageId: input.pageId,
          targetUrl,
          now: input.now,
          disableShortLinks: false,
        });
      }
    }
  }

  async checkPageDestinations(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly destinations: readonly string[];
    readonly now: Date;
  }): Promise<readonly DestinationSafetyStatusItem[]> {
    const page = await findOwnedPageById(this.db, {
      userId: input.userId,
      pageId: input.pageId,
    });
    if (page === undefined) {
      throw new AppError("NOT_FOUND", "Page not found");
    }

    const unique = uniqueUrls(input.destinations);
    const webTargets = unique.filter((t) => linkDestinationKind(t) === "web");
    const directItems = unique
      .filter((t) => linkDestinationKind(t) !== "web")
      .map((t) => directSafeItem(t, input.now));

    await this.ensureFreshVerdictsForWebTargets({
      userId: input.userId,
      pageId: input.pageId,
      webTargets,
      now: input.now,
    });

    const [verdicts, appeals] = await Promise.all([
      findOwnedDestinationSafetyVerdicts(this.db, {
        userId: input.userId,
        pageId: input.pageId,
        targetUrls: webTargets,
      }),
      listOwnedLinkSafetyAppeals(this.db, {
        userId: input.userId,
        pageId: input.pageId,
      }),
    ]);

    const verdictMap = new Map(verdicts.map((v) => [v.targetUrl, v]));
    const appealByFlag = new Map(appeals.map((a) => [a.flagId, a]));
    const webItems = webTargets.map((target) => {
      const row = verdictMap.get(target);
      if (row === undefined) return emptyUnknownItem(target);
      const appeal =
        row.flagId !== null ? appealByFlag.get(row.flagId) : undefined;
      return toStatusItem(row, appeal, input.now);
    });
    return [...webItems, ...directItems];
  }

  async syncDraftDestinations(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly destinations: readonly string[];
    readonly now: Date;
  }): Promise<void> {
    const unique = uniqueUrls(input.destinations).filter(
      (url) => linkDestinationKind(url) === "web",
    );
    await invalidateOwnedDestinationSafetyVerdicts(this.db, {
      userId: input.userId,
      pageId: input.pageId,
      keepTargetUrls: unique,
    });
    await this.ensureFreshVerdictsForWebTargets({
      userId: input.userId,
      pageId: input.pageId,
      webTargets: unique,
      now: input.now,
    });
  }

  async getPageStatus(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  }): Promise<readonly DestinationSafetyStatusItem[]> {
    const page = await findOwnedPageById(this.db, {
      userId: input.userId,
      pageId: input.pageId,
    });
    if (page === undefined) {
      throw new AppError("NOT_FOUND", "Page not found");
    }
    const [verdicts, appeals] = await Promise.all([
      listOwnedPageDestinationSafetyVerdicts(this.db, {
        userId: input.userId,
        pageId: input.pageId,
      }),
      listOwnedLinkSafetyAppeals(this.db, {
        userId: input.userId,
        pageId: input.pageId,
      }),
    ]);
    const appealByFlag = new Map(appeals.map((a) => [a.flagId, a]));
    return verdicts.map((row) =>
      toStatusItem(
        row,
        row.flagId !== null ? appealByFlag.get(row.flagId) : undefined,
        input.now,
      ),
    );
  }

  async submitAppeal(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId?: string | null | undefined;
    readonly destination: string;
    readonly flagId: string;
    readonly note: string;
    readonly now: Date;
  }): Promise<SafetySubmitAppealOutput> {
    if (linkDestinationKind(input.destination) !== "web") {
      throw new AppError(
        "VALIDATION_FAILED",
        "Appeals apply only to external web destinations",
      );
    }
    const page = await findOwnedPageById(this.db, {
      userId: input.userId,
      pageId: input.pageId,
    });
    if (page === undefined) {
      throw new AppError("NOT_FOUND", "Page not found");
    }
    const res = await submitOwnedLinkSafetyAppeal(this.db, {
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

  private async toAdminQueueItem(
    appeal: LinkSafetyAppealRecord,
  ): Promise<SafetyAppealAdminItem> {
    const detail = await findLinkSafetyAppealById(this.db, appeal.id);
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

  async listAppeals(input: {
    readonly status?: "pending" | "approved" | "rejected" | undefined;
    readonly cursor?: string | undefined;
  }): Promise<SafetyListAppealsOutput> {
    const res = await listLinkSafetyAppeals(this.db, {
      status: input.status,
      cursor: input.cursor,
      limit: limits.safety.appealsBatchSize,
    });
    if (!res.ok) {
      throw new AppError("VALIDATION_FAILED", "Invalid pagination cursor");
    }
    const appeals = await Promise.all(
      res.appeals.map((appeal) => this.toAdminQueueItem(appeal)),
    );
    return { appeals, nextCursor: res.nextCursor };
  }

  private async assertAppealReviewable(input: {
    readonly appealId: string;
    readonly flagId: string;
    readonly destination: string;
  }) {
    const detail = await findLinkSafetyAppealById(this.db, input.appealId);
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

  private async prepareAppealApproval(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId: string | null;
    readonly destination: string;
    readonly now: Date;
  }) {
    const liveCheck = await this.evaluateLiveUrls(input.destination, input.now);
    if (liveCheck.verdict !== "allow") {
      throw new AppError(
        "CONFLICT",
        "Destination failed the required fresh safety check and cannot be approved",
      );
    }
    const rawPublished = await findOwnedPagePublishedDocument(this.db, {
      userId: input.userId,
      pageId: input.pageId,
    });
    const parsedPublished = pageDocumentV1PublishSchema.safeParse(rawPublished);
    return {
      checkedAt: input.now,
      expiresAt: new Date(
        input.now.getTime() + this.allowVerdictHours * HOURS_TO_MS,
      ),
      observedUrls: liveCheck.observedUrls,
      restoreBlockIds: collectRestoreBlockIds(
        parsedPublished.success ? parsedPublished.data : undefined,
        input.destination,
        input.blockId,
        input.now,
      ),
    };
  }

  async reviewAppeal(input: {
    readonly reviewerUserId: string;
    readonly appealId: string;
    readonly flagId: string;
    readonly destination: string;
    readonly decision: "approved" | "rejected";
    readonly reason: string;
    readonly now: Date;
  }): Promise<SafetyReviewAppealOutput> {
    const detail = await this.assertAppealReviewable(input);
    const approval =
      input.decision === "approved"
        ? await this.prepareAppealApproval({
            userId: detail.appeal.userId,
            pageId: detail.appeal.pageId,
            blockId: detail.appeal.blockId,
            destination: input.destination,
            now: input.now,
          })
        : undefined;

    const resolved = await resolveLinkSafetyAppeal(this.db, {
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
    const owner = await findUserSessionState(this.db, detail.appeal.userId);
    if (owner !== undefined) {
      await this.notifyCreator({
        email: owner.email,
        subject:
          input.decision === "approved"
            ? `${site.name}: Your link appeal was approved`
            : `${site.name}: Update on your link safety appeal`,
        text:
          input.decision === "approved"
            ? `Your appeal for ${input.destination} on /${detail.pageSlug} was approved (${input.reason}). Any disabled short link has been restored.`
            : `Your appeal for ${input.destination} on /${detail.pageSlug} was not approved (${input.reason}).`,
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

  async recheckDueShortLinks(now: Date = new Date()): Promise<{
    readonly checked: number;
    readonly blocked: number;
    readonly disabledLinks: number;
    readonly notified: number;
  }> {
    const recheckBefore = new Date(
      now.getTime() - this.recheckAfterHours * HOURS_TO_MS,
    );
    const due = await listShortLinksDueForSafetyRecheck(this.db, {
      recheckBefore,
      now,
      limit: limits.safety.recheckBatchSize,
    });
    const dedupedTargets = new Map(
      due.map((row) => [`${row.pageId}\u0000${row.targetUrl}`, row]),
    );
    let checked = 0;
    let blocked = 0;
    let disabledLinks = 0;
    let notified = 0;

    for (const target of dedupedTargets.values()) {
      checked += 1;
      const result = await this.applyLiveEvaluation({
        userId: target.userId,
        pageId: target.pageId,
        targetUrl: target.targetUrl,
        now,
        disableShortLinks: true,
      });
      if (result.status !== "blocked") continue;
      blocked += 1;
      disabledLinks += result.disabledLinksCount;
      if (result.shouldNotifyCreator) {
        await this.notifyCreator({
          email: target.ownerEmail,
          subject: `${site.name}: A link on /${target.pageSlug} was disabled for safety`,
          text: `We detected an unsafe redirect or destination at ${target.targetUrl} on your page /${target.pageSlug}. Its short link has been disabled. Review the link in your dashboard editor or submit a false-positive appeal.`,
        });
        notified += 1;
      }
    }
    return { checked, blocked, disabledLinks, notified };
  }

  async refreshSupplementalFeed(
    now: Date = new Date(),
  ): Promise<SupplementalRefreshResult> {
    if (this.primary.syncThreatLists !== undefined) {
      try {
        await this.primary.syncThreatLists(now);
      } catch (error) {
        this.logger?.warn({
          event: "safety.primary_sync_failed",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (this.supplemental.refresh === undefined) {
      return { ok: true, degraded: false, changed: false, alertSent: false };
    }
    return this.supplemental.refresh(now);
  }
}
