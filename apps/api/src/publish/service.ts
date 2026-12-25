import {
  pageDocumentV1PublishSchema,
  type PageDocumentV1Publish,
  type PagesPublishOutcome,
  type PublishReviewIssue,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  ASYNC_PUBLICATION_STEPS,
  REQUIRED_PUBLICATION_STEPS,
  activateOwnedPublicationRevision,
  advanceOwnedPublicationQueue,
  beginOwnedPublicationRetry,
  beginOwnedPublicationStep,
  completeOwnedPublicationStep,
  expireOwnedPublicationAttempt,
  failOwnedPublicationStep,
  finalizeOwnedPublication,
  findCurrentOwnedPublicationSnapshot,
  findOwnedPagePublicationState,
  findOwnedPublicationSnapshot,
  findPagePromotionLostMediaAssetIds,
  isOwnedPagePublishable,
  recordOwnedPublicationAttempt,
  submitOwnedPagePublication,
  unpublishOwnedPage,
  type OwnedPagePublicationState,
  type PagePublicationSnapshot,
  type PlatformDb,
} from "@saas/db";
import { AppError } from "@saas/errors";

import type { CachePurgerPort, PurgeResult } from "../cache/purge";
import { purgeLostLiveMediaReferences } from "../media/access";
import { collectImagePlacements } from "../media/placements";
import type { AnalyticsTracker } from "../observability/posthog";
import type { AssetReadinessResolver } from "../pages/asset-readiness";
import { collectDocumentReadinessIssues } from "../pages/publish-readiness";
import { pageContentHash } from "./canonical";
import {
  collectPublishDestinations,
  isPublishableWebDestination,
} from "./destinations";
import type {
  PublicationAlertPort,
  PublicationDestinationChecker,
  PublicationDestinationVerdict,
  PublicationEntitlementPort,
  PublicationQueuePort,
  PublicationSchedulerPort,
  ShortLinkProvisioner,
  ShortLinkProvisionResult,
} from "./ports";

export interface PublicationLogger {
  info(value: unknown): void;
  warn(value: unknown): void;
}

export interface PublicationServiceDeps {
  readonly db: PlatformDb;
  readonly analytics?: AnalyticsTracker | undefined;
  readonly cachePurger?: CachePurgerPort | undefined;
  readonly assetReadiness?: AssetReadinessResolver | undefined;
  readonly publicationEntitlement?: PublicationEntitlementPort | undefined;
  readonly destinationSafety?: PublicationDestinationChecker | undefined;
  readonly shortLinks?: ShortLinkProvisioner | undefined;
  readonly publicationQueue?: PublicationQueuePort | undefined;
  readonly publicationScheduler?: PublicationSchedulerPort | undefined;
  readonly alert?: PublicationAlertPort | undefined;
  readonly logger?: PublicationLogger | undefined;
}

export interface PublicationOutcomeResult {
  readonly outcome: PagesPublishOutcome;
  readonly issues: readonly PublishReviewIssue[];
  readonly publication: PagePublicationSnapshot | undefined;
}

interface AttemptOutcome {
  readonly outcome: PagesPublishOutcome;
  readonly issues: readonly PublishReviewIssue[];
}

function attemptIsTerminal(outcome: PagesPublishOutcome): boolean {
  return (
    outcome === "published" || outcome === "failed" || outcome === "blocked"
  );
}

interface EntitlementCheck {
  readonly entitled: boolean;
  readonly reason: string;
}

const DEFAULT_ENTITLEMENT_REASON = "entitlement.inactive";

function truncatedField(field: string): string {
  return field.slice(0, limits.content.reviewFieldMaxChars);
}

