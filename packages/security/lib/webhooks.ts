import { limits } from "@saas/config/limits";
import { createHmac, timingSafeEqual } from "node:crypto";

import { DodoPayments } from "dodopayments";

/** Resend signs the exact bytes with Svix v1 over `${id}.${timestamp}.${body}`. */
const SVIX_ALGORITHM = "sha256";
const SVIX_PREFIX = "v1,";
/** Svix secrets are `whsec_` plus base64; the HMAC key is the decoded bytes. */
const SVIX_SECRET_PREFIX = "whsec_";
const SECONDS_TO_MS = 1000;

/**
 * `unwrap` is an instance method and the SDK refuses to construct without a
 * bearer token, even though verification never uses it. The sentinel is never
 * sent and is not a secret (O-S3-02).
 */
const dodoWebhooks = new DodoPayments({
  bearerToken: "webhook-verification-only",
});

export interface ReplayWindow {
  /** The provider event id, which is also the dedupe key. */
  id: string;
  /** Unix seconds from `svix-timestamp`. */
  timestamp: string;
  /** One or more `v1,` signatures from `svix-signature`. */
  signature: string;
  /** Raw request bytes — never re-serialized JSON. */
  rawBody: Buffer;
  secret: string;
  /** Replay tolerance; defaults to config (D141). */
  windowSeconds?: number;
  /** Injected clock for a deterministic test; defaults to now. */
  nowMs?: number;
}

function svixKey(secret: string): Buffer {
  const encoded = secret.startsWith(SVIX_SECRET_PREFIX)
    ? secret.slice(SVIX_SECRET_PREFIX.length)
    : secret;
  return Buffer.from(encoded, "base64");
}

/** HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`, keyed by the decoded secret. */
function svixDigest(input: {
  id: string;
  timestamp: string;
  rawBody: Buffer;
  secret: string;
}): Buffer {
  const signed = Buffer.concat([
    Buffer.from(`${input.id}.${input.timestamp}.`, "utf8"),
    input.rawBody,
  ]);
  return createHmac(SVIX_ALGORITHM, svixKey(input.secret))
    .update(signed)
    .digest();
}

/** The exact `v1,` value a Resend/Svix request carries for these bytes. */
export function signSvixPayload(input: {
  id: string;
  timestamp: string;
  rawBody: Buffer;
  secret: string;
}): string {
  return `${SVIX_PREFIX}${svixDigest(input).toString("base64")}`;
}

/**
 * A Svix-compatible HMAC-SHA256 verifier over raw bytes. Every candidate
 * signature is compared in constant time; a stale timestamp, malformed header
 * or bad signature is simply `false`, never a thrown error.
 */
export function verifyResendSignature(input: ReplayWindow): boolean {
  const { id, timestamp, signature, rawBody, secret } = input;
  const nowMs = input.nowMs ?? Date.now();
  const seconds = Number(timestamp);
  if (!Number.isInteger(seconds) || seconds <= 0) {
    return false;
  }
  const windowMs =
    (input.windowSeconds ?? limits.webhooks.replayWindowSeconds) *
    SECONDS_TO_MS;
  if (Math.abs(nowMs - seconds * SECONDS_TO_MS) > windowMs) {
    return false;
  }

  const expected = svixDigest({ id, timestamp, rawBody, secret });
  return signature.split(" ").some((candidate) => {
    if (!candidate.startsWith(SVIX_PREFIX)) {
      return false;
    }
    const encoded = candidate.slice(SVIX_PREFIX.length);
    if (encoded.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(encoded)) {
      return false;
    }
    const received = Buffer.from(encoded, "base64");
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  });
}

export interface DodoVerification {
  /** Raw request bytes — never re-serialized JSON. */
  rawBody: Buffer;
  /** Every request header, lower-cased by Fastify. */
  headers: Record<string, string>;
  secret: string;
}

/**
 * Dodo uses Standard Webhooks, so the SDK owns the header names, the signed
 * content and the five-minute tolerance (D141, O-S3-02). A malformed or stale
 * request is `false`, never a thrown error.
 */
export function verifyDodoSignature(input: DodoVerification): boolean {
  try {
    dodoWebhooks.webhooks.unwrap(input.rawBody.toString("utf8"), {
      headers: input.headers,
      key: input.secret,
    });
    return true;
  } catch {
    return false;
  }
}

/** Scrubs personal data and secrets from Sentry events and breadcrumbs. */
function scrubUnknown(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, "[EMAIL]")
      .replace(/\bBearer\s+\S+/giu, "Bearer [TOKEN]")
      .replace(/\bsp1\.[A-Za-z0-9._-]+/gu, "sp1.[TOKEN]")
      .replace(/\bsk_[A-Za-z0-9_]+/gu, "sk_[TOKEN]")
      .replace(/\bre_[A-Za-z0-9_]+/gu, "re_[TOKEN]")
      .replace(/\bwhsec_[A-Za-z0-9_+/=-]+/gu, "whsec_[TOKEN]");
  }
  if (Array.isArray(value)) {
    return value.map(scrubSensitive);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        /(?:password|token|secret|authorization|cookie|api[-_]?key|svix-signature|webhook-signature)/iu.test(
          key,
        )
          ? "[REDACTED]"
          : scrubSensitive(child),
      ]),
    );
  }
  return value;
}

/**
 * The scrubber preserves the shape of its input; the generic lets every app
 * pass a Sentry event or breadcrumb without a narrowing assertion at the call
 * site. The single cast is the boundary between `unknown` traversal and the
 * caller's type.
 */
export function scrubSensitive<T>(value: T): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- shape-preserving scrub; the cast is the unknown traversal boundary
  return scrubUnknown(value) as T;
}
