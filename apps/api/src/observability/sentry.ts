import { AppError } from "@saas/errors";
import { scrubSensitive } from "@saas/security";
import * as Sentry from "@sentry/node";

/** No sampling, no PII; only unexpected 5xx reaches the destination (D153). */
export function initSentry(
  dsn: string | undefined,
  release: string,
  environment: string,
): void {
  if (dsn === undefined || dsn.length === 0) {
    return;
  }
  Sentry.init({
    dsn,
    release,
    environment,
    tracesSampleRate: 0,
    // Sentry 11 removed `sendDefaultPii` from NodeOptions; PII is removed in
    // beforeSend/beforeBreadcrumb by the shared scrubber instead.
    beforeSend: (event) => scrubSensitive(event),
    beforeBreadcrumb: (breadcrumb) => scrubSensitive(breadcrumb),
  });
}

/** A 4xx `AppError` is expected traffic and must not reach Sentry (D135). */
export function captureUnexpected(
  error: unknown,
  requestId: string,
  route: string,
): void {
  const MIN_SERVER_ERROR = 500;
  if (error instanceof AppError && error.status < MIN_SERVER_ERROR) {
    return;
  }
  Sentry.captureException(error, {
    level: "error",
    tags: { requestId, route },
  });
}
