import type { ErrorCode } from "./codes";

/** The only documented `details` shapes (D103). No driver text or raw values. */
export interface ValidationDetails {
  readonly fields: readonly { readonly path: string; readonly code: string }[];
}

export interface QuotaDetails {
  readonly dimension: string;
  readonly limit: number;
  readonly used: number;
  readonly resetsAt: string;
}

export interface RateLimitDetails {
  readonly retryAfter: number;
}

export interface UpstreamDetails {
  readonly provider: string;
  readonly retryable: boolean;
}

export type ErrorDetails =
  ValidationDetails | QuotaDetails | RateLimitDetails | UpstreamDetails;

export interface ErrorEnvelope {
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly requestId: string;
    readonly details?: ErrorDetails | undefined;
  };
}

export const REQUEST_ID_HEADER = "x-request-id";
