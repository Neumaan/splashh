/**
 * Postgres failures arrive wrapped: Drizzle's `DrizzleQueryError` carries the
 * driver error on `cause`, and the SQLSTATE lives there. Walk the chain instead
 * of reading `err.code` or asserting a shape.
 *
 * SQLSTATE is five alphanumerics; Node's `ERR_*` codes are longer, so this
 * cannot mistake an unrelated error for a database one.
 */
import { ERROR_CODES, isRetryable, type ErrorCode } from "./codes";

const SQLSTATE = /^[0-9A-Z]{5}$/u;
const MAX_CAUSE_DEPTH = 5;
const DEFAULT_RETRIES = 2;
const NEON_SUSPEND_RETRIES = 1;

const SQLSTATE_TO_CODE: Readonly<Record<string, ErrorCode>> = {
  "23505": "CONFLICT", // unique violation
  "23503": "CONFLICT", // foreign key — a conflict, not a bad request
  "23502": "VALIDATION_FAILED", // not-null
  "23514": "VALIDATION_FAILED", // check
  "23P01": "CONFLICT", // exclusion violation
  "40001": "UPSTREAM_UNAVAILABLE", // serialization failure
  "40P01": "UPSTREAM_UNAVAILABLE", // deadlock
  "57P01": "UPSTREAM_UNAVAILABLE", // Neon suspend
};

export function pgCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (
    let depth = 0;
    current !== null && current !== undefined && depth < MAX_CAUSE_DEPTH;
    depth += 1
  ) {
    if (
      typeof current === "object" &&
      "code" in current &&
      typeof current.code === "string" &&
      SQLSTATE.test(current.code)
    ) {
      return current.code;
    }
    current = current instanceof Error ? current.cause : undefined;
  }
  return undefined;
}

export interface SqlstatePolicy {
  readonly status: number;
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly retries: number;
}

export function sqlstatePolicy(sqlstate: string): SqlstatePolicy | undefined {
  const code = SQLSTATE_TO_CODE[sqlstate];
  if (code === undefined) {
    return undefined;
  }
  return {
    status: ERROR_CODES[code].status,
    code,
    retryable: isRetryable(code),
    // A Neon suspend is retried exactly once; a second retry would hide a real
    // outage. Other retryable failures use the outbound client's default.
    retries: sqlstate === "57P01" ? NEON_SUSPEND_RETRIES : DEFAULT_RETRIES,
  };
}

/** Never leak SQL, schema or table names. Only ever log the driver error. */
export function sanitizeDatabaseError(error: unknown): {
  status: number;
  message: string;
} {
  const code = pgCode(error);
  if (code !== undefined) {
    const policy = sqlstatePolicy(code);
    if (policy !== undefined) {
      return {
        status: policy.status,
        message: ERROR_CODES[policy.code].meaning,
      };
    }
  }
  return {
    status: ERROR_CODES.INTERNAL.status,
    message: ERROR_CODES.INTERNAL.meaning,
  };
}
