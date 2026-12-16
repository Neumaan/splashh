import { init as initSentrySdk } from "@sentry/react";

import { assertSentryDsn } from "./sentry-guard";

/**
 * Browser Sentry is optional locally and required in production. No sampling,
 * no default PII, and no free-text breadcrumbs: ids and routes only. The
 * shared `@saas/security` scrubber is server-only by boundary rule, so the
 * browser keeps the same email and token rules here (D153).
 */
export function initSentry(
  dsn: string | undefined,
  release: string,
  required = false,
): void {
  const verifiedDsn = assertSentryDsn(dsn, required);
  if (verifiedDsn === undefined) {
    return;
  }
  initSentrySdk({
    dsn: verifiedDsn,
    release,
    tracesSampleRate: 0,
    beforeSend: (event) => {
      const message = event.message;
      if (typeof message === "string") {
        event.message = scrub(message);
      }
      return event;
    },
    beforeBreadcrumb: (breadcrumb) => {
      const message = breadcrumb.message;
      if (typeof message === "string") {
        breadcrumb.message = scrub(message);
      }
      return breadcrumb;
    },
  });
}

function scrub(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, "[EMAIL]")
    .replace(/\bBearer\s+\S+/giu, "Bearer [TOKEN]")
    .replace(/\bsp1\.[A-Za-z0-9._-]+/gu, "sp1.[TOKEN]")
    .replace(/\bsk_[A-Za-z0-9_]+/gu, "sk_[TOKEN]")
    .replace(/\bre_[A-Za-z0-9_]+/gu, "re_[TOKEN]");
}
