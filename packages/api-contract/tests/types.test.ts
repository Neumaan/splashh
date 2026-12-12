import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import type {
  AppClient,
  ErrorCode,
  SystemInfoInput,
  SystemInfoOutput,
} from "../index";

/** The public surface must stay exact: a widened type breaks every caller. */
describe("contract types", () => {
  it("pins the typed client surface", () => {
    expectTypeOf<AppClient>().toHaveProperty("system");
    expectTypeOf<AppClient["system"]["info"]>().returns.toEqualTypeOf<
      Promise<SystemInfoOutput>
    >();
  });

  it("pins system.info input and output", () => {
    expectTypeOf<SystemInfoInput>().toEqualTypeOf<Record<string, never>>();
    expectTypeOf<SystemInfoOutput>().toEqualTypeOf<{
      version: string;
      commit: string;
    }>();
  });

  it("keeps the error union closed", () => {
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
