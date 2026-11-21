import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import {
  errorEnvelope,
  ERROR_CODES,
  REQUEST_ID_HEADER,
  sqlstatePolicy,
  type ErrorCode,
  AppError,
  BadRequestError,
  ConflictError,
  InternalError,
  NotFoundError,
  PayloadTooLargeError,
  QuotaExceededError,
  RateLimitedError,
  UnauthenticatedError,
  UnsupportedMediaTypeError,
  UpstreamError,
  pgCode,
  sanitizeDatabaseError,
} from "../index";

/**
 * Behaviour: one closed code table owns status, meaning and retryability; every
 * SQLSTATE maps to the corrected status; a Neon suspend is retried exactly
 * once; the response envelope carries a request id and curated details, never
 * driver text. Expected values come from D103 and ARCHITECTURE §7.2.
 */
describe("the closed code table (D103)", () => {
  it("holds exactly the eleven decided codes", () => {
    expect(Object.keys(ERROR_CODES)).toEqual([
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
  });

  it.each([
    ["VALIDATION_FAILED", 400, false],
    ["UNAUTHENTICATED", 401, false],
    ["FORBIDDEN", 403, false],
    ["NOT_FOUND", 404, false],
    ["CONFLICT", 409, false],
    ["RATE_LIMITED", 429, true],
    ["QUOTA_EXCEEDED", 409, false],
    ["UPSTREAM_UNAVAILABLE", 503, true],
    ["PAYLOAD_TOO_LARGE", 413, false],
    ["UNSUPPORTED_MEDIA_TYPE", 415, false],
    ["INTERNAL", 500, false],
  ] as const)(
    "maps %s to status %i and retryable %s",
    (code, status, retryable) => {
      expect(ERROR_CODES[code].status).toBe(status);
      expect(ERROR_CODES[code].retryable).toBe(retryable);
    },
  );

  it("gives every code a developer-facing English meaning", () => {
    const expected: Record<ErrorCode, string> = {
      VALIDATION_FAILED: "Invalid input",
      UNAUTHENTICATED: "Authentication required",
      FORBIDDEN: "Not allowed",
      NOT_FOUND: "Not found",
      CONFLICT: "Already exists",
      RATE_LIMITED: "Too many requests",
      QUOTA_EXCEEDED: "Quota exceeded",
      UPSTREAM_UNAVAILABLE: "Service unavailable",
      PAYLOAD_TOO_LARGE: "Payload too large",
      UNSUPPORTED_MEDIA_TYPE: "Unsupported media type",
      INTERNAL: "Something went wrong",
    };
    const codes: readonly ErrorCode[] = [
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
    ];
    for (const code of codes) {
      expect(ERROR_CODES[code].meaning).toBe(expected[code]);
    }
  });

  it("pins the ErrorCode union", () => {
    expectTypeOf<ErrorCode>().toEqualTypeOf<
      | "VALIDATION_FAILED"
      | "UNAUTHENTICATED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "CONFLICT"
      | "RATE_LIMITED"
      | "QUOTA_EXCEEDED"
      | "UPSTREAM_UNAVAILABLE"
      | "PAYLOAD_TOO_LARGE"
      | "UNSUPPORTED_MEDIA_TYPE"
      | "INTERNAL"
    >();
  });
});

describe("AppError derives its status from the table", () => {
  it.each([
    [new BadRequestError(), 400, "VALIDATION_FAILED"],
    [new UnauthenticatedError(), 401, "UNAUTHENTICATED"],
    [new NotFoundError(), 404, "NOT_FOUND"],
    [new ConflictError(), 409, "CONFLICT"],
    [
      new QuotaExceededError({
        dimension: "subscribers",
        limit: 5000,
        used: 5000,
        resetsAt: "2026-12-01T00:00:00Z",
      }),
      409,
      "QUOTA_EXCEEDED",
    ],
    [new RateLimitedError({ retryAfter: 30 }), 429, "RATE_LIMITED"],
    [new UpstreamError(), 503, "UPSTREAM_UNAVAILABLE"],
    [new PayloadTooLargeError(), 413, "PAYLOAD_TOO_LARGE"],
    [new UnsupportedMediaTypeError(), 415, "UNSUPPORTED_MEDIA_TYPE"],
  ] as const)("gives $2 the status $1", (error, status, code) => {
    expect(error.status).toBe(status);
    expect(error.code).toBe(code);
  });

  it("carries typed details for rate limits and quotas", () => {
    expect(new RateLimitedError({ retryAfter: 30 }).details).toStrictEqual({
      retryAfter: 30,
    });
    expect(
      new QuotaExceededError({
        dimension: "subscribers",
        limit: 5000,
        used: 5000,
        resetsAt: "2026-12-01T00:00:00Z",
      }).details,
    ).toStrictEqual({
      dimension: "subscribers",
      limit: 5000,
      used: 5000,
      resetsAt: "2026-12-01T00:00:00Z",
    });
  });

  it("keeps AppError subclasses named after themselves", () => {
    expect(new AppError("INTERNAL").name).toBe("AppError");
    expect(new BadRequestError().name).toBe("BadRequestError");
  });
});

describe("the response envelope", () => {
  it("carries a request id and curated details only", () => {
    expect(REQUEST_ID_HEADER).toBe("x-request-id");
    const error = new RateLimitedError({ retryAfter: 12 });
    expect(errorEnvelope(error, "req_123")).toStrictEqual({
      error: {
        code: "RATE_LIMITED",
        message: error.message,
        requestId: "req_123",
        details: { retryAfter: 12 },
      },
    });
  });

  it("omits details when there are none", () => {
    expect(errorEnvelope(new NotFoundError(), "req_456")).toStrictEqual({
      error: {
        code: "NOT_FOUND",
        message: "Not found",
        requestId: "req_456",
      },
    });
  });

  it.each([
    {
      error: new BadRequestError("bad", {
        fields: [{ path: "email", code: "invalid" }],
      }),
      details: { fields: [{ path: "email", code: "invalid" }] },
    },
    {
      error: new QuotaExceededError({
        dimension: "subscribers",
        limit: 5000,
        used: 5000,
        resetsAt: "2026-12-01T00:00:00Z",
      }),
      details: {
        dimension: "subscribers",
        limit: 5000,
        used: 5000,
        resetsAt: "2026-12-01T00:00:00Z",
      },
    },
    {
      error: new UpstreamError({ provider: "stripe", retryable: true }),
      details: { provider: "stripe", retryable: true },
    },
  ])(
    "carries the documented $error.code details unchanged",
    ({ error, details }) => {
      expect(errorEnvelope(error, "req_789").error.details).toStrictEqual(
        details,
      );
    },
  );

  it("never lets a request id be omitted from the envelope", () => {
    const envelope = errorEnvelope(new InternalError("boom"), "req_000");
    expect(envelope.error.requestId).toBe("req_000");
    expect(Object.keys(envelope.error).toSorted()).toStrictEqual([
      "code",
      "message",
      "requestId",
    ]);
  });
});

describe("corrected SQLSTATE mapping (ARCHITECTURE §7.2)", () => {
  it.each([
    ["23505", 409, "CONFLICT", false],
    ["23503", 409, "CONFLICT", false],
    ["23502", 400, "VALIDATION_FAILED", false],
    ["23514", 400, "VALIDATION_FAILED", false],
    ["23P01", 409, "CONFLICT", false],
    ["40001", 503, "UPSTREAM_UNAVAILABLE", true],
    ["40P01", 503, "UPSTREAM_UNAVAILABLE", true],
    ["57P01", 503, "UPSTREAM_UNAVAILABLE", true],
  ] as const)(
    "maps %s to %i / %s (retryable %s)",
    (sqlstate, status, code, retryable) => {
      const policy = sqlstatePolicy(sqlstate);
      expect(policy).not.toBeUndefined();
      expect(policy?.status).toBe(status);
      expect(policy?.code).toBe(code);
      expect(policy?.retryable).toBe(retryable);
      expect(sanitizeDatabaseError({ code: sqlstate }).status).toBe(status);
    },
  );

  it("retries a Neon suspend exactly once", () => {
    expect(sqlstatePolicy("57P01")?.retries).toBe(1);
    expect(sqlstatePolicy("40001")?.retries).toBe(2);
  });

  it("never lets an unmapped driver code become a client status", () => {
    expect(pgCode({ code: "42P01" })).toBe("42P01");
    expect(sqlstatePolicy("42P01")).toBeUndefined();
    expect(sanitizeDatabaseError({ code: "42P01" })).toStrictEqual({
      status: 500,
      message: "Something went wrong",
    });
  });

  it("does not leak SQL text into a sanitized message", () => {
    const error = new Error(
      "duplicate key violates unique constraint users_email",
      {
        cause: { code: "23505" },
      },
    );
    const result = sanitizeDatabaseError(error);
    expect(result.message).not.toContain("users_email");
    expect(result.message).not.toContain("unique constraint");
  });
});
