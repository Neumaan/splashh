import { limits } from "./limits";
import { routes } from "./routes";

/**
 * Public profile cache-key rules (Spec 7, D134, T07.01). Source and campaign
 * parameters (`src` including `src=qr`, `fbclid`, `igsh`, `utm_*`) are
 * normalized out so tagged and untagged arrival share one cache entry and one
 * URL purge; other query parameters stay in sorted order so the key is
 * deterministic. Any `v` parameter is stripped and replaced by the deploy id
 * so a new template never serves an old cache entry.
 */

const NORMALIZED_PARAMETERS: ReadonlySet<string> = new Set(
  limits.cache.normalizedQueryParameters.map((name) => name.toLowerCase()),
);
const NORMALIZED_PREFIXES: readonly string[] =
  limits.cache.normalizedQueryPrefixes.map((prefix) => prefix.toLowerCase());

const MILLISECONDS_PER_SECOND = 1000;
const NO_SECONDS = 0;
const CACHE_EDGE_TTL_HEADER = "CDN-Cache-Control";
const CLOUDFLARE_TTL_HEADER = "Cloudflare-CDN-Cache-Control";
const SURROGATE_TTL_HEADER = "Surrogate-Control";
const COMMIT_SHA_PATTERN = /^[0-9a-f]{7,64}$/iu;

/**
 * Normalizes a deployment commit id to the shared short deploy id (D18a,
 * Spec 3). A full hex commit SHA is shortened to the configured length and
 * lowercased; an already-short id is kept; a missing value uses the configured
 * local fallback. The marketing build and the API purge URLs both pass through
 * here so their deploy-versioned keys always match.
 */
export function normalizeDeployId(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return limits.cache.deployIdFallback;
  }
  if (
    COMMIT_SHA_PATTERN.test(trimmed) &&
    trimmed.length > limits.cache.deployIdLength
  ) {
    return trimmed.slice(0, limits.cache.deployIdLength).toLowerCase();
  }
  return trimmed;
}