async function checkEntitlement(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<EntitlementCheck> {
  const port = deps.publicationEntitlement;
  if (port === undefined) {
    return { entitled: false, reason: "entitlement.unavailable" };
  }
  try {
    const verdict = await port.evaluatePublicationEntitlement(input);
    if (verdict.entitled) {
      return { entitled: true, reason: "" };
    }
    return {
      entitled: false,
      reason:
        verdict.reason.length > 0 ? verdict.reason : DEFAULT_ENTITLEMENT_REASON,
    };
  } catch {
    return { entitled: false, reason: "entitlement.unavailable" };
  }
}

type PublishDestination = ReturnType<typeof collectPublishDestinations>[number];

function splitPublishDestinations(
  destinations: readonly PublishDestination[],
): {
  readonly insecure: ReadonlySet<string>;
  readonly eligible: readonly string[];
} {
  const insecure = new Set<string>();
  const eligible: string[] = [];
  for (const entry of destinations) {
    if (isPublishableWebDestination(entry.destination)) {
      eligible.push(entry.destination);
    } else {
      insecure.add(entry.destination);
    }
  }
  return { insecure, eligible };
}

async function loadDestinationVerdicts(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  unique: readonly string[],
): Promise<ReadonlyMap<string, PublicationDestinationVerdict>> {
  const checker = deps.destinationSafety;
  if (checker === undefined || unique.length === 0) {
    return new Map();
  }
  try {
    return await checker.checkDestinations({
      userId: input.userId,
      pageId: input.pageId,
      destinations: unique,
      now: input.now,
      recheckAfterHours: limits.publish.destinationRecheckHours,
      evidenceHours: limits.publish.destinationEvidenceHours,
    });
  } catch {
    return new Map();
  }
}

function destinationIssueFor(
  entry: PublishDestination,
  insecure: ReadonlySet<string>,
  verdicts: ReadonlyMap<string, PublicationDestinationVerdict>,
): PublishReviewIssue | undefined {
  if (insecure.has(entry.destination)) {
    return {
      kind: "destination",
      blockId: entry.blockId,
      field: truncatedField(entry.field),
      reason: "destination_safety.insecure",
    };
  }
  const verdict = verdicts.get(entry.destination);
  if (verdict === "allow") {
    return undefined;
  }
  return {
    kind: "destination",
    blockId: entry.blockId,
    field: truncatedField(entry.field),
    reason:
      verdict === "block"
        ? "destination_safety.blocked"
        : "destination_safety.unverified",
  };
}

async function checkDestinationSafety(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly document: PageDocumentV1Publish;
    readonly now: Date;
  },
): Promise<{
  readonly ok: boolean;
  readonly issues: readonly PublishReviewIssue[];
}> {
  const destinations = collectPublishDestinations(input.document, input.now);
  if (destinations.length === 0) {
    return { ok: true, issues: [] };
  }
  const { insecure, eligible } = splitPublishDestinations(destinations);
  const verdicts = await loadDestinationVerdicts(deps, input, [
    ...new Set(eligible),
  ]);
  const issues: PublishReviewIssue[] = [];
  for (const entry of destinations) {
    const issue = destinationIssueFor(entry, insecure, verdicts);
    if (issue !== undefined) {
      issues.push(issue);
    }
  }
  return { ok: issues.length === 0, issues };
}

async function purgeSlugWithResult(
  deps: PublicationServiceDeps,
  slug: string,
): Promise<PurgeResult> {
  const purger = deps.cachePurger;
  if (purger === undefined) {
    return { status: "disabled", reason: "cache.purge.not_configured" };
  }
  try {
    return await purger.purgeSlug(slug);
  } catch {
    return { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
  }
}

async function purgeMediaWithResult(
  deps: PublicationServiceDeps,
  assetIds: readonly string[],
  pageSlugs: readonly string[],
): Promise<PurgeResult> {
  const purger = deps.cachePurger;
  if (purger?.purgeMediaAssets === undefined) {
    return { status: "disabled", reason: "cache.media_purge.not_configured" };
  }
  try {
    return await purger.purgeMediaAssets(assetIds, pageSlugs);
  } catch {
    return { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
  }
}

function purgeFailureReason(prefix: string, purge: PurgeResult): string {
  if (purge.status === "disabled") {
    return `${prefix}_disabled:${purge.reason}`;
  }
  if (purge.status === "failed") {
    return `${prefix}_failed:${purge.code}`;
  }
  return prefix;
}

async function runShortLinks(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly revisionId: string;
    readonly document: PageDocumentV1Publish;
    readonly now: Date;
  },
): Promise<ShortLinkProvisionResult> {
  const port = deps.shortLinks;
  if (port === undefined) {
    return { ok: false, reason: "short_links.unavailable" };
  }
  try {
    return await port.ensureShortLinks(input);
  } catch {
    return { ok: false, reason: "short_links.unavailable" };
  }
}

async function alertAsyncEnqueueFailure(
  deps: PublicationServiceDeps,
  input: {
    readonly pageId: string;
    readonly publicationId: string;
    readonly kind: string;
  },
): Promise<void> {
  deps.logger?.warn({
    event: "publish.async_enqueue_failed",
    pageId: input.pageId,
    publicationId: input.publicationId,
    kind: input.kind,
  });
  try {
    await deps.alert?.alert({
      subject: "Publication side-effect enqueue failed",
      text: `publication ${input.publicationId} ${input.kind} could not be enqueued`,
      runId: `publication:${input.publicationId}:${input.kind}`,
    });
  } catch {
    deps.logger?.warn({
      event: "publish.async_enqueue_alert_failed",
      pageId: input.pageId,
      publicationId: input.publicationId,
      kind: input.kind,
    });
  }
}

async function enqueueAsyncKind(
  deps: PublicationServiceDeps,
  queue: PublicationQueuePort,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly kind: "share_image" | "sitemap";
  },
): Promise<void> {
  for (let attempt = 0; attempt <= limits.ops.jobs.retries; attempt += 1) {
    try {
      await queue.enqueue(input);
      return;
    } catch {
      if (attempt === limits.ops.jobs.retries) {
        await alertAsyncEnqueueFailure(deps, input);
      }
    }
  }
}

