import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Inbound webhook signatures are HMAC-SHA256 over the raw request body, hex
 * encoded. Both comparisons here are constant time: a caller must not be able
 * to learn the expected digest one byte at a time from response timing.
 */
const HMAC_ALGORITHM = "sha256";
const UTF8 = "utf8";
const HEX = "hex";
const BASE64URL = "base64url";
const HEX_CHARS_PER_BYTE = 2;
/**
 * `Buffer.from(value, "hex")` silently stops at the first invalid character and
 * returns whatever decoded before it, so `"<real digest>zz"` would decode to
 * the real digest and be accepted. Anything that is not strictly hex is
 * rejected before decoding.
 */
const HEX_ONLY = /^[0-9a-f]+$/i;

function constantTimeEquals(left: Uint8Array, right: Uint8Array): boolean {
  // `timingSafeEqual` throws a RangeError on unequal lengths, so the length is
  // compared first. Length is not secret; the bytes are.
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function decodeHex(value: string): Buffer | null {
  if (value.length % HEX_CHARS_PER_BYTE !== 0 || !HEX_ONLY.test(value)) {
    return null;
  }
  return Buffer.from(value, HEX);
}

/**
 * Compares two strings in constant time. Equal length is a precondition of the
 * underlying primitive, so unequal strings return early instead of throwing.
 */
export function safeEqual(a: string, b: string): boolean {
  return constantTimeEquals(Buffer.from(a, UTF8), Buffer.from(b, UTF8));
}

export function hashOtpCode(code: string, salt: string): string {
  return createHmac(HMAC_ALGORITHM, salt).update(code, UTF8).digest(HEX);
}

/**
 * Deterministic HMAC-derived public capability token. The service stores only
 * a hash of the result, so retries can recompute the same follow-up reference
 * without persisting a plaintext copy. Purpose separation prevents a token
 * derived for one flow from being accepted by another.
 */
export function deriveHmacToken(
  secret: string,
  purpose: string,
  value: string,
): string {
  return createHmac(HMAC_ALGORITHM, secret)
    .update(`${purpose}\u0000${value}`, UTF8)
    .digest(BASE64URL);
}

/**
 * Verifies an HMAC-SHA256 signature over `payload`. A malformed signature is an
 * authentication failure like any other, so it returns `false` and never throws.
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
): boolean {
  const expected = createHmac(HMAC_ALGORITHM, secret)
    .update(payload, UTF8)
    .digest();
  const received = decodeHex(signature);
  if (received === null) {
    return false;
  }
  return constantTimeEquals(expected, received);
}

