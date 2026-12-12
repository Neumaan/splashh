import { AppError, errorEnvelope, type ErrorEnvelope } from "@saas/errors";

/**
 * One envelope for plain Fastify routes. The registry supplies status and
 * code; nothing from a stack, a driver or a provider response is copied into
 * the body (D132).
 */
export function toErrorEnvelope(
  error: unknown,
  requestId: string,
): { status: number; body: ErrorEnvelope } {
  const appError = error instanceof AppError ? error : new AppError("INTERNAL");
  return {
    status: appError.status,
    body: errorEnvelope(appError, requestId),
  };
}
