import * as Sentry from "@sentry/astro";

import { loadMarketingEnv } from "../env";

/**
 * Sentry for the Astro Worker and its hydrated islands. No sampling, no PII;
 * emails and provider tokens are scrubbed before an event or breadcrumb leaves
 * the process (D153). The DSN is optional locally and enforced by
 * `provision-check` in production.
 */
function scrubString(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, "[EMAIL]")
    .replace(/\bBearer\s+\S+/giu, "Bearer [TOKEN]")
    .replace(/\bsp1\.[A-Za-z0-9._-]+/gu, "sp1.[TOKEN]")
    .replace(/\bsk_[A-Za-z0-9_]+/gu, "sk_[TOKEN]")
    .replace(/\bre_[A-Za-z0-9_]+/gu, "re_[TOKEN]");
}

function scrubUnknown(value: unknown): unknown {
  if (typeof value === "string") {
    return scrubString(value);
  }
  if (Array.isArray(value)) {
    return value.map(scrubUnknown);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        /(?:password|token|secret|authorization|cookie)/iu.test(key)
          ? "[REDACTED]"
          : scrubUnknown(child),
      ]),
    );
  }
  return value;
}

function scrubSensitive<T>(value: T): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- shape-preserving scrub; the cast is the unknown traversal boundary
  return scrubUnknown(value) as T;
}

export function initSentry(required = false): void {
  const env = loadMarketingEnv();
  if (
    env.PUBLIC_SENTRY_DSN === undefined ||
    env.PUBLIC_SENTRY_DSN.length === 0
  ) {
    if (required) {
      throw new Error("PUBLIC_SENTRY_DSN is required in production");
    }
    return;
  }
  Sentry.init({
    dsn: env.PUBLIC_SENTRY_DSN,
    release: env.PUBLIC_SENTRY_RELEASE,
    environment: import.meta.env.PROD ? "production" : "development",
    tracesSampleRate: 0,
    beforeSend: (event) => scrubSensitive(event),
    beforeBreadcrumb: (breadcrumb) => scrubSensitive(breadcrumb),
  });
}
