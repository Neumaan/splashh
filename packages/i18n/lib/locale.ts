import { site } from "@saas/config/site";

import type { LanguagePolicy } from "./types.ts";

const DEFAULT_FALLBACK_TIMEZONE = "UTC";

/**
 * Returns the platform language policy configured in `@saas/config/site`.
 */
export function getLanguagePolicy(): LanguagePolicy {
  return {
    defaultLocale: site.languages.default,
    supportedLocales: site.languages.supported,
    formattingLocale: site.languages.formattingLocale,
    direction: site.languages.direction,
  };
}

function findExactSupported(
  candidate: string,
  supportedLocales: readonly string[],
): string | undefined {
  const lower = candidate.trim().toLowerCase();
  if (lower.length === 0) {
    return undefined;
  }
  return supportedLocales.find((entry) => entry.toLowerCase() === lower);
}

/**
 * Checks whether `locale` matches one of the configured supported locales.
 * Pseudo-locales are excluded unless explicitly supplied in `supportedLocales`.
 */
export function isSupportedLocale(
  locale: string,
  supportedLocales: readonly string[] = site.languages.supported,
): boolean {
  return findExactSupported(locale, supportedLocales) !== undefined;
}

const PSEUDO_TAG_PATTERN = /(?:^qps-|-xa$|-xb$)/i;

function isPseudoLocaleTag(tag: string): boolean {
  return PSEUDO_TAG_PATTERN.test(tag);
}

function appendUnique(seen: Set<string>, chain: string[], tag: string): void {
  if (!seen.has(tag)) {
    seen.add(tag);
    chain.push(tag);
  }
}

function addLocaleCandidate(
  candidate: string | undefined,
  supportedLocales: readonly string[],
  seen: Set<string>,
  chain: string[],
  allowRegionalOverride: boolean,
): void {
  const trimmed = candidate?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return;
  }
  const exact = findExactSupported(trimmed, supportedLocales);
  if (exact !== undefined) {
    appendUnique(seen, chain, exact);
    return;
  }
  if (allowRegionalOverride && isPseudoLocaleTag(trimmed)) {
    return;
  }
  const dashIndex = trimmed.indexOf("-");
  if (dashIndex <= 0) {
    return;
  }
  const matchedBase = findExactSupported(
    trimmed.slice(0, dashIndex),
    supportedLocales,
  );
  if (matchedBase === undefined) {
    return;
  }
  if (allowRegionalOverride) {
    appendUnique(seen, chain, trimmed);
  }
  appendUnique(seen, chain, matchedBase);
}

/**
 * Resolves a deduplicated fallback locale chain:
 * requested locale (plus base language) -> configured fallback -> English default.
 */
export function resolveLocaleFallbackChain(options?: {
  readonly locale?: string;
  readonly fallbackLocale?: string;
  readonly supportedLocales?: readonly string[];
  readonly defaultLocale?: string;
}): readonly string[] {
  const supportedLocales =
    options?.supportedLocales ?? site.languages.supported;
  const defaultLocale = options?.defaultLocale ?? site.languages.default;
  const seen = new Set<string>();
  const chain: string[] = [];

  addLocaleCandidate(options?.locale, supportedLocales, seen, chain, true);
  addLocaleCandidate(
    options?.fallbackLocale,
    supportedLocales,
    seen,
    chain,
    false,
  );

  appendUnique(seen, chain, defaultLocale);
  return chain;
}

/**
 * Checks whether `timeZone` is a non-empty valid IANA timezone identifier.
 */
export function isValidTimeZone(timeZone: string): boolean {
  const candidate = timeZone.trim();
  if (candidate.length === 0) {
    return false;
  }
  try {
    Intl.DateTimeFormat(site.languages.formattingLocale, {
      timeZone: candidate,
    }).resolvedOptions();
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates an IANA timezone string without throwing; falls back to `UTC` (or `fallbackTimeZone`).
 */
export function normalizeTimeZone(
  timeZone?: string,
  fallbackTimeZone = DEFAULT_FALLBACK_TIMEZONE,
): string {
  const candidate = timeZone?.trim();
  if (candidate !== undefined && isValidTimeZone(candidate)) {
    return candidate;
  }
  return validateFallbackZone(fallbackTimeZone);
}

function validateFallbackZone(fallbackTimeZone: string): string {
  const trimmed = fallbackTimeZone.trim();
  return isValidTimeZone(trimmed) ? trimmed : DEFAULT_FALLBACK_TIMEZONE;
}
