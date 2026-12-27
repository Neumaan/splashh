import {
  linkDestinationKind,
  type DestinationSafetyStatusItem,
  type LinkSafetyVerdictStatus,
  type SafetyListAppealsOutput,
  type SafetyReviewAppealOutput,
  type SafetySubmitAppealOutput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  findOwnedDestinationSafetyVerdicts,
  findOwnedPageById,
  invalidateOwnedDestinationSafetyVerdicts,
  listOwnedLinkSafetyAppeals,
  listOwnedPageDestinationSafetyVerdicts,
  listShortLinksDueForSafetyRecheck,
  recordOwnedDestinationSafetyAllow,
  recordOwnedDestinationSafetyAttemptFailure,
  recordOwnedDestinationSafetyBlocked,
  type DestinationSafetyVerdictRecord,
} from "@saas/db";
import { AppError } from "@saas/errors";

import type { ResendEnv, ResendPoster } from "../email/resend-rest";
import type { AnalyticsTracker } from "../observability/posthog";
import { isPublishableWebDestination } from "../publish/destinations";
import type {
  PublicationDestinationChecker,
  PublicationDestinationVerdict,
} from "../publish/ports";
import {
  listLinkAppealsQueue,
  reviewLinkAppeal,
  submitLinkAppeal,
} from "./appeals";
import {
  HOURS_TO_MS,
  PRIMARY_UNQUALIFIED_REASON,
  defaultInspectChain,
  directSafeItem,
  emptyUnknownItem,
  evaluateLiveUrls,
  isFreshAllow,
  isUnexpiredAllow,
  toStatusItem,
  uniqueUrls,
  type ChainCheckOutcome,
  type ChainInspector,
} from "./evaluate";
import { SafetyNotifier } from "./notifications";
import type {
  PrimarySafetyProvider,
  SafetyDb,
  SupplementalRefreshResult,
  SupplementalSafetyProvider,
} from "./providers";

export type { ChainCheckOutcome, ChainInspector };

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

interface AppliedEvaluationResult {
  readonly status: LinkSafetyVerdictStatus;
  readonly chainComplete: boolean;
  readonly disabledLinksCount: number;
  readonly shouldNotifyCreator: boolean;
  readonly unknownReason?: string | undefined;
}

/**
 * T07.05 link-safety orchestrator: coordinates chain/provider evaluation
 * (`./evaluate`), creator notifications (`./notifications`), and appeals
 * (`./appeals`) with owner-scoped verdict persistence, publish gating, and
 * 6-hourly short-link rechecks.
 */
export class LinkSafetyService implements PublicationDestinationChecker {
  private readonly db: SafetyDb;
  private readonly primary: PrimarySafetyProvider;
  private readonly supplemental: SupplementalSafetyProvider;
  private readonly inspectChain: ChainInspector;
  private readonly analytics: AnalyticsTracker | undefined;
  private readonly notifier: SafetyNotifier;
  private readonly recheckAfterHours: number;
  private readonly allowVerdictHours: number;

  constructor(options: LinkSafetyServiceOptions) {
    this.db = options.db;
    this.primary = options.primary;
    this.supplemental = options.supplemental;
    this.inspectChain = options.inspectChain ?? defaultInspectChain;
    this.analytics = options.analytics;
    this.notifier = new SafetyNotifier({
      emailEnv: options.emailEnv,
      emailPost: options.emailPost,
      logger: options.logger,
    });
    this.recheckAfterHours =
      options.recheckAfterHours ?? limits.safety.recheckHours;
    this.allowVerdictHours =
      options.allowVerdictHours ?? limits.safety.allowVerdictHours;
  }

  private evaluateLive(targetUrl: string, now: Date) {
    return evaluateLiveUrls(
      {
        inspectChain: this.inspectChain,
        primary: this.primary,
        supplemental: this.supplemental,
      },
      targetUrl,
      now,
    );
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
        chainComplete: false,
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
      chainComplete: false,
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
    const evalResult = await this.evaluateLive(input.targetUrl, input.now);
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
        chainComplete: evalResult.chainComplete,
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
        chainComplete: false,
        disabledLinksCount: 0,
        shouldNotifyCreator: false,
      };
    }
    return {
      status: "safe",
      chainComplete: true,
      disabledLinksCount: 0,
      shouldNotifyCreator: false,
    };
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
      live.chainComplete &&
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

  submitAppeal(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly blockId?: string | null | undefined;
    readonly destination: string;
    readonly flagId: string;
    readonly note: string;
    readonly now: Date;
  }): Promise<SafetySubmitAppealOutput> {
    return submitLinkAppeal(this.db, input);
  }

  listAppeals(input: {
    readonly status?: "pending" | "approved" | "rejected" | undefined;
    readonly cursor?: string | undefined;
  }): Promise<SafetyListAppealsOutput> {
    return listLinkAppealsQueue(this.db, input);
  }

  reviewAppeal(input: {
    readonly reviewerUserId: string;
    readonly appealId: string;
    readonly flagId: string;
    readonly destination: string;
    readonly decision: "approved" | "rejected";
    readonly reason: string;
    readonly now: Date;
  }): Promise<SafetyReviewAppealOutput> {
    return reviewLinkAppeal(
      {
        db: this.db,
        allowVerdictHours: this.allowVerdictHours,
        notifier: this.notifier,
        evaluateLive: (targetUrl, now) => this.evaluateLive(targetUrl, now),
      },
      input,
    );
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
        await this.notifier.notifyLinkDisabled({
          email: target.ownerEmail,
          slug: target.pageSlug,
          destination: target.targetUrl,
        });
        notified += 1;
      }
    }
    return { checked, blocked, disabledLinks, notified };
  }

  async refreshSupplementalFeed(
    now: Date = new Date(),
  ): Promise<SupplementalRefreshResult> {
    if (this.supplemental.refresh === undefined) {
      return { ok: true, degraded: false, changed: false, alertSent: false };
    }
    return this.supplemental.refresh(now);
  }
}
