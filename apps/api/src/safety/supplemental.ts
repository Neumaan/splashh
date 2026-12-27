import { limits } from "@saas/config/limits";
import {
  findMatchingSafetyFeedEntries,
  readSafetyFeedState,
  recordSafetyFeedFailure,
  replaceSupplementalFeedEntries,
  upsertSafetyFeedVerified,
  type SafetyFeedStateRecord,
} from "@saas/db";
import { PayloadTooLargeError, UpstreamError, safeFetch } from "@saas/errors";
import { scrubSensitive } from "@saas/security";
import { z } from "zod";

import { apiTranslator } from "../messages";
import { buildSupplementalKeys } from "./url-hash";
import type {
  ProviderCheckOutcome,
  SafetyDb,
  SafetyHttpClient,
  SafetyHttpResponse,
  SupplementalRefreshResult,
  SupplementalSafetyProvider,
} from "./webrisk-update";

const SUPPLEMENTAL_FEED_KEY = "supplemental:blocklist";
const HTTP_NOT_MODIFIED = 304;
const HTTP_OK = 200;
const HOURS_TO_MS = 3_600_000;

const supplementalFeedSchema = z.object({
  version: z.string().max(limits.safety.supplementalVersionMaxChars).optional(),
  entries: z.array(
    z.object({
      key: z.string().min(1).max(limits.content.destinationChars),
      threatType: z
        .string()
        .min(1)
        .max(limits.safety.reasonCodeMaxChars)
        .default("blocklist_match"),
    }),
  ),
});

export type SafetyOpsAlertSender = (input: {
  readonly subject: string;
  readonly text: string;
  readonly runId: string;
}) => Promise<boolean | void>;

export interface SupplementalBlocklistProviderOptions {
  readonly db: SafetyDb;
  readonly feedUrl: string | undefined;
  readonly feedToken?: string | undefined;
  readonly httpClient?: SafetyHttpClient | undefined;
  readonly sendAlert?: SafetyOpsAlertSender | undefined;
  readonly degradedAfterHours?: number | undefined;
  readonly maxBytes?: number | undefined;
}

/**
 * Supplemental curated URL/host blocklist refreshed hourly.
 *
 * - Updates `lastVerifiedAt` on both content updates (`200`) and verified
 *   unchanged responses (`304` or matching version/ETag).
 * - Continues enforcing previously known entries even when degraded/stale.
 * - Stops supplying allow evidence once older than `degradedAfterHours` (24h)
 *   and triggers a single ops alert via `sendAlert` until recovered.
 */
export class SupplementalBlocklistProvider implements SupplementalSafetyProvider {
  private readonly db: SafetyDb;
  private readonly feedUrl: string | undefined;
  private readonly feedToken: string | undefined;
  private readonly httpClient: SafetyHttpClient;
  private readonly sendAlert: SafetyOpsAlertSender | undefined;
  private readonly degradedAfterHours: number;
  private readonly maxBytes: number;

  constructor(options: SupplementalBlocklistProviderOptions) {
    this.db = options.db;
    const rawUrl = options.feedUrl?.trim() ?? "";
    const rawToken = options.feedToken?.trim() ?? "";
    this.feedUrl = rawUrl.length > 0 ? rawUrl : undefined;
    this.feedToken = rawToken.length > 0 ? rawToken : undefined;
    this.httpClient = options.httpClient ?? safeFetch;
    this.sendAlert = options.sendAlert;
    this.degradedAfterHours =
      options.degradedAfterHours ??
      limits.safety.supplementalDegradedAfterHours;
    this.maxBytes = options.maxBytes ?? limits.safety.supplementalFeedMaxBytes;
  }

  private isFresh(lastVerifiedAt: Date | null, now: Date): boolean {
    if (lastVerifiedAt === null) {
      return false;
    }
    return (
      now.getTime() - lastVerifiedAt.getTime() <=
      this.degradedAfterHours * HOURS_TO_MS
    );
  }

