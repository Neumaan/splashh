/**
 * Browser-safe PII scrubber shared by the Worker and browser Sentry adapters
 * (D153, O-S3-07: `@saas/security` is server-only by boundary rule).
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

export function scrubSensitive<T>(value: T): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- shape-preserving scrub; the cast is the unknown traversal boundary
  return scrubUnknown(value) as T;
}
