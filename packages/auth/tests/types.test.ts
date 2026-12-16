import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import {
  requireFreshAuth,
  requireOwner,
  requireRole,
  validatePasswordPolicy,
  type PasswordPolicyResult,
} from "../index";
import type { RequireOwner, RequireRole } from "../roles";

describe("auth public types", () => {
  it("pins runtime guard signatures to the role contract", () => {
    expectTypeOf(requireRole).toEqualTypeOf<RequireRole>();
    expectTypeOf(requireOwner).toEqualTypeOf<RequireOwner>();
    expectTypeOf(requireFreshAuth).toEqualTypeOf<
      (lastVerifiedAt: Date, now: Date) => void
    >();
    expectTypeOf(
      validatePasswordPolicy("a".repeat(15)),
    ).toEqualTypeOf<PasswordPolicyResult>();
  });
});
