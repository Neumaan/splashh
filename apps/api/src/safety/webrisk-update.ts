import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  applyPrimaryFeedDiff,
  findMatchingSafetyFeedEntries,
  listSafetyFeedStatesByKind,
  readSafetyFeedState,
  recordSafetyFeedFailure,
} from "@saas/db";
import { UpstreamError, safeFetch } from "@saas/errors";
import { scrubSensitive } from "@saas/security";
import { z } from "zod";

import { buildUrlHashCandidates, type UrlHashCandidate } from "./url-hash";

export type SafetyDb = Parameters<typeof applyPrimaryFeedDiff>[0];

export type ProviderCheckOutcome =
  | { readonly verdict: "allow" }
  | { readonly verdict: "blocked"; readonly reasonCode: string }
  | { readonly verdict: "unknown"; readonly reason: string };

export interface PrimarySafetyProvider {
  checkUrl(url: string, now?: Date): Promise<ProviderCheckOutcome>;
  syncThreatLists?(now?: Date): Promise<void>;
}

export interface SupplementalRefreshResult {
  readonly ok: boolean;
  readonly degraded: boolean;
  readonly changed: boolean;
  readonly alertSent: boolean;
}

export interface SupplementalSafetyProvider {
  checkUrl(url: string, now?: Date): Promise<ProviderCheckOutcome>;
  refresh?(now?: Date): Promise<SupplementalRefreshResult>;
}

export interface SafetyHttpResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export interface SafetyHttpClient {
  get(
    url: string,
    options?: {
      headers?: Record<string, string>;
      searchParams?: Record<string, string>;
      throwHttpErrors?: boolean;
    },
  ): Promise<SafetyHttpResponse>;
}

const DEFAULT_THREAT_TYPES = [
  "MALWARE",
  "SOCIAL_ENGINEERING",
  "UNWANTED_SOFTWARE",
] as const;

const PREFIX_BYTES = 4;
const HOURS_TO_MS = 3_600_000;
const MINUTES_TO_MS = 60_000;
const HTTP_OK_MIN = 200;
const HTTP_REDIRECT_MIN = 300;

const computeDiffSchema = z.object({
  responseType: z.enum(["DIFF", "RESET"]).optional(),
  newVersionToken: z.string().optional(),
  recommendedNextDiff: z.string().optional(),
  removals: z
    .object({
      rawIndices: z
        .object({
          indices: z.array(z.number().int().nonnegative()).optional(),
        })
        .optional(),
    })
    .optional(),
  additions: z
    .object({
      rawHashes: z
        .array(
          z.object({
            prefixSize: z.number().int().positive(),
            rawHashes: z.string(),
          }),
        )
        .optional(),
    })
    .optional(),
});

