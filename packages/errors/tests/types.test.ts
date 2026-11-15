import { expectTypeOf } from "expect-type";
import { describe, it } from "vitest";

import {
  assertFound,
  pgCode,
  safeTry,
  sanitizeDatabaseError,
  type AppError,
  type BadRequestError,
} from "../index";

describe("error types", () => {
  it("narrows a found row to its non-null type", () => {
    const row: string | null = "row";
    const found = assertFound(row);
    expectTypeOf(found).toEqualTypeOf<string>();
  });

  it("keeps safeTry as a discriminated tuple", () => {
    expectTypeOf(safeTry(Promise.resolve("value"))).toEqualTypeOf<
      Promise<[Error, null] | [null, string]>
    >();
  });

  it("keeps SQLSTATE optional and sanitization total", () => {
    expectTypeOf(pgCode({})).toEqualTypeOf<string | undefined>();
    expectTypeOf(sanitizeDatabaseError({})).toEqualTypeOf<{
      status: number;
      message: string;
    }>();
  });

  it("keeps AppError subclasses assignable to the base", () => {
    expectTypeOf<BadRequestError>().toMatchTypeOf<AppError>();
  });
});