async function enqueueAsyncSteps(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
  },
): Promise<void> {
  const queue = deps.publicationQueue;
  if (queue === undefined) {
    deps.logger?.warn({
      event: "publish.async_queue_unconfigured",
      pageId: input.pageId,
      publicationId: input.publicationId,
    });
    return;
  }
  for (const kind of ASYNC_PUBLICATION_STEPS) {
    await enqueueAsyncKind(deps, queue, { ...input, kind });
  }
}

interface AttemptInput {
  readonly userId: string;
  readonly pageId: string;
  readonly publicationId: string;
  readonly now: Date;
}

type RequiredPublicationStep = (typeof REQUIRED_PUBLICATION_STEPS)[number];

interface AttemptContext {
  readonly input: AttemptInput;
  readonly snapshot: PagePublicationSnapshot;
  readonly document: PageDocumentV1Publish;
  readonly deadline: Date | null;
}

type PreparedAttempt =
  | { readonly ready: false; readonly outcome: AttemptOutcome }
  | {
      readonly ready: true;
      readonly snapshot: PagePublicationSnapshot;
      readonly document: PageDocumentV1Publish;
      readonly deadline: Date | null;
    };

function failedAttempt(): AttemptOutcome {
  return { outcome: "failed", issues: [] };
}

function publishingAttempt(): AttemptOutcome {
  return { outcome: "publishing", issues: [] };
}

function staleAttempt(): AttemptOutcome {
  return { outcome: "stale", issues: [] };
}

function budgetExpired(deadline: Date | null, now: Date): boolean {
  return deadline !== null && deadline.getTime() <= now.getTime();
}

async function expireAndFail(
  deps: PublicationServiceDeps,
  input: AttemptInput,
  reason: string,
): Promise<AttemptOutcome> {
  await expireOwnedPublicationAttempt(deps.db, { ...input, reason });
  return failedAttempt();
}

async function validateAttemptSnapshot(
  deps: PublicationServiceDeps,
  input: AttemptInput,
  snapshot: PagePublicationSnapshot,
): Promise<
  | { readonly ok: false; readonly outcome: AttemptOutcome }
  | { readonly ok: true; readonly document: PageDocumentV1Publish }
> {
  if (
    !(await isOwnedPagePublishable(deps.db, {
      userId: input.userId,
      pageId: input.pageId,
    }))
  ) {
    return {
      ok: false,
      outcome: await expireAndFail(deps, input, "lifecycle_ineligible"),
    };
  }
  const entitlement = await checkEntitlement(deps, input);
  if (!entitlement.entitled) {
    return {
      ok: false,
      outcome: await expireAndFail(
        deps,
        input,
        `entitlement_denied:${entitlement.reason}`,
      ),
    };
  }
  const parsed = pageDocumentV1PublishSchema.safeParse(
    snapshot.revision.document,
  );
  if (!parsed.success) {
    return {
      ok: false,
      outcome: await expireAndFail(deps, input, "invalid_snapshot"),
    };
  }
  return { ok: true, document: parsed.data };
}

async function prepareAttempt(
  deps: PublicationServiceDeps,
  input: AttemptInput,
): Promise<PreparedAttempt> {
  const snapshot = await findOwnedPublicationSnapshot(deps.db, input);
  if (snapshot === undefined) {
    return { ready: false, outcome: staleAttempt() };
  }
  if (snapshot.publication.status !== "publishing") {
    const outcome =
      snapshot.publication.status === "published"
        ? "already_published"
        : "stale";
    return { ready: false, outcome: { outcome, issues: [] } };
  }
  const deadline = snapshot.publication.attemptDeadlineAt;
  if (budgetExpired(deadline, input.now)) {
    return {
      ready: false,
      outcome: await expireAndFail(deps, input, "automatic_budget_exhausted"),
    };
  }
  if (!(await recordOwnedPublicationAttempt(deps.db, input))) {
    return { ready: false, outcome: staleAttempt() };
  }
  const validated = await validateAttemptSnapshot(deps, input, snapshot);
  if (!validated.ok) {
    return { ready: false, outcome: validated.outcome };
  }
  return { ready: true, snapshot, document: validated.document, deadline };
}

async function runShortLinksStep(
  deps: PublicationServiceDeps,
  context: AttemptContext,
): Promise<AttemptOutcome | undefined> {
  const { input, snapshot, document } = context;
  const result = await runShortLinks(deps, {
    userId: input.userId,
    pageId: input.pageId,
    revisionId: snapshot.revision.id,
    document,
    now: input.now,
  });
  if (!result.ok) {
    await failOwnedPublicationStep(deps.db, {
      ...input,
      kind: "short_links",
      error: `short_links:${result.reason}`,
    });
    return publishingAttempt();
  }
  await completeOwnedPublicationStep(deps.db, {
    ...input,
    kind: "short_links",
  });
  return undefined;
}

