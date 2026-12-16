import { safeFetch } from "@saas/errors";

import { scrubSensitive } from "./scrub";
import { assertBrowserDsn } from "./sentry-guard";

/**
 * Minimal browser Sentry envelope client for static marketing pages (D153,
 * D223). Keeps cold-load JavaScript well within the 20 KiB marketing ceiling
 * while applying the same DSN requirement and PII scrubbing rules.
 */
interface BrowserSentryOptions {
  readonly dsn: string | undefined;
  readonly release?: string | undefined;
  readonly environment: string;
  readonly required?: boolean | undefined;
}

const SLASHES_AT_START = /^\/+/u;
const DASHES = /-/gu;
const SENTRY_VERSION = "7";

export function buildSentryEnvelopeUrl(dsn: string): string {
  const parsed = new URL(dsn);
  const projectId = parsed.pathname.replace(SLASHES_AT_START, "");
  const key = decodeURIComponent(parsed.username);
  return `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/?sentry_key=${key}&sentry_version=${SENTRY_VERSION}`;
}

function createEventId(): string {
  return crypto.randomUUID().replace(DASHES, "");
}

function describeReason(reason: unknown): {
  readonly type: string;
  readonly value: string;
} {
  if (reason instanceof Error) {
    return { type: reason.name, value: reason.message };
  }
  return {
    type: "UnhandledRejection",
    value: typeof reason === "string" ? reason : "Unknown error",
  };
}

function buildEnvelope(
  dsn: string,
  options: BrowserSentryOptions,
  type: string,
  value: string,
): string {
  const eventId = createEventId();
  const payload = scrubSensitive({
    event_id: eventId,
    level: "error",
    platform: "javascript",
    release: options.release ?? "unknown",
    environment: options.environment,
    exception: { values: [{ type, value }] },
  });
  return [
    JSON.stringify({
      event_id: eventId,
      sent_at: new Date().toISOString(),
      dsn,
    }),
    JSON.stringify({ type: "event", content_type: "application/json" }),
    JSON.stringify(payload),
  ].join("\n");
}

function sendEnvelope(endpoint: string, body: string): void {
  void safeFetch
    .post(endpoint, {
      body,
      headers: { "content-type": "application/x-sentry-envelope" },
    })
    .catch(() => undefined);
}

export function attachBrowserSentry(
  options: BrowserSentryOptions,
  target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
): () => void {
  const verifiedDsn = assertBrowserDsn(options.dsn, options.required ?? false);
  if (verifiedDsn === undefined) {
    return () => undefined;
  }

  const endpoint = buildSentryEnvelopeUrl(verifiedDsn);
  const onError = (event: ErrorEvent): void => {
    const info =
      event.error instanceof Error
        ? describeReason(event.error)
        : { type: "Error", value: event.message };
    sendEnvelope(
      endpoint,
      buildEnvelope(verifiedDsn, options, info.type, info.value),
    );
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    const info = describeReason(event.reason);
    sendEnvelope(
      endpoint,
      buildEnvelope(verifiedDsn, options, info.type, info.value),
    );
  };

  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}