  private requestHeaders(
    existing: SafetyFeedStateRecord | undefined,
  ): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.feedToken !== undefined) {
      headers["authorization"] = `Bearer ${this.feedToken}`;
    }
    if (existing?.versionToken) {
      headers["if-none-match"] = existing.versionToken;
    }
    return headers;
  }

  private async readVerifiedFeed(res: SafetyHttpResponse) {
    if (res.status !== HTTP_OK) {
      throw new UpstreamError(
        undefined,
        `Supplemental feed returned HTTP ${String(res.status)}`,
      );
    }
    const bodyText = await res.text();
    if (Buffer.byteLength(bodyText, "utf8") > this.maxBytes) {
      throw new PayloadTooLargeError(
        "Supplemental feed exceeded maximum byte limit",
      );
    }
    return supplementalFeedSchema.parse(JSON.parse(bodyText));
  }

  private async applyVerifiedResponse(
    res: SafetyHttpResponse,
    existing: SafetyFeedStateRecord | undefined,
    now: Date,
  ): Promise<SupplementalRefreshResult> {
    if (res.status === HTTP_NOT_MODIFIED) {
      await upsertSafetyFeedVerified(this.db, {
        feedKey: SUPPLEMENTAL_FEED_KEY,
        kind: "supplemental",
        versionToken: res.headers.get("etag") ?? existing?.versionToken ?? null,
        verifiedAt: now,
        validUntil: null,
        now,
      });
      return { ok: true, degraded: false, changed: false, alertSent: false };
    }
    const parsed = await this.readVerifiedFeed(res);
    const versionToken =
      res.headers.get("etag") ??
      parsed.version ??
      existing?.versionToken ??
      null;
    if (
      existing !== undefined &&
      versionToken !== null &&
      existing.versionToken === versionToken
    ) {
      await upsertSafetyFeedVerified(this.db, {
        feedKey: SUPPLEMENTAL_FEED_KEY,
        kind: "supplemental",
        versionToken,
        verifiedAt: now,
        validUntil: null,
        now,
      });
      return { ok: true, degraded: false, changed: false, alertSent: false };
    }
    await replaceSupplementalFeedEntries(this.db, {
      feedKey: SUPPLEMENTAL_FEED_KEY,
      versionToken,
      verifiedAt: now,
      entries: parsed.entries.map((entry) => ({
        entryKey: entry.key,
        threatType: entry.threatType,
      })),
      now,
    });
    return { ok: true, degraded: false, changed: true, alertSent: false };
  }

  private async handleFailure(
    error: unknown,
    existing: SafetyFeedStateRecord | undefined,
    now: Date,
  ): Promise<SupplementalRefreshResult> {
    const stale =
      existing?.lastVerifiedAt !== null &&
      existing?.lastVerifiedAt !== undefined &&
      !this.isFresh(existing.lastVerifiedAt, now);
    let alertSent = false;
    let alertSentAt: Date | undefined;
    if (
      stale &&
      existing.degradedAlertedAt === null &&
      this.sendAlert !== undefined
    ) {
      const outcome = await this.sendAlert({
        subject: apiTranslator.format("safety.supplementalStaleSubject"),
        text: apiTranslator.format("safety.supplementalStaleBody", {
          feedKey: SUPPLEMENTAL_FEED_KEY,
          lastVerifiedAt: existing.lastVerifiedAt?.toISOString() ?? "never",
        }),
        runId: `supplemental-safety-${now.toISOString()}`,
      });
      alertSent = outcome !== false;
      if (alertSent) {
        alertSentAt = now;
      }
    }
    await recordSafetyFeedFailure(this.db, {
      feedKey: SUPPLEMENTAL_FEED_KEY,
      kind: "supplemental",
      attemptedAt: now,
      error: scrubSensitive(
        error instanceof Error ? error.message : String(error),
      ).slice(0, limits.ops.errorMaxChars),
      degraded: stale,
      alertSentAt,
      now,
    });
    return { ok: false, degraded: stale, changed: false, alertSent };
  }

  async refresh(now: Date = new Date()): Promise<SupplementalRefreshResult> {
    if (this.feedUrl === undefined) {
      return { ok: true, degraded: false, changed: false, alertSent: false };
    }
    const existing = await readSafetyFeedState(this.db, SUPPLEMENTAL_FEED_KEY);
    try {
      const res = await this.httpClient.get(this.feedUrl, {
        headers: this.requestHeaders(existing),
        throwHttpErrors: false,
      });
      return await this.applyVerifiedResponse(res, existing, now);
    } catch (error) {
      return this.handleFailure(error, existing, now);
    }
  }

  async checkUrl(
    url: string,
    now: Date = new Date(),
  ): Promise<ProviderCheckOutcome> {
    const keys = buildSupplementalKeys(url);
    const matches = await findMatchingSafetyFeedEntries(this.db, {
      feedKeys: [SUPPLEMENTAL_FEED_KEY],
      entryKeys: keys,
    });
    const firstMatch = matches[0];
    if (firstMatch !== undefined) {
      return { verdict: "blocked", reasonCode: firstMatch.threatType };
    }

    const state = await readSafetyFeedState(this.db, SUPPLEMENTAL_FEED_KEY);
    if (state === undefined || !this.isFresh(state.lastVerifiedAt, now)) {
      return { verdict: "unknown", reason: "supplemental_stale" };
    }

    return { verdict: "allow" };
  }
}
