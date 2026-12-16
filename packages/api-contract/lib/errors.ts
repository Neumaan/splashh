import { z } from "zod";

/**
 * The browser-safe contract vocabulary (D132, D147). Transport-specific HTTP
 * status mapping lives in `apps/api`; this module owns only schemas and the
 * closed error-code union.
 */
export const errorCodeSchema = z.enum([
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "QUOTA_EXCEEDED",
  "UPSTREAM_UNAVAILABLE",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "INTERNAL",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** The one failure shape both transports carry (D132); status stays in the API. */
export const errorEnvelopeSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    details: z.unknown().optional(),
  }),
});

export const declaredErrors = Object.fromEntries(
  errorCodeSchema.options.map((code) => [code, { data: errorEnvelopeSchema }]),
);

export const emptyInputSchema = z.strictObject({});
export type EmptyInput = z.infer<typeof emptyInputSchema>;
