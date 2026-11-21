import { createHmac } from "node:crypto";

import { safeEqual } from "./hmac";
import { newToken } from "./tokens";

/**
 * Signed tokens for booking links, unsubscribe, confirmation and lead-magnet
 * downloads. A token carries a purpose so one flow's link cannot be used in
 * another, an expiry, and a unique `jti` that the consuming spec uses for
 * single-use enforcement. This package only supplies the id.
 */
const ENCODING: BufferEncoding = "base64url";
const UTF8: BufferEncoding = "utf8";
const SIGNATURE_ALGORITHM = "sha256";
const TOKEN_PARTS = 2;
const JTI_BYTES = 16;

export interface TokenClaims {
  readonly purpose: string;
  readonly exp: number;
  readonly jti: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export type TokenIssue = Omit<TokenClaims, "exp" | "jti"> & {
  readonly ttlSeconds: number;
};

export class TokenError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TokenError";
  }
}

function sign(data: string, secret: string): string {
  return createHmac(SIGNATURE_ALGORITHM, secret)
    .update(data, UTF8)
    .digest(ENCODING);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseClaims(body: string): TokenClaims {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, ENCODING).toString(UTF8)) as unknown;
  } catch (error) {
    throw new TokenError("Malformed token payload", { cause: error });
  }
  if (!isRecord(parsed)) {
    throw new TokenError("Malformed token payload");
  }
  const { purpose, exp, jti, payload } = parsed;
  if (
    typeof purpose !== "string" ||
    typeof exp !== "number" ||
    typeof jti !== "string" ||
    !isRecord(payload)
  ) {
    throw new TokenError("Malformed token payload");
  }
  return { purpose, exp, jti, payload };
}

export function issueToken(
  issue: TokenIssue,
  secret: string,
  now: number,
): string {
  const claims: TokenClaims = {
    purpose: issue.purpose,
    exp: now + issue.ttlSeconds,
    jti: newToken(JTI_BYTES),
    payload: issue.payload,
  };
  const body = Buffer.from(JSON.stringify(claims), UTF8).toString(ENCODING);
  return `${body}.${sign(body, secret)}`;
}

export function verifyToken(
  token: string,
  secret: string,
  purpose: string,
  now: number,
): TokenClaims {
  const parts = token.split(".");
  if (parts.length !== TOKEN_PARTS) {
    throw new TokenError("Malformed token");
  }
  const [body, signature] = parts;
  if (body === undefined || signature === undefined) {
    throw new TokenError("Malformed token");
  }
  if (!safeEqual(signature, sign(body, secret))) {
    throw new TokenError("Invalid signature");
  }

  const claims = parseClaims(body);
  if (claims.purpose !== purpose) {
    throw new TokenError("Wrong token purpose");
  }
  if (now >= claims.exp) {
    throw new TokenError("Token expired");
  }
  return claims;
}