export function isNormalizedQueryParameter(name: string): boolean {
  const lower = name.toLowerCase();
  if (NORMALIZED_PARAMETERS.has(lower)) {
    return true;
  }
  return NORMALIZED_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/** Returns the retained, deterministically ordered query without `?`. */
export function normalizePublicCacheSearch(search: string): string {
  const params = new URLSearchParams(search);
  const kept: [string, string][] = [];
  for (const [name, value] of params) {
    if (name.toLowerCase() === "v" || isNormalizedQueryParameter(name)) {
      continue;
    }
    kept.push([name, value]);
  }
  kept.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return kept
    .map(
      ([name, value]) =>
        `${encodeURIComponent(name)}=${encodeURIComponent(value)}`,
    )
    .join("&");
}

/**
 * The canonical deploy-versioned profile cache key: apex host (config),
 * `/@{slug}` (routes), `?v=<deployId>`, then any retained normalized query.
 */
export function publicProfileCacheKey(
  marketingOrigin: string,
  slug: string,
  deployId: string,
  search = "",
): string {
  const origin = marketingOrigin.replace(/\/+$/u, "");
  const path = `${origin}${routes.public.creator(slug)}`;
  const version = `v=${encodeURIComponent(normalizeDeployId(deployId))}`;
  const normalized = normalizePublicCacheSearch(search);
  return normalized.length === 0
    ? `${path}?${version}`
    : `${path}?${version}&${normalized}`;
}

/**
 * Five-minute verified-public permission policy (Spec 7, D134, T07.01).
 *
 * A response carries the instant its public status was last verified and the
 * `Age` it inherited from a cached copy. Serving is allowed only while the
 * verified ceiling minus inherited age and elapsed time remains positive.
 * Copying cached HTML never resets `verifiedAtMs`, so it cannot restart the
 * permission. After expiry the caller must re-verify public status; a failed
 * verification produces the denied decision whose headers forbid storing or
 * serving the old HTML.
 *
 * Edge/surrogate metadata is bounded by the remaining verified permission and
 * by the next visibility transition, so cached HTML never outlives either.
 */
export interface PublicPagePermissionInput {
  /** Instant of the last successful public-status verification (ms epoch). */
  readonly verifiedAtMs: number;
  /** Request/serve instant (ms epoch). */
  readonly nowMs: number;
  /** Inherited response Age in whole seconds (defaults to 0). */
  readonly inheritedAgeSeconds?: number | undefined;
  /** Next block visibility boundary (ms epoch), or null when none remains. */
  readonly nextVisibilityTransitionMs?: number | null | undefined;
}

export type PublicPagePermissionReason =
  "invalid-input" | "verification-expired";

export type PublicPageCacheHeaders = Readonly<Record<string, string>>;

export type PublicPagePermissionDecision =
  | {
      readonly allowed: true;
      readonly remainingSeconds: number;
      readonly edgeTtlSeconds: number;
      readonly headers: PublicPageCacheHeaders;
    }
  | {
      readonly allowed: false;
      readonly reason: PublicPagePermissionReason;
      readonly remainingSeconds: 0;
      readonly edgeTtlSeconds: 0;
      readonly headers: PublicPageCacheHeaders;
    };

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

/** Headers for any strict refusal that must never be stored or served later. */
export function publicPageDeniedHeaders(): PublicPageCacheHeaders {
  return deniedHeaders();
}

function deniedHeaders(): PublicPageCacheHeaders {
  return {
    "Cache-Control": "no-store",
    [CACHE_EDGE_TTL_HEADER]: `max-age=${String(NO_SECONDS)}`,
    [CLOUDFLARE_TTL_HEADER]: `max-age=${String(NO_SECONDS)}`,
    [SURROGATE_TTL_HEADER]: `max-age=${String(NO_SECONDS)}`,
  };
}

function allowedHeaders(edgeTtlSeconds: number): PublicPageCacheHeaders {
  return {
    // Browser responses always revalidate; cached edge copies never outlive
    // the verified public permission.
    "Cache-Control": `max-age=${String(limits.cache.browserTtlSeconds)}, must-revalidate`,
    [CACHE_EDGE_TTL_HEADER]: `max-age=${String(edgeTtlSeconds)}`,
    [CLOUDFLARE_TTL_HEADER]: `max-age=${String(edgeTtlSeconds)}`,
    [SURROGATE_TTL_HEADER]: `max-age=${String(edgeTtlSeconds)}`,
  };
}

function denied(
  reason: PublicPagePermissionReason,
): PublicPagePermissionDecision {
  return {
    allowed: false,
    reason,
    remainingSeconds: 0,
    edgeTtlSeconds: 0,
    headers: deniedHeaders(),
  };
}

export function publicPagePermission(
  input: PublicPagePermissionInput,
): PublicPagePermissionDecision {
  const inheritedAgeSeconds = input.inheritedAgeSeconds ?? NO_SECONDS;
  if (
    !isFiniteNumber(input.verifiedAtMs) ||
    !isFiniteNumber(input.nowMs) ||
    !isFiniteNumber(inheritedAgeSeconds) ||
    inheritedAgeSeconds < NO_SECONDS
  ) {
    return denied("invalid-input");
  }
  const elapsedMs = Math.max(NO_SECONDS, input.nowMs - input.verifiedAtMs);
  const elapsedSeconds = Math.ceil(elapsedMs / MILLISECONDS_PER_SECOND);
  const remainingSeconds =
    limits.cache.verifiedPublicCeilingSeconds -
    inheritedAgeSeconds -
    elapsedSeconds;
  if (remainingSeconds <= NO_SECONDS) {
    return denied("verification-expired");
  }
  let edgeTtlSeconds = Math.min(remainingSeconds, limits.cache.edgeTtlSeconds);
  const transition = input.nextVisibilityTransitionMs;
  if (transition !== undefined && transition !== null) {
    if (!isFiniteNumber(transition)) {
      return denied("invalid-input");
    }
    // Floor (never ceil) so a cached copy cannot outlive the visibility
    // boundary by up to one second.
    const transitionRemainingSeconds = Math.max(
      NO_SECONDS,
      Math.floor((transition - input.nowMs) / MILLISECONDS_PER_SECOND),
    );
    edgeTtlSeconds = Math.min(edgeTtlSeconds, transitionRemainingSeconds);
  }
  return {
    allowed: true,
    remainingSeconds,
    edgeTtlSeconds,
    headers: allowedHeaders(edgeTtlSeconds),
  };
}

/**
 * Refresh permission only after a fresh successful public-status check. A
 * failed check can never extend the previous permission and yields the
 * denied/no-store decision.
 */
export function renewPublicPagePermission(input: {
  readonly nowMs: number;
  readonly verificationSucceeded: boolean;
  readonly inheritedAgeSeconds?: number | undefined;
  readonly nextVisibilityTransitionMs?: number | null | undefined;
}): PublicPagePermissionDecision {
  if (!input.verificationSucceeded) {
    return denied("verification-expired");
  }
  return publicPagePermission({
    verifiedAtMs: input.nowMs,
    nowMs: input.nowMs,
    inheritedAgeSeconds: input.inheritedAgeSeconds,
    nextVisibilityTransitionMs: input.nextVisibilityTransitionMs,
  });
}

/** Convenience for HTTP hosts that only need the response header set. */
export function publicPageCacheHeaders(
  decision: PublicPagePermissionDecision,
): PublicPageCacheHeaders {
  return decision.headers;
}
