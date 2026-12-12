/**
 * Neon Free suspends idle compute and kills its connections. The next query on
 * an already-dead pooled client fails with `terminating connection due to
 * administrator command`, SQLSTATE `57P01`, or with a bare `ECONNRESET` when the
 * socket was dropped before Postgres could answer. Nothing is wrong with the
 * query: a fresh connection succeeds immediately.
 *
 * So the fix is one retry — not a loop, not a backoff schedule. A second
 * connection-loss error means the new connection died too, which is a real
 * outage and worth surfacing so `sanitizeDatabaseError` can answer 503.
 *
 * A statement inside an open transaction must never be wrapped: after a failed
 * statement the transaction is aborted, so replaying it can only produce a
 * second failure (or, worse, a second side effect). The guard throws before the
 * first attempt rather than silently disabling the retry.
 */

const DEFAULT_RETRY_CODES = ["57P01", "ECONNRESET"] as const;

/** One attempt plus the single retry a dead socket earns. */
const DEFAULT_ATTEMPTS = 2;

/** SQLSTATE is five alphanumerics; `ECONNRESET` is a node error code. */
const CODE_PATTERN = /^(?:[0-9A-Z]{5}|ECONNRESET)$/;

/** Drizzle wraps the driver error, so the code sits on `cause`. Bound the walk. */
const MAX_CAUSE_DEPTH = 5;

/** Retrying a statement inside an aborted transaction is never safe. */
export class DbRetryTransactionError extends Error {
  readonly code = "DB_RETRY_IN_TRANSACTION";

  constructor() {
    super("withDbRetry cannot be used inside an open transaction");
    this.name = "DbRetryTransactionError";
  }
}

export interface DbRetryOptions {
  /** Replace the default codes with one caller-supplied code. */
  code?: string;
  /** Replace the default codes with an explicit list. */
  codes?: readonly string[];
  /** Total attempts, including the first. Defaults to two. */
  attempts?: number;
  /** Set when the statement is already inside a transaction; refuses to run. */
  inTransaction?: boolean;
}

function errorCodeOf(error: unknown, depth: number): string | undefined {
  if (depth >= MAX_CAUSE_DEPTH || error === null || typeof error !== "object") {
    return undefined;
  }
  const code = "code" in error ? error.code : undefined;
  if (typeof code === "string" && CODE_PATTERN.test(code)) {
    return code;
  }
  return error instanceof Error
    ? errorCodeOf(error.cause, depth + 1)
    : undefined;
}

/** A code-less failure can never match a retry list, even one containing "". */
const NO_CODE = "\u0000no-code";

function retryCodesFor(options: DbRetryOptions): readonly string[] {
  if (options.codes !== undefined) {
    return options.codes;
  }
  return options.code === undefined ? DEFAULT_RETRY_CODES : [options.code];
}

/**
 * Runs `fn` again, once, only when it fails with a connection-loss code; every
 * other failure rethrows untouched, preserving its SQLSTATE. Wrap the query —
 * never a request handler — so a retry cannot repeat a side effect such as a
 * second email or a charge.
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  options: DbRetryOptions = {},
): Promise<T> {
  if (options.inTransaction === true) {
    throw new DbRetryTransactionError();
  }

  const retryCodes = retryCodesFor(options);
  const maxAttempts = options.attempts ?? DEFAULT_ATTEMPTS;

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const code = errorCodeOf(error, 0) ?? NO_CODE;
      if (attempt >= maxAttempts || !retryCodes.includes(code)) {
        throw error;
      }
    }
  }
}
