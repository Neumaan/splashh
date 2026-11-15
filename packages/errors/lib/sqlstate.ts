/**
 * Postgres failures arrive wrapped: Drizzle's `DrizzleQueryError` carries the
 * driver error on `cause`, and the SQLSTATE lives there. Walk the chain instead
 * of reading `err.code` or asserting a shape.
 *
 * SQLSTATE is five alphanumerics; Node's `ERR_*` codes are longer, so this
 * cannot mistake an unrelated error for a database one.
 */
import { HTTP_STATUS } from "./status";

const SQLSTATE = /^[0-9A-Z]{5}$/;
const MAX_CAUSE_DEPTH = 5;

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

const PG_ERRORS: Readonly<
  Record<string, { readonly status: number; readonly message: string }>
> = {
  "23505": { status: HTTP_STATUS.conflict, message: "Already exists" }, // unique violation
  "23503": { status: HTTP_STATUS.badRequest, message: "Invalid reference" }, // foreign key
  "23502": {
    status: HTTP_STATUS.badRequest,
    message: "Missing required field",
  }, // not-null
  "23514": { status: HTTP_STATUS.badRequest, message: "Invalid value" }, // check
  "57P01": {
    status: HTTP_STATUS.serviceUnavailable,
    message: "Service busy — try again",
  }, // Neon suspend
};

/**
 * Never leak SQL, schema or table names. Only ever log the driver error.
 */
export function sanitizeDatabaseError(error: unknown): {
  status: number;
  message: string;
} {
  const code = pgCode(error);
  if (code !== undefined) {
    const mapped = PG_ERRORS[code];
    if (mapped !== undefined) {
      return { status: mapped.status, message: mapped.message };
    }
  }
  return {
    status: HTTP_STATUS.internalServerError,
    message: "Something went wrong",
  };
}