async function purgePromotionLostMedia(
  deps: PublicationServiceDeps,
  context: AttemptContext,
  lostMediaAssetIds: readonly string[],
): Promise<AttemptOutcome | undefined> {
  if (lostMediaAssetIds.length === 0) {
    return undefined;
  }
  const mediaPurge = await purgeMediaWithResult(deps, lostMediaAssetIds, [
    context.snapshot.page.slug,
  ]);
  if (mediaPurge.status === "sent") {
    return undefined;
  }
  await failOwnedPublicationStep(deps.db, {
    ...context.input,
    kind: "origin_activation",
    error: purgeFailureReason("media_purge", mediaPurge),
  });
  return publishingAttempt();
}

async function recheckActivationEligibility(
  deps: PublicationServiceDeps,
  input: AttemptInput,
): Promise<string | undefined> {
  if (
    !(await isOwnedPagePublishable(deps.db, {
      userId: input.userId,
      pageId: input.pageId,
    }))
  ) {
    return "lifecycle_ineligible";
  }
  const recheck = await checkEntitlement(deps, input);
  return recheck.entitled ? undefined : `entitlement_denied:${recheck.reason}`;
}

function revisionMediaPlacements(
  document: PageDocumentV1Publish,
): readonly { readonly assetId: string; readonly blockId: string }[] {
  return collectImagePlacements(document).flatMap((placement) =>
    placement.blockId === undefined
      ? []
      : [{ assetId: placement.assetId, blockId: placement.blockId }],
  );
}

function destinationRefusalError(
  issues: readonly PublishReviewIssue[],
): string {
  const details = issues.map(
    (issue) =>
      `${issue.reason ?? "destination_unverified"}@${issue.blockId ?? "page"}:${issue.field}`,
  );
  return `destination_refused:${details.join(",")}`;
}

async function failOriginActivation(
  deps: PublicationServiceDeps,
  input: AttemptInput,
  error: string,
  outcome: AttemptOutcome,
): Promise<AttemptOutcome> {
  await failOwnedPublicationStep(deps.db, {
    ...input,
    kind: "origin_activation",
    error,
  });
  await expireOwnedPublicationAttempt(deps.db, { ...input, reason: error });
  return outcome;
}

async function runOriginActivationStep(
  deps: PublicationServiceDeps,
  context: AttemptContext,
): Promise<AttemptOutcome | undefined> {
  const { input, document } = context;
  const ineligible = await recheckActivationEligibility(deps, input);
  if (ineligible !== undefined) {
    return failOriginActivation(deps, input, ineligible, failedAttempt());
  }
  const destinationCheck = await checkDestinationSafety(deps, {
    userId: input.userId,
    pageId: input.pageId,
    document,
    now: input.now,
  });
  if (!destinationCheck.ok) {
    return failOriginActivation(
      deps,
      input,
      destinationRefusalError(destinationCheck.issues),
      {
        outcome: "blocked",
        issues: destinationCheck.issues,
      },
    );
  }
  // Purge media whose last live reference this activation will remove before
  // removing it, so a failed purge blocks activation and can be retried while
  // the old live placements still exist (T06.11/T07.02).
  const placements = revisionMediaPlacements(document);
  const lostMediaAssetIds = await findPagePromotionLostMediaAssetIds(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    placements,
  });
  const mediaOutcome = await purgePromotionLostMedia(
    deps,
    context,
    lostMediaAssetIds,
  );
  if (mediaOutcome !== undefined) {
    return mediaOutcome;
  }
  const activation = await activateOwnedPublicationRevision(deps.db, {
    ...input,
    placements,
  });
  return activation === "activated" ? undefined : staleAttempt();
}

async function refuseBlockedDestinationsBeforeSideEffects(
  deps: PublicationServiceDeps,
  input: AttemptInput,
  document: PageDocumentV1Publish,
): Promise<AttemptOutcome | undefined> {
  const destinations = await checkDestinationSafety(deps, {
    userId: input.userId,
    pageId: input.pageId,
    document,
    now: input.now,
  });
  if (destinations.ok) {
    return undefined;
  }
  return failOriginActivation(
    deps,
    input,
    destinationRefusalError(destinations.issues),
    {
      outcome: "blocked",
      issues: destinations.issues,
    },
  );
}

async function runCachePurgeStep(
  deps: PublicationServiceDeps,
  context: AttemptContext,
): Promise<AttemptOutcome | undefined> {
  const purge = await purgeSlugWithResult(deps, context.snapshot.page.slug);
  if (purge.status !== "sent") {
    const error = purgeFailureReason("cache_purge", purge);
    await failOwnedPublicationStep(deps.db, {
      ...context.input,
      kind: "cache_purge",
      error,
    });
    return publishingAttempt();
  }
  await completeOwnedPublicationStep(deps.db, {
    ...context.input,
    kind: "cache_purge",
  });
  return undefined;
}

