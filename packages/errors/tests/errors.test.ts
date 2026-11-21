import { describe, expect, it } from "vitest";

import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  UpstreamError,
  assertFound,
  pgCode,
  safeTry,
  sanitizeDatabaseError,
} from "../index";

describe("AppError", () => {
  it("derives the status from the code registry", () => {
    const error = new AppError("INTERNAL", "Nope");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(500);
    expect(error.code).toBe("INTERNAL");
    expect(error.name).toBe("AppError");
  });

  it("names subclasses after themselves, not after the base class", () => {
    expect(new BadRequestError().name).toBe("BadRequestError");
    expect(new NotFoundError().name).toBe("NotFoundError");
    expect(new ConflictError().name).toBe("ConflictError");
    expect(new UpstreamError().name).toBe("UpstreamError");
  });

  it("gives every subclass the documented status", () => {
    expect(new BadRequestError().status).toBe(400);
    expect(new NotFoundError().status).toBe(404);
    expect(new ConflictError().status).toBe(409);
    expect(new UpstreamError().status).toBe(503);
  });

  it("uses the registry meaning as the message and lets a caller override it", () => {
    expect(new NotFoundError().message).toBe("Not found");
    expect(new ConflictError().message).toBe("Already exists");
    expect(new NotFoundError("That page does not exist").message).toBe(
      "That page does not exist",
    );
  });

  it("exposes retryability from the same registry", () => {
    expect(new UpstreamError().retryable).toBe(true);
    expect(new NotFoundError().retryable).toBe(false);
    expect(new BadRequestError().retryable).toBe(false);
  });
});

describe("assertFound", () => {
  it("returns a present value unchanged", () => {
    const row = { id: "018f" };
    expect(assertFound(row)).toBe(row);
  });

  it("turns null and undefined into 404s", () => {
    expect(() => assertFound(null)).toThrow(NotFoundError);
    expect(() => assertFound(undefined, "Page not found")).toThrow(
      "Page not found",
    );
  });
});

describe("safeTry", () => {
  it("returns the value on success", async () => {
    await expect(safeTry(Promise.resolve(42))).resolves.toEqual([null, 42]);
  });

  it("returns the thrown error", async () => {
    const failure = new Error("boom");
    await expect(safeTry(Promise.reject(failure))).resolves.toEqual([
      failure,
      null,
    ]);
  });

  it("wraps a non-Error rejection", async () => {
    const [error, value] = await safeTry(Promise.reject("nope"));
    expect(value).toBeNull();
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toBe("nope");
  });

  it("wraps a rejection that cannot be stringified", async () => {
    const thrown: unknown = Object.create(null);
    const [error, value] = await safeTry(Promise.reject(thrown));
    expect(value).toBeNull();
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toBe("Non-Error thrown value");
  });

  it("preserves a falsy resolved value instead of treating it as failure", async () => {
    for (const resolved of [0, "", false, null, undefined]) {
      await expect(safeTry(Promise.resolve(resolved))).resolves.toStrictEqual([
        null,
        resolved,
      ]);
    }
  });

  it("preserves the original Error object and its code", async () => {
    const failure = new NotFoundError("gone");
    const [error, value] = await safeTry(Promise.reject(failure));
    expect(error).toBe(failure);
    expect(error).toBeInstanceOf(NotFoundError);
    expect(error).toMatchObject({ code: "NOT_FOUND", message: "gone" });
    expect(value).toBeNull();
  });
});

/** `links` is the number of cause hops from the outermost error to the code. */
function chainWithCodeAt(links: number, code: string): Error {
  let error: Error = new Error("leaf", { cause: { code } });
  for (let added = 1; added < links; added += 1) {
    error = new Error("wrapper", { cause: error });
  }
  return error;
}

describe("pgCode", () => {
  it("reads the code directly", () => {
    expect(pgCode({ code: "23505" })).toBe("23505");
  });

  it("walks the cause chain, as Drizzle wraps driver errors", () => {
    const wrapped = new Error("query failed", {
      cause: { code: "57P01" },
    });
    expect(pgCode(wrapped)).toBe("57P01");
  });

  it("ignores Node's longer ERR_* codes", () => {
    expect(pgCode({ code: "ERR_MODULE_NOT_FOUND" })).toBeUndefined();
  });

  it("stops at the depth limit instead of looping on a cyclic cause", () => {
    const deepest = { code: "not-a-sqlstate" };
    let error: Error = new Error("leaf", { cause: deepest });
    for (let index = 0; index < 10; index += 1) {
      error = new Error("wrapper", { cause: error });
    }
    expect(pgCode(error)).toBeUndefined();
  });

  it("finds a code exactly at the depth limit and misses one just past it", () => {
    // pgCode inspects the error plus four causes (MAX_CAUSE_DEPTH = 5).
    expect(pgCode(chainWithCodeAt(4, "23505"))).toBe("23505");
    expect(pgCode(chainWithCodeAt(5, "23505"))).toBeUndefined();
  });

  it("rejects non-object and lowercase codes", () => {
    expect(pgCode(null)).toBeUndefined();
    expect(pgCode("23505")).toBeUndefined();
    expect(pgCode({ code: "23505x" })).toBeUndefined();
    expect(pgCode({ code: "2350a" })).toBeUndefined();
  });
});

describe("sanitizeDatabaseError", () => {
  it("maps known SQLSTATEs to a safe status and message", () => {
    expect(sanitizeDatabaseError({ code: "23505" })).toEqual({
      status: 409,
      message: "Already exists",
    });
    expect(sanitizeDatabaseError({ code: "57P01" })).toEqual({
      status: 503,
      message: "Service unavailable",
    });
  });

  it("never leaks an unmapped failure", () => {
    expect(sanitizeDatabaseError({ code: "42P01" })).toEqual({
      status: 500,
      message: "Something went wrong",
    });
    expect(sanitizeDatabaseError(new Error("secret SQL"))).toEqual({
      status: 500,
      message: "Something went wrong",
    });
  });
});
