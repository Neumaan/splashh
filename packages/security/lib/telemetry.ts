/**
 * The closed set of rejection reasons. It lives here, not in `ssrf.ts`, so the
 * block-log module does not import the guard and create a cycle.
 */
export type SsrfReason =
  | "invalid-url"
  | "protocol-not-allowed"
  | "credentials-not-allowed"
  | "port-not-allowed"
  | "blocked-address"
  | "dns-failed"
  | "redirect-without-location"
  | "too-many-redirects"
  | "response-too-large"
  | "timeout"
  | "request-failed";

/**
 * The closed D91 block-log shape. Never include the full URL, a query string,
 * the response body or any other personal data. Sentry receives a breadcrumb,
 * not an exception.
 */
export interface SsrfBlockEvent {
  readonly reason: SsrfReason;
  readonly host: string;
  readonly resolvedIp: string | null;
  readonly requestId: string;
  readonly actorId?: string | undefined;
  readonly linkId?: string | undefined;
}

export type SsrfBlockSink = (event: SsrfBlockEvent) => void;

let breadcrumbSink: SsrfBlockSink | undefined;

/** The API wires this to Sentry's breadcrumb API at startup. */
export function setSsrfBreadcrumb(sink: SsrfBlockSink): void {
  breadcrumbSink = sink;
}

export function reportSsrfBlock(
  event: SsrfBlockEvent,
  onBlock?: SsrfBlockSink,
): void {
  console.warn("ssrf-block", event);
  onBlock?.(event);
  breadcrumbSink?.(event);
}