type RequiredStepRunner = (
  deps: PublicationServiceDeps,
  context: AttemptContext,
) => Promise<AttemptOutcome | undefined>;

const REQUIRED_STEP_RUNNERS: Record<
  RequiredPublicationStep,
  RequiredStepRunner
> = {
  short_links: runShortLinksStep,
  origin_activation: runOriginActivationStep,
  cache_purge: runCachePurgeStep,
};

async function runPossibleRequiredStep(
  deps: PublicationServiceDeps,
  context: AttemptContext,
  kind: RequiredPublicationStep,
): Promise<AttemptOutcome | undefined> {
  const existing = context.snapshot.steps.find((step) => step.kind === kind);
  if (existing?.status === "completed") {
    return undefined;
  }
  if (budgetExpired(context.deadline, context.input.now)) {
    return expireAndFail(deps, context.input, "automatic_budget_exhausted");
  }
  const begun = await beginOwnedPublicationStep(deps.db, {
    ...context.input,
    kind,
  });
  if (!begun) {
    return staleAttempt();
  }
  return REQUIRED_STEP_RUNNERS[kind](deps, context);
}

async function confirmPublishedAttempt(
  deps: PublicationServiceDeps,
  input: AttemptInput,
): Promise<AttemptOutcome> {
  const finalized = await finalizeOwnedPublication(deps.db, input);
  if (!finalized.ok) {
    return {
      outcome: finalized.reason === "steps_incomplete" ? "publishing" : "stale",
      issues: [],
    };
  }
  deps.analytics?.trackPagePublished(input.userId, input.pageId);
  await enqueueAsyncSteps(deps, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
  });
  return { outcome: "published", issues: [] };
}

/**
 * Runs one bounded required-step attempt for an already saved revision:
 * short-link targets, then lifecycle/entitlement/destination rechecks and
 * atomic origin activation, then confirmed purge, then confirmation. Completed
 * steps are skipped so a retry resumes only the incomplete work.
 */
async function executeAttempt(
  deps: PublicationServiceDeps,
  input: AttemptInput,
): Promise<AttemptOutcome> {
  const prepared = await prepareAttempt(deps, input);
  if (!prepared.ready) {
    return prepared.outcome;
  }
  const context: AttemptContext = {
    input,
    snapshot: prepared.snapshot,
    document: prepared.document,
    deadline: prepared.deadline,
  };
  const blocked = await refuseBlockedDestinationsBeforeSideEffects(
    deps,
    input,
    prepared.document,
  );
  if (blocked !== undefined) {
    return blocked;
  }
  for (const kind of REQUIRED_PUBLICATION_STEPS) {
    const result = await runPossibleRequiredStep(deps, context, kind);
    if (result !== undefined) {
      return result;
    }
  }
  return confirmPublishedAttempt(deps, input);
}

interface QueuedAttemptOutcome extends AttemptOutcome {
  readonly publicationId: string;
}

/**
 * Starts queued revisions one at a time after the previous revision finishes
 * or exhausts its automatic budget. Returns the last started attempt outcome.
 */