const searchHashesSchema = z.object({
  threats: z
    .array(
      z.object({
        hash: z.string(),
        threatTypes: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

function webRiskFeedKey(threatType: string): string {
  return `webrisk:${threatType}`;
}

function mapThreatTypeToReasonCode(threatType: string | undefined): string {
  switch (threatType) {
    case "MALWARE":
      return "malware";
    case "SOCIAL_ENGINEERING":
      return "phishing";
    case "UNWANTED_SOFTWARE":
      return "unwanted_software";
    default:
      return "unsafe_destination";
  }
}

function decodeHashPrefixes(
  rawHashesList:
    readonly { prefixSize: number; rawHashes: string }[] | undefined,
): string[] {
  if (rawHashesList === undefined) {
    return [];
  }
  const prefixes: string[] = [];
  for (const item of rawHashesList) {
    if (item.prefixSize < PREFIX_BYTES) {
      continue;
    }
    const buf = Buffer.from(item.rawHashes, "base64");
    for (
      let offset = 0;
      offset + item.prefixSize <= buf.byteLength;
      offset += item.prefixSize
    ) {
      prefixes.push(
        buf.subarray(offset, offset + PREFIX_BYTES).toString("hex"),
      );
    }
  }
  return prefixes;
}

function computeValidUntil(
  recommendedNextDiff: string | undefined,
  now: Date,
  fallbackMinutes: number,
  ceilingHours: number,
): Date {
  const ceilingMs = ceilingHours * HOURS_TO_MS;
  const fallbackMs = fallbackMinutes * MINUTES_TO_MS;
  if (recommendedNextDiff !== undefined) {
    const parsed = new Date(recommendedNextDiff);
    const delta = parsed.getTime() - now.getTime();
    if (!Number.isNaN(parsed.getTime()) && delta > 0) {
      return new Date(now.getTime() + Math.min(delta, ceilingMs));
    }
  }
  return new Date(now.getTime() + Math.min(fallbackMs, ceilingMs));
}

function matchFullHashThreat(
  payload: z.infer<typeof searchHashesSchema>,
  candidateByFullHex: ReadonlyMap<string, UrlHashCandidate>,
): ProviderCheckOutcome | undefined {
  for (const threat of payload.threats ?? []) {
    const fullHex = Buffer.from(threat.hash, "base64").toString("hex");
    if (candidateByFullHex.has(fullHex)) {
      return {
        verdict: "blocked",
        reasonCode: mapThreatTypeToReasonCode(threat.threatTypes?.[0]),
      };
    }
  }
  return undefined;
}

export interface WebRiskUpdateProviderOptions {
  readonly db: SafetyDb;
  readonly apiKey: string | undefined;
  readonly qualified: boolean;
  readonly baseUrl?: string | undefined;
  readonly threatTypes?: readonly string[] | undefined;
  readonly httpClient?: SafetyHttpClient | undefined;
}

/**
 * Provider-neutral `PrimarySafetyProvider` backed by Google Web Risk Update API
 * (`threatLists:computeDiff` + `hashes:search`). Fails closed (`unknown`) when
 * unconfigured, commercially unqualified, stale, or encountering upstream errors,
 * and never transmits full destination URLs across the network.
 */
export class WebRiskUpdateProvider implements PrimarySafetyProvider {
  private readonly db: SafetyDb;
  private readonly apiKey: string | undefined;
  private readonly qualified: boolean;
  private readonly baseUrl: string;
  private readonly threatTypes: readonly string[];
  private readonly httpClient: SafetyHttpClient;

  constructor(options: WebRiskUpdateProviderOptions) {
    this.db = options.db;
    this.apiKey =
      options.apiKey !== undefined && options.apiKey.trim().length > 0
        ? options.apiKey.trim()
        : undefined;
    this.qualified = options.qualified;
    const rawBase = options.baseUrl?.trim() ?? "";
    this.baseUrl = (
      rawBase.length > 0 ? rawBase : site.endpoints.webRisk
    ).replace(/\/+$/, "");
    this.threatTypes = options.threatTypes ?? DEFAULT_THREAT_TYPES;
    this.httpClient = options.httpClient ?? safeFetch;
  }

  private get feedKeys(): string[] {
    return this.threatTypes.map((type) => webRiskFeedKey(type));
  }

  private async syncSingleThreatList(
    threatType: string,
    apiKey: string,
    now: Date,
  ): Promise<void> {
    const feedKey = webRiskFeedKey(threatType);
    const state = await readSafetyFeedState(this.db, feedKey);
    const searchParams: Record<string, string> = { threatType, key: apiKey };
    if (state?.versionToken) {
      searchParams["versionToken"] = state.versionToken;
    }

    try {
      const res = await this.httpClient.get(
        `${this.baseUrl}/v1/threatLists:computeDiff`,
        { searchParams, throwHttpErrors: false },
      );
      if (res.status < HTTP_OK_MIN || res.status >= HTTP_REDIRECT_MIN) {
        throw new UpstreamError(
          undefined,
          `Web Risk computeDiff returned HTTP ${String(res.status)}`,
        );
      }
      const parsed = computeDiffSchema.parse(await res.json());
      const validUntil = computeValidUntil(
        parsed.recommendedNextDiff,
        now,
        limits.safety.primaryFreshnessFallbackMinutes,
        limits.safety.primaryFreshnessCeilingHours,
      );
      await applyPrimaryFeedDiff(this.db, {
        feedKey,
        versionToken: parsed.newVersionToken ?? state?.versionToken ?? "",
        verifiedAt: now,
        validUntil,
        reset: parsed.responseType === "RESET",
        removals: parsed.removals?.rawIndices?.indices ?? [],
        additions: decodeHashPrefixes(parsed.additions?.rawHashes),
        threatType: mapThreatTypeToReasonCode(threatType),
        now,
      });
    } catch (error) {
      await recordSafetyFeedFailure(this.db, {
        feedKey,
        kind: "primary",
        attemptedAt: now,
        error: scrubSensitive(
          error instanceof Error ? error.message : String(error),
        ).slice(0, limits.ops.errorMaxChars),
        degraded: true,
        now,
      });
      throw error;
    }
  }

  async syncThreatLists(now: Date = new Date()): Promise<void> {
    if (this.apiKey === undefined || !this.qualified) {
      return;
    }
    for (const threatType of this.threatTypes) {
      await this.syncSingleThreatList(threatType, this.apiKey, now);
    }
  }

  private async hasFreshPrimaryLists(now: Date): Promise<boolean> {
    const states = await listSafetyFeedStatesByKind(this.db, "primary");
    const byKey = new Map(states.map((row) => [row.feedKey, row]));
    return this.threatTypes.every((threatType) => {
      const state = byKey.get(webRiskFeedKey(threatType));
      return (
        state !== undefined &&
        state.lastVerifiedAt !== null &&
        state.validUntil !== null &&
        state.validUntil.getTime() > now.getTime()
      );
    });
  }

  private async searchCollidingPrefix(
    prefixHex: string,
    apiKey: string,
    candidateByFullHex: ReadonlyMap<string, UrlHashCandidate>,
  ): Promise<ProviderCheckOutcome | undefined> {
    const hashPrefix = Buffer.from(prefixHex, "hex").toString("base64");
    try {
      const res = await this.httpClient.get(
        `${this.baseUrl}/v1/hashes:search`,
        {
          searchParams: {
            hashPrefix,
            threatTypes: this.threatTypes.join(","),
            key: apiKey,
          },
          throwHttpErrors: false,
        },
      );
      if (res.status < HTTP_OK_MIN || res.status >= HTTP_REDIRECT_MIN) {
        return { verdict: "unknown", reason: "primary_lookup_failed" };
      }
      const payload = searchHashesSchema.parse(await res.json());
      return matchFullHashThreat(payload, candidateByFullHex);
    } catch {
      return { verdict: "unknown", reason: "primary_lookup_failed" };
    }
  }

  async checkUrl(
    url: string,
    now: Date = new Date(),
  ): Promise<ProviderCheckOutcome> {
    if (this.apiKey === undefined || !this.qualified) {
      return { verdict: "unknown", reason: "primary_provider_unqualified" };
    }
    if (!(await this.hasFreshPrimaryLists(now))) {
      return { verdict: "unknown", reason: "primary_list_stale" };
    }
    const candidates = buildUrlHashCandidates(url);
    if (candidates.length === 0) {
      return { verdict: "unknown", reason: "unsupported_url" };
    }
    const prefixMatches = await findMatchingSafetyFeedEntries(this.db, {
      feedKeys: this.feedKeys,
      entryKeys: candidates.map((c) => c.prefixHex),
    });
    if (prefixMatches.length === 0) {
      return { verdict: "allow" };
    }

    const candidateByFullHex = new Map(
      candidates.map((c) => [c.fullHashHex, c]),
    );
    const collidingPrefixes = [
      ...new Set(prefixMatches.map((match) => match.entryKey)),
    ];
    for (const prefixHex of collidingPrefixes) {
      const outcome = await this.searchCollidingPrefix(
        prefixHex,
        this.apiKey,
        candidateByFullHex,
      );
      if (outcome !== undefined) {
        return outcome;
      }
    }
    return { verdict: "allow" };
  }
}
