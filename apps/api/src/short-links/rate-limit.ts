import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  type LimiterCheck,
  type LimiterDecision,
  type RateLimitResult,
  type RateLimitTelemetry,
} from "@saas/security";

/** T07.03 in-memory per-IP redirect limit (limits.rate.redirect). */
const MILLISECONDS_PER_SECOND = 1000;
const DEFAULT_WINDOW_MS =
  limits.rate.redirect.windowSeconds * MILLISECONDS_PER_SECOND;

export interface MemoryRedirectLimiterInput {
  readonly limitPerMinute: number;
  readonly nowMs: () => number;
  readonly windowMs?: number;
}

/**
 * Sliding window kept in instance memory only (D114 store `memory`). A key is
 * already salted/HMACed by `buildRateLimitKey`; raw IPs never enter the map.
 */
export function createMemoryRedirectCheck(
  input: MemoryRedirectLimiterInput,
): LimiterCheck {
  const windowMs = input.windowMs ?? DEFAULT_WINDOW_MS;
  const hits = new Map<string, number[]>();
  return (key: string): Promise<LimiterDecision> => {
    const now = input.nowMs();
    const cutoff = now - windowMs;
    const active = (hits.get(key) ?? []).filter((at) => at > cutoff);
    if (active.length >= input.limitPerMinute) {
      hits.set(key, active);
      const oldest = active[0] ?? now;
      return Promise.resolve({ success: false, reset: oldest + windowMs });
    }
    active.push(now);
    hits.set(key, active);
    return Promise.resolve({ success: true, reset: now + windowMs });
  };
}

export interface RedirectLimiterOptions extends MemoryRedirectLimiterInput {
  readonly salt: string;
  readonly telemetry: RateLimitTelemetry;
}

/**
 * Returns a limiter keyed by the salted per-IP digest, wrapped in the shared
 * sliding-window contract and fail-open policy. A blocked result carries only
 * Retry-After, never X-RateLimit-* headers.
 */
export function createRedirectLimiter(
  options: RedirectLimiterOptions,
): (ip: string, nowMs: number) => Promise<RateLimitResult> {
  const limit = slidingWindow(createMemoryRedirectCheck(options));
  const guarded = failOpen(limit, options.telemetry);
  return (ip, nowMs) => {
    const key = buildRateLimitKey({
      route: routes.public.shortLink(":code"),
      identity: ip,
      salt: options.salt,
    });
    return guarded(key, nowMs);
  };
}
