import { HTTP_STATUS } from "./status";

/**
 * One error shape for the whole repo. Route code, background jobs and the SPA
 * throw these; the API's error handler is the only place that turns them into
 * an HTTP status, and the contract's oRPC codes are the client-facing names.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid input") {
    super(message, HTTP_STATUS.badRequest);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super(message, HTTP_STATUS.notFound);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Already exists") {
    super(message, HTTP_STATUS.conflict);
  }
}

export class UpstreamError extends AppError {
  constructor(message = "Service unavailable") {
    super(message, HTTP_STATUS.serviceUnavailable);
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
