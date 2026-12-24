import { randomBytes, randomInt, randomUUID, createHash } from "node:crypto";

import { limits } from "@saas/config/limits";
import { customAlphabet } from "nanoid";

/** Randomness reaches the rest of the repo only through these wrappers. */
export { randomBytes, randomInt } from "node:crypto";

/** A globally unique request id; Fastify's default `req-1` counter is not. */
export function newRequestId(): string {
  return randomUUID();
}

/**
 * Stable SHA-256 hex digest for immutable snapshot comparison (T07.02). The
 * caller canonicalizes JSON before hashing; cryptography stays in this package.
 */
export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

const UUID_BYTES = 16;
const UUID_VERSION_OFFSET = 6;
const UUID_VARIANT_OFFSET = 8;
const UUID_V7_VERSION = 0x70;
const UUID_V7_VARIANT = 0x80;
const UUID_V7_LOW_NIBBLE = 0x0f;
const UUID_RAND_LOW_MASK = 0x3f;
const UUID_GROUP_LENGTHS = [8, 4, 4, 4, 12] as const;
const MS_UPPER_DIVISOR = 2 ** 32;

/**
 * A UUIDv7 string generated locally from the OS entropy pool: a 48-bit
 * millisecond timestamp prefix followed by random bits, in the canonical
 * 8-4-4-4-12 form. Postgres defaults ids with its own `uuidv7()`; this wrapper
 * serves the app-side ids that must exist before a row is written (D234).
 */
export function newUuidv7(timestampMs: number = Date.now()): string {
  const bytes = randomBytes(UUID_BYTES);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint16(0, Math.floor(timestampMs / MS_UPPER_DIVISOR));
  view.setUint32(2, timestampMs % MS_UPPER_DIVISOR);
  view.setUint8(
    UUID_VERSION_OFFSET,
    (view.getUint8(UUID_VERSION_OFFSET) & UUID_V7_LOW_NIBBLE) | UUID_V7_VERSION,
  );
  view.setUint8(
    UUID_VARIANT_OFFSET,
    (view.getUint8(UUID_VARIANT_OFFSET) & UUID_RAND_LOW_MASK) | UUID_V7_VARIANT,
  );

  const hex = bytes.toString("hex");
  const groups: string[] = [];
  let offset = 0;
  for (const length of UUID_GROUP_LENGTHS) {
    groups.push(hex.slice(offset, offset + length));
    offset += length;
  }
  return groups.join("-");
}

/** Length of a public short-link code, config-owned from `@saas/config`. */
export const SHORTCODE_LENGTH = limits.shortLinks.codeLength;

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