async function drainQueuedAfter(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<QueuedAttemptOutcome | undefined> {
  let last: QueuedAttemptOutcome | undefined;
  for (;;) {
    const advanced = await advanceOwnedPublicationQueue(deps.db, input);
    if (!advanced.ok || advanced.startedPublicationId === undefined) {
      return last;
    }
    const startedPublicationId = advanced.startedPublicationId;
    const attempt = await executeAttempt(deps, {
      ...input,
      publicationId: startedPublicationId,
    });
    last = { ...attempt, publicationId: startedPublicationId };
    if (
      attempt.outcome === "publishing" ||
      attempt.outcome === "stale" ||
      attempt.outcome === "already_published"
    ) {
      return last;
    }
  }
}

async function currentSnapshot(
  deps: PublicationServiceDeps,
  userId: string,
  pageId: string,
): Promise<PagePublicationSnapshot | undefined> {
  return findCurrentOwnedPublicationSnapshot(deps.db, { userId, pageId });
}

const MS_PER_SECOND = 1000;
const AUTOMATIC_RETRY_SLICES = limits.ops.jobs.retries + 1;

/**
 * Bounded automatic attempt cadence derived from the approved 60-second
 * publication budget and the configured job retry count: three retries give
 * four evenly spaced opportunities before the budget expires. Due times align
 * to slices of the active attempt so repeat reads/writes schedule the same
 * event id instead of multiplying follow-ups.
 */
function automaticRetryDelayMs(): number {
  const budgetMs = limits.publish.automaticBudgetSeconds * MS_PER_SECOND;
  return Math.max(1, Math.floor(budgetMs / AUTOMATIC_RETRY_SLICES));
}

function nextAdvanceDueAt(
  publication: PagePublicationSnapshot["publication"],
  now: Date,
): Date {
  const nowMs = now.getTime();
  const deadlineMs = publication.attemptDeadlineAt?.getTime() ?? null;
  if (deadlineMs !== null && nowMs >= deadlineMs) {
    return new Date(nowMs);
  }
  const delayMs = automaticRetryDelayMs();
  const startMs = publication.attemptStartedAt?.getTime() ?? nowMs;
  const elapsedMs = Math.max(0, nowMs - startMs);
  const nextSliceMs = (Math.floor(elapsedMs / delayMs) + 1) * delayMs;
  const dueAtMs = startMs + nextSliceMs;
  return new Date(
    deadlineMs === null ? dueAtMs : Math.min(dueAtMs, deadlineMs),
  );
}

async function ensurePublicationAdvanceScheduled(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<void> {
  const scheduler = deps.publicationScheduler;
  if (scheduler === undefined) {
    return;
  }
  const snapshot = await currentSnapshot(deps, input.userId, input.pageId);
  if (snapshot?.publication.status !== "publishing") {
    return;
  }
  try {
    await scheduler.schedule({
      userId: input.userId,
      pageId: input.pageId,
      dueAt: nextAdvanceDueAt(snapshot.publication, input.now),
    });
  } catch {
    deps.logger?.warn({
      event: "publish.advance_schedule_failed",
      pageId: input.pageId,
    });
  }
}

async function blockedPublishResult(
  deps: PublicationServiceDeps,
  input: { readonly userId: string; readonly pageId: string },
  issues: readonly PublishReviewIssue[],
): Promise<PublicationOutcomeResult> {
  return {
    outcome: "blocked",
    issues,
    publication: await currentSnapshot(deps, input.userId, input.pageId),
  };
}

async function validatePublishDocument(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly document: unknown;
  },
): Promise<
  | { readonly ok: false; readonly result: PublicationOutcomeResult }
  | { readonly ok: true; readonly document: PageDocumentV1Publish }
> {
  const issues = await collectDocumentReadinessIssues(
    deps,
    input.userId,
    input.document,
  );
  if (issues.length > 0) {
    return {
      ok: false,
      result: await blockedPublishResult(deps, input, issues),
    };
  }
  const parsed = pageDocumentV1PublishSchema.safeParse(input.document);
  if (!parsed.success) {
    return {
      ok: false,
      result: await blockedPublishResult(deps, input, [
        { kind: "structural", blockId: null, field: "document" },
      ]),
    };
  }
  return { ok: true, document: parsed.data };
}

async function checkPublishAuthorization(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  document: PageDocumentV1Publish,
): Promise<PublicationOutcomeResult | undefined> {
  const entitlement = await checkEntitlement(deps, input);
  if (!entitlement.entitled) {
    throw new AppError(
      "FORBIDDEN",
      entitlement.reason === "entitlement.unavailable"
        ? "Publication entitlement unavailable"
        : "Active subscription required to publish",
    );
  }
  const destinations = await checkDestinationSafety(deps, {
    userId: input.userId,
    pageId: input.pageId,
    document,
    now: input.now,
  });
  if (!destinations.ok) {
    return blockedPublishResult(deps, input, destinations.issues);
  }
  return undefined;
}

async function publicationAfterNoop(
  deps: PublicationServiceDeps,
  input: { readonly userId: string; readonly pageId: string },
  publicationId: string | null,
): Promise<PagePublicationSnapshot | undefined> {
  if (publicationId === null) {
    return currentSnapshot(deps, input.userId, input.pageId);
  }
  return findOwnedPublicationSnapshot(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId,
  });
}

async function resolveQueuedSubmission(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  submittedPublicationId: string,
): Promise<PublicationOutcomeResult> {
  let queuedAttempt: QueuedAttemptOutcome | undefined;
  const advanced = await advanceOwnedPublicationQueue(deps.db, input);
  if (advanced.ok && advanced.startedPublicationId !== undefined) {
    const startedPublicationId = advanced.startedPublicationId;
    const startedAttempt = await executeAttempt(deps, {
      ...input,
      publicationId: startedPublicationId,
    });
    queuedAttempt = {
      ...startedAttempt,
      publicationId: startedPublicationId,
    };
    if (attemptIsTerminal(startedAttempt.outcome)) {
      const drained = await drainQueuedAfter(deps, input);
      if (drained !== undefined) {
        queuedAttempt = drained;
      }
    }
  }
  const publication = await findOwnedPublicationSnapshot(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: submittedPublicationId,
  });
  if (queuedAttempt?.publicationId === submittedPublicationId) {
    return {
      outcome: queuedAttempt.outcome,
      issues: queuedAttempt.issues,
      publication,
    };
  }
  return { outcome: "queued", issues: [], publication };
}

