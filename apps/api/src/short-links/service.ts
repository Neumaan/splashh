import { limits } from "@saas/config/limits";
import type { ShortLinkSourceCategory } from "@saas/config/short-links";
import type { ShortLinkRedirectRecord } from "@saas/db";

import { evaluateShortLinkEligibility } from "./eligibility";
import type { ShortLinkLookupCache } from "./lookup-cache";
import {
  classifyShortLinkSource,
  isBotUserAgent,
  type ShortLinkSignals,
} from "./source";

/**
 * Redirect resolution service for `GET /l/{code}` (T07.03). The lookup cache
 * only holds `code -> linkId`; every hit still reads the current Postgres row
 * and its joined page state. Safety, access, bot and click decisions live here
 * so the Fastify route stays a thin transport adapter.
 */
export interface ShortLinkAccessGate {
  check(input: {
    readonly linkId: string;
    readonly userId: string;
    readonly pageId: string;
  }): Promise<"allow" | "deny" | "unknown">;
}

export interface ShortLinkClickSink {
  record(input: {
    readonly linkId: string;
    readonly source: ShortLinkSourceCategory;
    readonly atMs: number;
  }): void;
}

export interface ShortLinkResolverLogger {
  warn(value: unknown): void;
}

export interface ShortLinkResolverPorts {
  readonly findById: (
    id: string,
    code: string,
  ) => Promise<ShortLinkRedirectRecord | undefined>;
  readonly findByCode: (
    code: string,
  ) => Promise<ShortLinkRedirectRecord | undefined>;
  readonly cache?: ShortLinkLookupCache | undefined;
  readonly accessGate?: ShortLinkAccessGate | undefined;
  readonly clicks?: ShortLinkClickSink | undefined;
  readonly logger?: ShortLinkResolverLogger | undefined;
  readonly nowMs: () => number;
}

export type ShortLinkResolution =
  | { readonly kind: "redirect"; readonly targetUrl: string }
  | { readonly kind: "not_found" }
  | { readonly kind: "evidence_missing" };

const NOT_FOUND: ShortLinkResolution = { kind: "not_found" };
const EVIDENCE_MISSING: ShortLinkResolution = { kind: "evidence_missing" };
const CODE_PATTERN = /^[0-9a-z]+$/u;

/** Bounds the route parameter before any cache or database lookup. */
export function isShortLinkCode(code: string): boolean {
  return (
    code.length === limits.shortLinks.codeLength && CODE_PATTERN.test(code)
  );
}

function warn(
  ports: ShortLinkResolverPorts,
  event: string,
  error: unknown,
): void {
  ports.logger?.warn({
    event,
    error: error instanceof Error ? error.message : "unknown",
  });
}

async function readCache(
  ports: ShortLinkResolverPorts,
  code: string,
): Promise<string | undefined> {
  if (ports.cache === undefined) {
    return undefined;
  }
  try {
    return await ports.cache.get(code);
  } catch (error) {
    warn(ports, "short_links.lookup_cache_read_failed", error);
    return undefined;
  }
}

async function writeCache(
  ports: ShortLinkResolverPorts,
  code: string,
  linkId: string,
): Promise<void> {
  if (ports.cache === undefined) {
    return;
  }
  try {
    await ports.cache.set(code, linkId);
  } catch (error) {
    warn(ports, "short_links.lookup_cache_write_failed", error);
  }
}

async function findRecord(
  ports: ShortLinkResolverPorts,
  code: string,
): Promise<ShortLinkRedirectRecord | undefined> {
  const cachedId = await readCache(ports, code);
  if (cachedId !== undefined) {
    const cached = await ports.findById(cachedId, code);
    if (cached !== undefined) {
      return cached;
    }
  }
  const record = await ports.findByCode(code);
  if (record !== undefined) {
    await writeCache(ports, code, record.id);
  }
  return record;
}

async function accessDecision(
  ports: ShortLinkResolverPorts,
  record: ShortLinkRedirectRecord,
): Promise<"allow" | "deny" | "unknown"> {
  if (ports.accessGate === undefined) {
    return "allow";
  }
  try {
    return await ports.accessGate.check({
      linkId: record.id,
      userId: record.userId,
      pageId: record.pageId,
    });
  } catch (error) {
    warn(ports, "short_links.access_gate_unavailable", error);
    return "unknown";
  }
}

function recordClick(
  ports: ShortLinkResolverPorts,
  record: ShortLinkRedirectRecord,
  signals: ShortLinkSignals,
  atMs: number,
): void {
  if (ports.clicks === undefined || isBotUserAgent(signals.userAgent)) {
    return;
  }
  const source = classifyShortLinkSource(signals);
  try {
    ports.clicks.record({ linkId: record.id, source, atMs });
  } catch (error) {
    warn(ports, "short_links.click_record_failed", error);
  }
}

export async function resolveShortLink(
  code: string,
  signals: ShortLinkSignals,
  ports: ShortLinkResolverPorts,
): Promise<ShortLinkResolution> {
  if (!isShortLinkCode(code)) {
    return NOT_FOUND;
  }
  const record = await findRecord(ports, code);
  if (record === undefined) {
    return NOT_FOUND;
  }
  const eligibility = evaluateShortLinkEligibility(record, ports.nowMs());
  if (eligibility.kind !== "eligible") {
    return eligibility;
  }
  const access = await accessDecision(ports, record);
  if (access === "deny") {
    return NOT_FOUND;
  }
  if (access !== "allow") {
    return EVIDENCE_MISSING;
  }
  recordClick(ports, record, signals, ports.nowMs());
  return { kind: "redirect", targetUrl: eligibility.targetUrl };
}
