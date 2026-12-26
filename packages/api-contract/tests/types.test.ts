import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import type {
  AppClient,
  ErrorCode,
  OnboardingStep,
  Role,
  SessionView,
  SlugCheckOutput,
  SystemInfoInput,
  SystemInfoOutput,
} from "../index";

/** The public surface must stay exact: a widened type breaks every caller. */
describe("contract types", () => {
  it("pins the typed client surface", () => {
    expectTypeOf<AppClient>().toHaveProperty("system");
    expectTypeOf<AppClient>().toHaveProperty("auth");
    expectTypeOf<AppClient>().toHaveProperty("account");
    expectTypeOf<AppClient>().toHaveProperty("slug");
    expectTypeOf<AppClient>().toHaveProperty("onboarding");
    expectTypeOf<AppClient>().toHaveProperty("links");
    expectTypeOf<
      Awaited<ReturnType<AppClient["system"]["info"]>>
    >().toEqualTypeOf<SystemInfoOutput>();
    expectTypeOf<
      Awaited<ReturnType<AppClient["auth"]["session"]>>
    >().toEqualTypeOf<SessionView | null>();
    expectTypeOf<
      Awaited<ReturnType<AppClient["slug"]["checkAvailability"]>>
    >().toEqualTypeOf<SlugCheckOutput>();
  });

  it("pins closed Role and OnboardingStep unions", () => {
    expectTypeOf<Role>().toEqualTypeOf<"creator" | "admin">();
    expectTypeOf<OnboardingStep>().toEqualTypeOf<
      "account" | "slug" | "theme" | "links" | "publish" | "completed"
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
