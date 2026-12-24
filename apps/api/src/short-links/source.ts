import { limits } from "@saas/config/limits";
import {
  shortLinkSourcePolicy,
  type ShortLinkSourceCategory,
} from "@saas/config/short-links";
import { site } from "@saas/config/site";

/**
 * Visitor source classification and bot filtering for short links (T07.03,
 * T14.04 confirmed design). Inputs are read transiently and only the
 * normalized category leaves this module; visitor identifiers are never kept.
 */
export interface ShortLinkSignals {
  readonly src?: string | undefined;
  readonly utmSource?: string | undefined;
  readonly referrer?: string | undefined;
  readonly userAgent?: string | undefined;
}

const DIRECT: ShortLinkSourceCategory = "direct";
const OTHER: ShortLinkSourceCategory = "other";
const WWW_PREFIX = "www.";

function bounded(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim().slice(0, limits.shortLinks.signalMaxChars);
  return trimmed.length === 0 ? undefined : trimmed;
}

function categoryFromMap(
  map: Readonly<Record<string, ShortLinkSourceCategory>>,
  key: string,
): ShortLinkSourceCategory | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

const INTERNAL_HOSTS: ReadonlySet<string> = new Set([
  new URL(site.urls.marketing).hostname.toLowerCase(),
  new URL(site.urls.app).hostname.toLowerCase(),
]);

function normalizeHost(host: string): string {
  const lower = host.toLowerCase();
  return lower.startsWith(WWW_PREFIX) ? lower.slice(WWW_PREFIX.length) : lower;
}

type ReferrerOutcome =
  | { readonly kind: "internal" }
  | { readonly kind: "recognized"; readonly category: ShortLinkSourceCategory }
  | { readonly kind: "unknown" };

function classifyReferrer(
  referrer: string | undefined,
  internal: ReadonlySet<string>,
): ReferrerOutcome | undefined {
  const raw = bounded(referrer);
  if (raw === undefined) {
    return undefined;
  }
  let host: string;
  try {
    host = normalizeHost(new URL(raw).hostname);
  } catch {
    return { kind: "unknown" };
  }
  if (internal.has(host)) {
    return { kind: "internal" };
  }
  const category = categoryFromMap(
    shortLinkSourcePolicy.referrerHostCategories,
    host,
  );
  return category === undefined
    ? { kind: "unknown" }
    : { kind: "recognized", category };
}

function inAppCategory(
  userAgent: string | undefined,
): ShortLinkSourceCategory | undefined {
  const raw = bounded(userAgent);
  if (raw === undefined) {
    return undefined;
  }
  const lower = raw.toLowerCase();
  for (const [token, category] of Object.entries(
    shortLinkSourcePolicy.inAppUserAgentTokens,
  )) {
    if (lower.includes(token)) {
      return category;
    }
  }
  return undefined;
}

/**
 * Priority: first-recognized `src`, then `utm_source`, then an external
 * arrival referrer, then the in-app-browser fallback. Unknown external signals
 * become `other`; absent signals become `direct`.
 */
export function classifyShortLinkSource(
  signals: ShortLinkSignals,
  internal: ReadonlySet<string> = INTERNAL_HOSTS,
): ShortLinkSourceCategory {
  let externalSignal = false;
  for (const candidate of [signals.src, signals.utmSource]) {
    const value = bounded(candidate);
    if (value === undefined) {
      continue;
    }
    const category = categoryFromMap(
      shortLinkSourcePolicy.tokenCategories,
      value.toLowerCase(),
    );
    if (category !== undefined) {
      return category;
    }
    externalSignal = true;
  }
  const referrer = classifyReferrer(signals.referrer, internal);
  if (referrer?.kind === "recognized") {
    return referrer.category;
  }
  if (referrer?.kind === "unknown") {
    externalSignal = true;
  }
  // An explicit external signal that matched no category is `other`; the
  // in-app user-agent fallback only fills absent arrival evidence.
  if (externalSignal) {
    return OTHER;
  }
  return inAppCategory(signals.userAgent) ?? DIRECT;
}

/** Configured user-agent token filter: bots get redirects but never counts. */
export function isBotUserAgent(userAgent: string | undefined): boolean {
  const raw = bounded(userAgent);
  if (raw === undefined) {
    return false;
  }
  const lower = raw.toLowerCase();
  return shortLinkSourcePolicy.botUserAgentTokens.some((token) =>
    lower.includes(token),
  );
}
