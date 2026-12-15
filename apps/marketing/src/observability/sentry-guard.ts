/**
 * Validates that a Sentry DSN is present in deployed production builds
 * before loading the envelope sender into the initial browser chunk.
 */
export function assertBrowserDsn(
  dsn: string | undefined,
  required: boolean,
): string | undefined {
  if (dsn === undefined || dsn.length === 0) {
    if (required) {
      throw new Error("PUBLIC_SENTRY_DSN is required in production");
    }
    return undefined;
  }
  return dsn;
}
