/**
 * Behaviours under test — the Neon Free suspended-connection contract:
 *
 * - A first attempt that succeeds runs the function once and returns its value.
 * - SQLSTATE `57P01` retries exactly once, and the second attempt's result is
 *   the one returned.
 * - `57P01` on both attempts rejects with that error after exactly two calls.
 * - A non-retryable SQLSTATE such as `23505` rejects at once with the original
 *   error and no second call.
 * - The SQLSTATE is found through Drizzle's wrapper, where it sits on `cause`.
 * - An unrelated error rejects at once, with no retry.
 * - A caller-supplied `code` replaces the default `57P01`.
 *
 * The fakes are plain promise-returning functions: this is pure retry logic, so
 * no database and no driver is involved.
 */
import { describe, expect, it } from "vitest";

import { withDbRetry } from "../index";

/** A pg error carries its SQLSTATE on `code`, which is what the reader looks for. */
function pgFailure(code: string): Error {
  return Object.assign(new Error(`database error ${code}`), { code });
}

describe("withDbRetry", () => {
  it("runs the function once and returns its value when the first attempt succeeds", async () => {
    let calls = 0;

    const result = await withDbRetry(() => {
      calls += 1;
      return Promise.resolve("asha");
    });

    expect(result).toBe("asha");
    expect(calls).toBe(1);
  });

  it("retries once on 57P01 and returns the second attempt's value", async () => {
    let calls = 0;

    const result = await withDbRetry(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(pgFailure("57P01"))
        : Promise.resolve("row-after-reconnect");
    });

    expect(result).toBe("row-after-reconnect");
    expect(calls).toBe(2);
  });

  it("rejects with the 57P01 error when the retry fails the same way", async () => {
    let calls = 0;
    const failure = pgFailure("57P01");

    const alwaysFails = (): Promise<never> => {
      calls += 1;
      return Promise.reject(failure);
    };

    await expect(withDbRetry(alwaysFails)).rejects.toBe(failure);
    expect(calls).toBe(2);
  });

  it("rejects a unique violation at once without retrying", async () => {
    let calls = 0;
    const failure = pgFailure("23505");

    const alwaysFails = (): Promise<never> => {
      calls += 1;
      return Promise.reject(failure);
    };

    await expect(withDbRetry(alwaysFails)).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it("finds the SQLSTATE on a drizzle-wrapped cause", async () => {
    let calls = 0;
    const wrapped = new Error("Failed query: select * from creators", {
      cause: { code: "57P01" },
    });

    const result = await withDbRetry(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(wrapped)
        : Promise.resolve({ slug: "asha" });
    });

    expect(result).toStrictEqual({ slug: "asha" });
    expect(calls).toBe(2);
  });

  it("rejects an unrelated error without retrying", async () => {
    let calls = 0;
    const failure = new TypeError("socket closed by peer");

    const alwaysFails = (): Promise<never> => {
      calls += 1;
      return Promise.reject(failure);
    };

    await expect(withDbRetry(alwaysFails)).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it("retries the code the caller supplies instead of 57P01", async () => {
    let calls = 0;

    const result = await withDbRetry(
      () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(pgFailure("23505"))
          : Promise.resolve("retried-on-23505");
      },
      { code: "23505" },
    );

    expect(result).toBe("retried-on-23505");
    expect(calls).toBe(2);
  });
});
