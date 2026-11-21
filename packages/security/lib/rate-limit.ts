import { createHmac } from "node:crypto";

import { ERROR_CODES } from "@saas/errors";

/**
 * Rate-limit primitives (D85-D87, D114). No Fastify dependency and no mounted
 * hook: the API's preHandler lands in Spec 4. Every ceiling and window comes
 * from `@saas/config/limits`; callers pass the values in.
 */
const HASH_ALGORITHM = "sha256";
const HASH_ENCODING: BufferEncoding = "base64url";
const DIGEST_LENGTH = 21;
const UTF8: BufferEncoding = "utf8";
const KEY_SEPARATOR = ":";
const RETRY_AFTER_HEADER = "Retry-After";
const MILLISECONDS_PER_SECOND = 1000;

export interface RateLimitKeyInput {
  readonly route: string;
  /** The raw IP or email. It is HMAC-salted and never stored in Redis. */
  readonly identity: string;
  readonly salt: string;
  readonly userOrCreatorId?: string;
  readonly formId?: string;
}

/** route + HMAC(identity) + id + form id — no raw IP or email ever leaves here. */
export function buildRateLimitKey(input: RateLimitKeyInput): string {
  const digest = createHmac(HASH_ALGORITHM, input.salt)
    .update(input.identity, UTF8)
    .digest(HASH_ENCODING)
    .slice(0, DIGEST_LENGTH);
  return [input.route, digest, input.userOrCreatorId, input.formId]
    .filter((part): part is string => part !== undefined)
    .join(KEY_SEPARATOR);
}

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly status?: number;
  readonly code?: "RATE_LIMITED";
  readonly message?: string;
  readonly retryAfter?: number;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface LimiterDecision {
  readonly success: boolean;
  /** Epoch milliseconds at which the current window resets. */
  readonly reset: number;
}

/** The seam the @upstash/ratelimit adapter satisfies. */
export type LimiterCheck = (key: string) => Promise<LimiterDecision>;

/**
 * A sliding-window wrapper: the limiter owns the algorithm, this function owns
 * the contract. A blocked request gets 429, RATE_LIMITED, a generic message and
 * only Retry-After — never X-RateLimit-* headers.
 */
export function slidingWindow(check: LimiterCheck) {
  return async function limit(
    key: string,
    now: number,
  ): Promise<RateLimitResult> {
    const decision = await check(key);
    if (decision.success) {
      return { allowed: true };
    }
    const retryAfter = Math.max(
      1,
      Math.ceil((decision.reset - now) / MILLISECONDS_PER_SECOND),
    );
    return {
      allowed: false,
      status: ERROR_CODES.RATE_LIMITED.status,
      code: "RATE_LIMITED",
      message: ERROR_CODES.RATE_LIMITED.meaning,
      retryAfter,
      headers: { [RETRY_AFTER_HEADER]: String(retryAfter) },
    };
  };
}

export interface RateLimitTelemetry {
  captureException(error: unknown): void;
  warnThrottled(message: string): void;
}

/**
 * Fail open on a limiter/Redis error: report it, warn at most once a minute,
 * and allow the request. A provider outage must not become a product outage.
 */
export function failOpen(
  check: (key: string, now: number) => Promise<RateLimitResult>,
  telemetry: RateLimitTelemetry,
): (key: string, now: number) => Promise<RateLimitResult> {
  return async function guarded(key, now) {
    try {
      return await check(key, now);
    } catch (error) {
      telemetry.captureException(error);
      telemetry.warnThrottled("rate limiter unavailable; failing open");
      return { allowed: true };
    }
  };
}

/** A warn sink that emits at most once per window, with an injectable clock. */
export function throttledWarning(windowMs: number, now: () => number) {
  let last = -Infinity;
  return function warn(message: string): void {
    const current = now();
    if (current - last >= windowMs) {
      last = current;
      console.warn(message);
    }
  };
}
