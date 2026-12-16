/**
 * Validates that a Sentry DSN is configured in deployed production builds
 * before React mounts, keeping `@sentry/react` out of the initial entry chunk.
 */
export function assertSentryDsn(
  dsn: string | undefined,
  required = false,
): string | undefined {
  if (dsn === undefined || dsn.length === 0) {
    if (required) {
      throw new Error("VITE_SENTRY_DSN is required in production");
    }
    return undefined;
  }
  return dsn;
}
