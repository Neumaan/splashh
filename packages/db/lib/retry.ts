/**
 * Neon Free suspends idle compute and kills its connections. The next query on
 * an already-dead pooled client fails with `terminating connection due to
 * administrator command`, SQLSTATE `57P01`. Nothing is wrong with the query: a
 * fresh connection succeeds immediately.
 *
 * So the fix is one retry — not a loop, not a backoff schedule. A second
 * `57P01` means the new connection died too, which is a real outage and worth
 * surfacing so `sanitizeDatabaseError` can answer 503.
 */

const DEFAULT_RETRY_CODE = "57P01";

/** One attempt plus the single retry a dead socket earns. */
const DEFAULT_ATTEMPTS = 2;

/** SQLSTATE is five alphanumerics; Node's `ERR_*` codes are longer. */
const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;

/** Drizzle wraps the driver error, so the code sits on `cause`. Bound the walk. */
const MAX_CAUSE_DEPTH = 5;

function sqlStateOf(error: unknown, depth: number): string | undefined {
  if (depth >= MAX_CAUSE_DEPTH || error === null || typeof error !== "object") {
    return undefined;
  }
  const code = "code" in error ? error.code : undefined;
  if (typeof code === "string" && SQLSTATE_PATTERN.test(code)) {
    return code;
  }
  return error instanceof Error
    ? sqlStateOf(error.cause, depth + 1)
    : undefined;
}

/**
 * Runs `fn` again, once, only when it fails with the retryable SQLSTATE; every
 * other failure rethrows untouched. Wrap the query — never a request handler —
 * so a retry cannot repeat a side effect such as a second email or a charge.
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  options: { code?: string; attempts?: number } = {},
): Promise<T> {
  const retryCode = options.code ?? DEFAULT_RETRY_CODE;
  const maxAttempts = options.attempts ?? DEFAULT_ATTEMPTS;

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= maxAttempts || sqlStateOf(error, 0) !== retryCode) {
        throw error;
      }
    }
  }
}
