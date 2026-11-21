/**
 * The one error registry (D103, ARCHITECTURE §7.2). Code → HTTP status →
 * developer-facing meaning → retryability. Adding a code is a single edit here;
 * there is no second status switch anywhere in the repo.
 */
export interface ErrorDefinition {
  readonly status: number;
  readonly meaning: string;
  readonly retryable: boolean;
}

export const ERROR_CODES = {
  VALIDATION_FAILED: {
    status: 400,
    meaning: "Invalid input",
    retryable: false,
  },
  UNAUTHENTICATED: {
    status: 401,
    meaning: "Authentication required",
    retryable: false,
  },
  FORBIDDEN: { status: 403, meaning: "Not allowed", retryable: false },
  NOT_FOUND: { status: 404, meaning: "Not found", retryable: false },
  CONFLICT: { status: 409, meaning: "Already exists", retryable: false },
  RATE_LIMITED: { status: 429, meaning: "Too many requests", retryable: true },
  QUOTA_EXCEEDED: { status: 409, meaning: "Quota exceeded", retryable: false },
  UPSTREAM_UNAVAILABLE: {
    status: 503,
    meaning: "Service unavailable",
    retryable: true,
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    meaning: "Payload too large",
    retryable: false,
  },
  UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    meaning: "Unsupported media type",
    retryable: false,
  },
  INTERNAL: { status: 500, meaning: "Something went wrong", retryable: false },
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERROR_CODES;

export function errorStatus(code: ErrorCode): number {
  return ERROR_CODES[code].status;
}

export function isRetryable(code: ErrorCode): boolean {
  return ERROR_CODES[code].retryable;
}
