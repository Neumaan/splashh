import {
  pageDocumentV1PublishSchema,
  type DestinationSafetyAppealSummary,
  type DestinationSafetyStatusItem,
  type LinkSafetyVerdictStatus,
  type PageDocumentV1Publish,
} from "@saas/api-contract";
import type {
  DestinationSafetyVerdictRecord,
  LinkSafetyAppealRecord,
} from "@saas/db";
import { inspectUserUrlChain } from "@saas/security";

import {
  collectPublishDestinations,
  isPublishableWebDestination,
} from "../publish/destinations";
import type {
  PrimarySafetyProvider,
  ProviderCheckOutcome,
  SupplementalSafetyProvider,
} from "./providers";

export const HOURS_TO_MS = 3_600_000;
export const PRIMARY_UNQUALIFIED_REASON = "primary_provider_unqualified";

export interface ChainCheckOutcome {
  readonly ok: boolean;
  readonly observedUrls: readonly string[];
  readonly failureReason?: string | undefined;
}

export type ChainInspector = (url: string) => Promise<ChainCheckOutcome>;

export interface HopEvaluationResult {
  readonly verdict: "allow" | "blocked" | "unknown";
  readonly chainComplete: boolean;
  readonly reasonCode?: string | undefined;
  readonly unknownReason?: string | undefined;
  readonly observedUrls: readonly string[];
}

export async function defaultInspectChain(
  url: string,
): Promise<ChainCheckOutcome> {
  const result = await inspectUserUrlChain(url);
  return {
    ok: result.complete,
    observedUrls: result.observedUrls.map((entry) => entry.href),
    ...(result.complete ? {} : { failureReason: result.error.reason }),
  };
}

export function uniqueUrls(urls: readonly string[]): string[] {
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

async function runChainSafe(
  inspectChain: ChainInspector,
  targetUrl: string,
): Promise<ChainCheckOutcome> {
  try {
    return await inspectChain(targetUrl);
  } catch (error) {
    return {
      ok: false,
      observedUrls: [targetUrl],
      failureReason:
        error instanceof Error ? error.message : "CHAIN_INSPECTION_FAILED",
    };
  }
}

async function checkSingleHop(
  providers: {
    readonly primary: PrimarySafetyProvider;
    readonly supplemental: SupplementalSafetyProvider;
  },
  hopUrl: string,
  now: Date,
): Promise<ProviderCheckOutcome> {
  const supp = await providers.supplemental
    .checkUrl(hopUrl, now)
    .catch((error: unknown) => ({
      verdict: "unknown" as const,
      reason:
        error instanceof Error ? error.message : "supplemental_check_error",
    }));
  if (supp.verdict === "blocked") {
    return supp;
  }
  return providers.primary.checkUrl(hopUrl, now).catch((error: unknown) => ({
    verdict: "unknown" as const,
    reason: error instanceof Error ? error.message : "primary_check_error",
  }));
}

export async function evaluateLiveUrls(
  deps: {
    readonly inspectChain: ChainInspector;
    readonly primary: PrimarySafetyProvider;
    readonly supplemental: SupplementalSafetyProvider;
  },
  targetUrl: string,
  now: Date,
): Promise<HopEvaluationResult> {
  const chain = await runChainSafe(deps.inspectChain, targetUrl);
  const observedUrls = uniqueUrls([targetUrl, ...chain.observedUrls]);
  let unknownReason: string | undefined;

  for (const hopUrl of observedUrls) {
    const outcome = await checkSingleHop(deps, hopUrl, now);
    if (outcome.verdict === "blocked") {
      return {
        verdict: "blocked",
        chainComplete: chain.ok,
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
      chainComplete: false,
      unknownReason: chain.failureReason ?? unknownReason ?? "chain_failed",
      observedUrls,
    };
  }
  if (unknownReason !== undefined) {
    return {
      verdict: "unknown",
      chainComplete: true,
      unknownReason,
      observedUrls,
    };
  }
  if (!isPublishableWebDestination(targetUrl)) {
    return {
      verdict: "unknown",
      chainComplete: false,
      unknownReason: "https_required_for_publish",
      observedUrls,
    };
  }
  return { verdict: "allow", chainComplete: true, observedUrls };
}

export function isUnexpiredAllow(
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

export function isFreshAllow(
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

export function toStatusItem(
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

export function directSafeItem(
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

export function emptyUnknownItem(target: string): DestinationSafetyStatusItem {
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

export function mapQueueStatus(
  status: string | undefined,
): LinkSafetyVerdictStatus {
  if (status === "allow") return "safe";
  if (status === "blocked") return "blocked";
  return "unknown";
}

export function collectRestoreBlockIds(
  rawPublished: unknown,
  targetUrl: string,
  appealBlockId: string | null,
  now: Date,
): string[] {
  const parsedPublished = pageDocumentV1PublishSchema.safeParse(rawPublished);
  const document: PageDocumentV1Publish | undefined = parsedPublished.success
    ? parsedPublished.data
    : undefined;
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