async function runSubmittedAttempt(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  publicationId: string,
): Promise<PublicationOutcomeResult> {
  const attempt = await executeAttempt(deps, { ...input, publicationId });
  if (attemptIsTerminal(attempt.outcome)) {
    await drainQueuedAfter(deps, input);
  }
  return {
    outcome: attempt.outcome,
    issues: attempt.issues,
    publication: await findOwnedPublicationSnapshot(deps.db, {
      userId: input.userId,
      pageId: input.pageId,
      publicationId,
    }),
  };
}

async function resolveSubmittedPublication(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  publicationId: string,
  queued: boolean,
): Promise<PublicationOutcomeResult> {
  const result = queued
    ? await resolveQueuedSubmission(deps, input, publicationId)
    : await runSubmittedAttempt(deps, input, publicationId);
  await ensurePublicationAdvanceScheduled(deps, input);
  return result;
}

/**
 * `publishPage(pageId)` (T07.02): binding validation, entitlement and
 * exact-destination checks happen before any snapshot write; the submission
 * then either no-ops against the live revision, queues behind active work, or
 * runs its required steps automatically within the configured budget.
 */
export async function publishPage(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly document: unknown;
    readonly now: Date;
  },
): Promise<PublicationOutcomeResult> {
  const ownedPage = await findOwnedPagePublicationState(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  if (ownedPage === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  const validated = await validatePublishDocument(deps, input);
  if (!validated.ok) {
    return validated.result;
  }
  const authorization = await checkPublishAuthorization(
    deps,
    input,
    validated.document,
  );
  if (authorization !== undefined) {
    return authorization;
  }
  const submitted = await submitOwnedPagePublication(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    document: validated.document,
    contentHash: pageContentHash(validated.document),
    now: input.now,
  });
  if (!submitted.ok) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  if (submitted.outcome === "noop") {
    return {
      outcome: "noop",
      issues: [],
      publication: await publicationAfterNoop(
        deps,
        input,
        submitted.publicationId,
      ),
    };
  }
  return resolveSubmittedPublication(
    deps,
    input,
    submitted.publicationId,
    submitted.status === "queued",
  );
}

async function retryStartedQueued(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId?: string | undefined;
    readonly now: Date;
  },
  startedId: string,
): Promise<PublicationOutcomeResult> {
  const attempt = await executeAttempt(deps, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: startedId,
    now: input.now,
  });
  let drained: QueuedAttemptOutcome | undefined;
  if (attemptIsTerminal(attempt.outcome)) {
    const after = await drainQueuedAfter(deps, {
      userId: input.userId,
      pageId: input.pageId,
      now: input.now,
    });
    if (after !== undefined && input.publicationId === undefined) {
      drained = after;
    }
  }
  if (input.publicationId !== undefined && input.publicationId !== startedId) {
    return {
      outcome: "stale",
      issues: [],
      publication: await currentSnapshot(deps, input.userId, input.pageId),
    };
  }
  if (drained !== undefined) {
    return {
      outcome: drained.outcome,
      issues: drained.issues,
      publication: await currentSnapshot(deps, input.userId, input.pageId),
    };
  }
  const publication =
    (await findOwnedPublicationSnapshot(deps.db, {
      userId: input.userId,
      pageId: input.pageId,
      publicationId: startedId,
    })) ?? (await currentSnapshot(deps, input.userId, input.pageId));
  return { outcome: attempt.outcome, issues: attempt.issues, publication };
}

async function finishRetryAction(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  began: {
    readonly action: "attempt" | "stale" | "already_published" | "queued";
    readonly publicationId: string;
  },
): Promise<PublicationOutcomeResult> {
  if (began.action === "stale") {
    return {
      outcome: "stale",
      issues: [],
      publication: await currentSnapshot(deps, input.userId, input.pageId),
    };
  }
  if (began.action === "already_published" || began.action === "queued") {
    return {
      outcome: began.action,
      issues: [],
      publication: await findOwnedPublicationSnapshot(deps.db, {
        userId: input.userId,
        pageId: input.pageId,
        publicationId: began.publicationId,
      }),
    };
  }
  return runSubmittedAttempt(deps, input, began.publicationId);
}

/**
 * Manual retry belongs to its originally saved revision: it expires any
 * exhausted attempt first so queued C takes control, then resumes only the
 * incomplete steps of the target revision. Superseded or newer-backed targets
 * are fenced as stale and cannot alter the live revision.
 */
