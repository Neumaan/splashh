import * as Sentry from "@sentry/astro";

import { loadMarketingEnv } from "../env";
import { scrubSensitive } from "./scrub";

/**
 * Sentry for the Astro Worker and its hydrated islands. No sampling, no PII;
 * emails and provider tokens are scrubbed before an event or breadcrumb leaves
 * the process (D153). The DSN is optional locally and enforced by
 * `provision-check` in production.
 */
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
