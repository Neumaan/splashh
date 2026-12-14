import type { SlugValidation } from "./types";

/** D96: a slug is 3-30 characters of lowercase a-z0-9-. */
export const SLUG_MIN_LENGTH = 3;
export const SLUG_MAX_LENGTH = 30;

/**
 * Only brand, impersonation and system names. Product routes such as `pricing`
 * and `blog` are safe under `/@` and must not appear here (D96, N3).
 */
export const RESERVED_SLUGS = [
  "admin",
  "administrator",
  "root",
  "mod",
  "moderator",
  "staff",
  "team",
  "official",
  "verified",
  "support",
  "help",
  "security",
  "abuse",
  "billing",
  "payments",
  "legal",
  "privacy",
  "terms",
  "dmca",
  "copyright",
  "splashh",
  "splash",
  "www",
  "mail",
  "email",
  "api",
  "app",
] as const;

const SLUG_CHARS = /^[a-z0-9-]+$/u;
const DOUBLE_HYPHEN = /--/u;
const ALL_DIGITS = /^[0-9]+$/u;
const RESERVED = new Set<string>(RESERVED_SLUGS);

/**
 * A creator-chosen slug is valid only if it cannot impersonate a brand or a
 * system name and cannot be confused with another slug. Matching is exact and
 * case-insensitive for the reserved list; the slug itself is stored lowercase.
 */
export function validateSlug(value: string): SlugValidation {
  if (value.length < SLUG_MIN_LENGTH) {
    return { valid: false, reason: "too-short" };
  }
  if (value.length > SLUG_MAX_LENGTH) {
    return { valid: false, reason: "too-long" };
  }
  if (!SLUG_CHARS.test(value)) {
    return { valid: false, reason: "bad-characters" };
  }
  if (value.startsWith("-")) {
    return { valid: false, reason: "leading-hyphen" };
  }
  if (value.endsWith("-")) {
    return { valid: false, reason: "trailing-hyphen" };
  }
  if (DOUBLE_HYPHEN.test(value)) {
    return { valid: false, reason: "double-hyphen" };
  }
  if (ALL_DIGITS.test(value)) {
    return { valid: false, reason: "all-digits" };
  }
  if (RESERVED.has(value.toLowerCase())) {
    return { valid: false, reason: "reserved" };
  }
  return { valid: true };
}
