import { createHmac } from "node:crypto";

import { defaults } from "@saas/config/defaults";

import { safeEqual } from "./hmac";
import { newToken } from "./tokens";

/**
 * Signed form timing token (D99). Bounds come from `@saas/config/defaults`, so
 * the 2 s / 30 min policy is a config PR rather than a code edit. The honeypot
 * stays alongside it; this is one signal, not the only one.
 */
const ENCODING: BufferEncoding = "base64url";
const UTF8: BufferEncoding = "utf8";
const SIGNING_ALGORITHM = "sha256";
const JTI_BYTES = 16;
const TOKEN_PARTS = 2;
const MILLISECONDS_PER_SECOND = 1000;

interface TimingClaims {
  readonly issuedAt: number;
  readonly jti: string;
}

function sign(body: string, secret: string): string {
  return createHmac(SIGNING_ALGORITHM, secret)
    .update(body, UTF8)
    .digest(ENCODING);
}

export function issueTimingToken(secret: string, issuedAt: number): string {
  const claims: TimingClaims = { issuedAt, jti: newToken(JTI_BYTES) };
  const body = Buffer.from(JSON.stringify(claims), UTF8).toString(ENCODING);
  return `${body}.${sign(body, secret)}`;
}

/**
 * Refuses a token signed with the wrong key, an altered body, a submission
 * faster than the minimum fill, or one older than the maximum age.
 */
export function verifyTimingToken(
  token: string,
  secret: string,
  filledAt: number,
  now: number,
): boolean {
  const parts = token.split(".");
  if (parts.length !== TOKEN_PARTS) {
    return false;
  }
  const [body, signature] = parts;
  if (body === undefined || signature === undefined) {
    return false;
  }
  if (!safeEqual(signature, sign(body, secret))) {
    return false;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, ENCODING).toString(UTF8)) as unknown;
  } catch {
    return false;
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("issuedAt" in parsed) ||
    typeof parsed.issuedAt !== "number" ||
    !("jti" in parsed) ||
    typeof parsed.jti !== "string"
  ) {
    return false;
  }
  const claims: TimingClaims = { issuedAt: parsed.issuedAt, jti: parsed.jti };

  const minFillMs =
    defaults.timingToken.minFillSeconds * MILLISECONDS_PER_SECOND;
  const maxAgeMs = defaults.timingToken.maxAgeSeconds * MILLISECONDS_PER_SECOND;
  const age = now - claims.issuedAt;
  const fill = filledAt - claims.issuedAt;
  return age >= 0 && age <= maxAgeMs && fill >= minFillMs;
}
