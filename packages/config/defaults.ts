import type { Defaults } from "./lib/types";

/**
 * Product defaults (D77, D98, D99, D117) and the static half of the flag split
 * (D135). Runtime operational switches such as pausing sending are NOT here:
 * they belong to the Spec 3 `settings` table and are read once per request.
 *
 * The badge link is `site.urls.marketing`, read from site.ts by the consumer —
 * it is deliberately not duplicated here (D117).
 */
export const defaults = {
  doubleOptIn: true,
  reminder: { count: 1, hoursBefore: 12 },
  confirmationTtlHours: 8,
  timingToken: { minFillSeconds: 2, maxAgeSeconds: 1800 },
  unsubscribe: { immediate: true, creatorCanReverse: false },
  badge: { visible: true, removable: true },
  analyticsRetentionDays: null,
  turnstile: {
    verifyUrl: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    timeoutMs: 2500,
  },
  flags: {
    customDomains: false,
    cloudflareEdgeRateLimit: false,
    botFightMode: false,
  },
  legal: {
    minimumAge: 18,
    termsVersion: "2026-12-01",
  },
  ui: {
    toastDurationMs: 8000,
    themeMode: "system",
  },
} as const satisfies Defaults;