export async function retryPublication(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId?: string | undefined;
    readonly now: Date;
  },
): Promise<PublicationOutcomeResult> {
  const page = await findOwnedPagePublicationState(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  if (page === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }

  const preAdvance = await advanceOwnedPublicationQueue(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    now: input.now,
  });
  if (preAdvance.ok && preAdvance.startedPublicationId !== undefined) {
    const result = await retryStartedQueued(
      deps,
      input,
      preAdvance.startedPublicationId,
    );
    await ensurePublicationAdvanceScheduled(deps, input);
    return result;
  }

  const began = await beginOwnedPublicationRetry(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    ...(input.publicationId === undefined
      ? {}
      : { publicationId: input.publicationId }),
    now: input.now,
  });
  if (!began.ok) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  const result = await finishRetryAction(deps, input, began);
  await ensurePublicationAdvanceScheduled(deps, input);
  return result;
}

export interface OwnedPublicationStateView {
  readonly page: OwnedPagePublicationState;
  readonly publication: PagePublicationSnapshot | undefined;
}

async function retryPublishingOperation(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
  publicationId: string,
): Promise<void> {
  const snapshot = await findOwnedPublicationSnapshot(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId,
  });
  if (snapshot?.publication.status !== "publishing") {
    return;
  }
  if (
    !snapshot.steps.some((step) => step.required && step.status !== "completed")
  ) {
    return;
  }
  const attempt = await executeAttempt(deps, { ...input, publicationId });
  if (attemptIsTerminal(attempt.outcome)) {
    await drainQueuedAfter(deps, input);
  }
}

/**
 * Dashboard read of the current operation. Reaching or passing the automatic
 * budget expires the attempt and advances queued work; inside the budget an
 * incomplete required step gets another automatic attempt, and a newly started
 * queued revision runs its bounded attempt so C takes control after B exhausts
 * its automatic attempts.
 */
export async function readOwnedPublication(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<OwnedPublicationStateView> {
  const initial = await findOwnedPagePublicationState(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  if (initial === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  const advanced = await advanceOwnedPublicationQueue(deps.db, input);
  if (advanced.ok && advanced.startedPublicationId !== undefined) {
    const attempt = await executeAttempt(deps, {
      ...input,
      publicationId: advanced.startedPublicationId,
    });
    if (attemptIsTerminal(attempt.outcome)) {
      await drainQueuedAfter(deps, input);
    }
  } else if (advanced.ok && advanced.publishingPublicationId !== undefined) {
    await retryPublishingOperation(
      deps,
      input,
      advanced.publishingPublicationId,
    );
  }
  await ensurePublicationAdvanceScheduled(deps, input);
  const page = await findOwnedPagePublicationState(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  if (page === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  return {
    page,
    publication: await currentSnapshot(deps, input.userId, input.pageId),
  };
}

export interface PublicationAdvanceResult {
  readonly advanced: boolean;
}

/**
 * Event-driven continuation for one page: retries an incomplete required step
 * inside the automatic budget, expires an exhausted attempt, starts the next
 * queued revision, and schedules the next bounded follow-up when work remains.
 * Delayed Inngest events replace database polling (D13, D119).
 */
export async function advanceOwnedPublication(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<PublicationAdvanceResult> {
  const advanced = await advanceOwnedPublicationQueue(deps.db, input);
  if (!advanced.ok) {
    return { advanced: false };
  }
  const targetPublicationId =
    advanced.startedPublicationId ?? advanced.publishingPublicationId;
  if (targetPublicationId !== undefined) {
    const attempt = await executeAttempt(deps, {
      ...input,
      publicationId: targetPublicationId,
    });
    if (attemptIsTerminal(attempt.outcome)) {
      await drainQueuedAfter(deps, input);
    }
  }
  await ensurePublicationAdvanceScheduled(deps, input);
  return { advanced: targetPublicationId !== undefined };
}

export type UnpublishPageResult =
  | { readonly ok: false; readonly reason: "not_found" }
  | {
      readonly ok: true;
      readonly slug: string;
      readonly purged: PurgeResult;
    };

/**
 * Unpublish fences queued/publishing/failed work, clears the live snapshot
 * fields atomically and uses the same confirmed purge path as publish.
 */
export async function unpublishPage(
  deps: PublicationServiceDeps,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  },
): Promise<UnpublishPageResult> {
  const result = await unpublishOwnedPage(deps.db, input);
  if (!result.ok) {
    return result;
  }
  let purged: PurgeResult;
  try {
    const released = await purgeLostLiveMediaReferences(deps.db, {
      userId: input.userId,
      assetIds: result.liveAssetIds,
      pageSlugs: [result.slug],
      cachePurger: deps.cachePurger,
    });
    purged = released.purge ?? (await purgeSlugWithResult(deps, result.slug));
  } catch {
    purged = { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
  }
  if (purged.status !== "sent") {
    deps.logger?.warn({
      event: "pages.unpublish_purge_incomplete",
      pageId: result.pageId,
      purge: purged,
    });
  }
  return { ok: true, slug: result.slug, purged };
}
