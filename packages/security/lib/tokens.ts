import { randomBytes, randomInt, randomUUID } from "node:crypto";

import { limits } from "@saas/config/limits";
import { customAlphabet } from "nanoid";

/** Randomness reaches the rest of the repo only through these wrappers. */
export { randomBytes, randomInt } from "node:crypto";

/** A globally unique request id; Fastify's default `req-1` counter is not. */
export function newRequestId(): string {
  return randomUUID();
}

/** Length of a public short-link code, fixed by the URL design. */
export const SHORTCODE_LENGTH = 8;

const SHORTCODE_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const DEFAULT_TOKEN_BYTES = 32;

const shortcode = customAlphabet(SHORTCODE_ALPHABET, SHORTCODE_LENGTH);

/**
 * Unpredictable secret material, base64url so it survives a URL, a header and a
 * cookie value without escaping. Randomness comes from the OS entropy pool via
 * `randomBytes`; `Math.random()` is never an option for a credential.
 *
 * 32 bytes matches the 256-bit strength of the SHA-256 family used elsewhere in
 * this package, so a token is never the weakest link in a signature check.
 */
export function newToken(bytes: number = DEFAULT_TOKEN_BYTES): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * The public identifier for a short link. Lowercase base36 keeps it
 * unambiguous in a URL and case-insensitive when a user retypes it.
 *
 * Uniqueness is the database's job — insert under a unique constraint and
 * retry on conflict. A generated code cannot be checked for collisions here.
 */
const DECIMAL_BASE = 10;

export function newNumericOtp(
  digits: number = limits.auth.reauthOtpDigits,
): string {
  const max = DECIMAL_BASE ** digits;
  return String(randomInt(0, max)).padStart(digits, "0");
}

export function newShortcode(): string {
  return shortcode();
}
