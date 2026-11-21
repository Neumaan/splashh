import { ERROR_CODES, errorStatus, type ErrorCode } from "./codes";
import type {
  ErrorDetails,
  ErrorEnvelope,
  QuotaDetails,
  RateLimitDetails,
  UpstreamDetails,
  ValidationDetails,
} from "./details";

/**
 * One error shape for the whole repo. The status, meaning and retryability are
 * read from the one registry, never from a second switch (D103).
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: ErrorDetails;

  constructor(code: ErrorCode, message?: string, details?: ErrorDetails) {
    super(message ?? ERROR_CODES[code].meaning);
    this.name = new.target.name;
    this.code = code;
    this.status = errorStatus(code);
    this.retryable = ERROR_CODES[code].retryable;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export class BadRequestError extends AppError {
  constructor(message?: string, details?: ValidationDetails) {
    super("VALIDATION_FAILED", message, details);
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message?: string) {
    super("UNAUTHENTICATED", message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message?: string) {
    super("FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message?: string) {
    super("NOT_FOUND", message);
  }
}

export class ConflictError extends AppError {
  constructor(message?: string) {
    super("CONFLICT", message);
  }
}

export class RateLimitedError extends AppError {
  constructor(details: RateLimitDetails, message?: string) {
    super("RATE_LIMITED", message, details);
  }
}

export class QuotaExceededError extends AppError {
  constructor(details: QuotaDetails, message?: string) {
    super("QUOTA_EXCEEDED", message, details);
  }
}

export class UpstreamError extends AppError {
  constructor(details?: UpstreamDetails, message?: string) {
    super("UPSTREAM_UNAVAILABLE", message, details);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message?: string) {
    super("PAYLOAD_TOO_LARGE", message);
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor(message?: string) {
    super("UNSUPPORTED_MEDIA_TYPE", message);
  }
}

export class InternalError extends AppError {
  constructor(message?: string) {
    super("INTERNAL", message);
  }
}

/**
 * A missing row is a 404, not a silent continue. Pair this with a query scoped
 * by `userId`: "does not exist" and "is not yours" must look identical.
 */
export function assertFound<T>(
  value: T | null | undefined,
  message?: string,
): T {
  if (value === null || value === undefined) {
    throw new NotFoundError(message);
  }
  return value;
}

/**
 * Builds the wire envelope. Transport shaping itself stays in `apps/api`
 * (D132, D147); this is the shared type-safe shape both channels carry.
 */
export function errorEnvelope(
  error: AppError,
  requestId: string,
): ErrorEnvelope {
  return {
    error: {
      code: error.code,
      message: error.message,
      requestId,
      ...(error.details === undefined ? {} : { details: error.details }),
    },
  };
}
