import { oc } from "@orpc/contract";
import { z } from "zod";

/**
 * The browser-safe contract. No Node core, no Fastify, no database (D147).
 * Transport-specific error mapping lives in `apps/api`; this package owns only
 * shapes and the closed vocabulary the two transports share (D132).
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

export const systemInfoInputSchema = z.strictObject({});

export const systemInfoOutputSchema = z.strictObject({
  version: z.string(),
  commit: z.string(),
});

export type SystemInfoInput = z.infer<typeof systemInfoInputSchema>;
export type SystemInfoOutput = z.infer<typeof systemInfoOutputSchema>;

/** The one failure shape both transports carry (D132); status stays in the API. */
export const errorEnvelopeSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    details: z.unknown().optional(),
  }),
});

const declaredErrors = Object.fromEntries(
  errorCodeSchema.options.map((code) => [code, { data: errorEnvelopeSchema }]),
);

/** A deployment fact only: no database, no uptime, no library versions (D145). */
export const systemInfo = oc
  .route({ method: "POST", path: "/system/info", summary: "Deployment facts" })
  .input(systemInfoInputSchema)
  .output(systemInfoOutputSchema)
  .errors(declaredErrors);

export const contract = {
  system: { info: systemInfo },
};

/**
 * The shape a typed client sees. Declared structurally so the contract package
 * needs no client transport dependency; the API's router is checked against it
 * with `expectTypeOf` and every call is verified in-process (spec §7.3).
 */
export interface AppClient {
  system: {
    info(input: SystemInfoInput): Promise<SystemInfoOutput>;
  };
}
