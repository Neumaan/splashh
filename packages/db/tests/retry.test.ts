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
 * - A caller-supplied `code` replaces the default retry codes.
 * - `ECONNRESET` is the second connection-loss signal and is retried once too.
 * - A retry inside an open transaction throws before the first attempt, so a
 *   retried statement cannot run against an aborted transaction.
 * - In every rejected case the original error (and its SQLSTATE) is preserved.
 *
 * The fakes are plain promise-returning functions: this is pure retry logic, so
 * no database and no driver is involved.
 */
import { describe, expect, it } from "vitest";

import { DbRetryTransactionError, withDbRetry } from "../index";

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

  it("retries the code the caller supplies instead of the defaults", async () => {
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

  it("retries ECONNRESET once and returns the second attempt's value", async () => {
    let calls = 0;

    const result = await withDbRetry(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(
            Object.assign(new Error("socket reset by peer"), {
              code: "ECONNRESET",
            }),
          )
        : Promise.resolve("row-after-reset");
    });

    expect(result).toBe("row-after-reset");
    expect(calls).toBe(2);
  });

  it("surfaces a second ECONNRESET after exactly two attempts", async () => {
    let calls = 0;
    const failure = Object.assign(new Error("socket reset by peer"), {
      code: "ECONNRESET",
    });

    await expect(
      withDbRetry(() => {
        calls += 1;
        return Promise.reject(failure);
      }),
    ).rejects.toBe(failure);
    expect(calls).toBe(2);
  });

  it("retries ECONNRESET found through a drizzle-wrapped cause", async () => {
    let calls = 0;
    const wrapped = new Error("Failed query: select 1", {
      cause: { code: "ECONNRESET" },
    });

    const result = await withDbRetry(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(wrapped)
        : Promise.resolve("retried-wrapped-reset");
    });

    expect(result).toBe("retried-wrapped-reset");
    expect(calls).toBe(2);
  });

  it("throws before the first attempt when called inside an open transaction", async () => {
    let calls = 0;

    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.resolve("should-never-run");
        },
        { inTransaction: true },
      ),
    ).rejects.toThrow(DbRetryTransactionError);
    expect(calls).toBe(0);
  });

  it("names the transaction rule in the guard error", async () => {
    await expect(
      withDbRetry(() => Promise.resolve("never"), { inTransaction: true }),
    ).rejects.toMatchObject({
      name: "DbRetryTransactionError",
      code: "DB_RETRY_IN_TRANSACTION",
    });
  });

  it("explains why a retry cannot run inside a transaction", async () => {
    await expect(
      withDbRetry(() => Promise.resolve("never"), { inTransaction: true }),
    ).rejects.toThrow("withDbRetry cannot be used inside an open transaction");
  });

  it("retries every code in a caller-supplied list", async () => {
    let calls = 0;

    const result = await withDbRetry(
      () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(pgFailure("23505"))
          : Promise.resolve("retried-from-list");
      },
      { codes: ["23505"] },
    );

    expect(result).toBe("retried-from-list");
    expect(calls).toBe(2);
  });

  it("treats an explicit empty list as 'never retry'", async () => {
    let calls = 0;
    const failure = pgFailure("57P01");

    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.reject(failure);
        },
        { codes: [] },
      ),
    ).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it("does not retry a code-less error even when an empty string is listed", async () => {
    let calls = 0;
    const failure = new Error("connection closed without a code");

    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.reject(failure);
        },
        { codes: [""] },
      ),
    ).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it("prefers an explicit list over the single-code option", async () => {
    let calls = 0;
    const failure = pgFailure("57P01");

    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.reject(failure);
        },
        { code: "57P01", codes: ["23505"] },
      ),
    ).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it("still runs a normal retry when the transaction guard is false", async () => {
    let calls = 0;
    const result = await withDbRetry(
      () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(pgFailure("57P01"))
          : Promise.resolve("outside-transaction");
      },
      { inTransaction: false },
    );
    expect(result).toBe("outside-transaction");
    expect(calls).toBe(2);
  });
});

/** A malformed driver error: the code exists but is not a five-char SQLSTATE. */
function failureWithCode(code: unknown): Error {
  return Object.assign(new Error("driver failure"), { code });
}

async function neverRetries(thrown: unknown): Promise<void> {
  let calls = 0;
  const failure = (): Promise<never> => {
    calls += 1;
    return Promise.reject(thrown);
  };
  await expect(withDbRetry(failure)).rejects.toBe(thrown);
  expect(calls).toBe(1);
}

describe("withDbRetry input boundaries", () => {
  it.each([
    { name: "null", value: null },
    { name: "a string", value: "57P01" },
    { name: "a number", value: 57_001 },
  ])("rejects a thrown $value ($name) without retrying", async ({ value }) => {
    await neverRetries(value);
  });

  it.each([
    { name: "a number", value: 57_001 },
    { name: "an array", value: ["57P01"] },
  ])(
    "ignores a non-string code even when it looks like a SQLSTATE ($name)",
    async ({ value }) => {
      await neverRetries(failureWithCode(value));
    },
  );

  it.each(["57P0", "57P011", "57p01", "xx57P01", "57P01xx", "57P0!"])(
    "ignores the malformed code %s",
    async (code) => {
      await neverRetries(failureWithCode(code));
    },
  );

  it("stops walking the cause chain at the depth limit", async () => {
    const deep = { code: "57P01" };
    let wrapped: unknown = deep;
    for (let added = 0; added < 6; added += 1) {
      wrapped = new Error("wrapper", { cause: wrapped });
    }
    await neverRetries(wrapped);
  });

  it("stops at the depth limit itself, not one cause later", async () => {
    // The cause sits exactly at MAX_CAUSE_DEPTH: the reader must stop before
    // inspecting it, so a one-off-by-one change loses the retry budget here.
    const atLimit = { code: "57P01" };
    let wrapped: unknown = atLimit;
    for (let added = 0; added < 5; added += 1) {
      wrapped = new Error("wrapper", { cause: wrapped });
    }
    await neverRetries(wrapped);
  });

  it("still finds a code just inside the depth limit", async () => {
    const code = { code: "57P01" };
    let wrapped: unknown = code;
    for (let added = 0; added < 4; added += 1) {
      wrapped = new Error("wrapper", { cause: wrapped });
    }
    let calls = 0;
    const result = await withDbRetry(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(wrapped)
        : Promise.resolve("retried-after-deep-wrap");
    });
    expect(result).toBe("retried-after-deep-wrap");
    expect(calls).toBe(2);
  });

  it("honours a caller-supplied attempt count", async () => {
    let calls = 0;
    const result = await withDbRetry(
      () => {
        calls += 1;
        return calls < 3
          ? Promise.reject(pgFailure("57P01"))
          : Promise.resolve("third-attempt");
      },
      { attempts: 3 },
    );
    expect(result).toBe("third-attempt");
    expect(calls).toBe(3);
  });

  it("throws after the caller-supplied attempt count is exhausted", async () => {
    let calls = 0;
    const failure = pgFailure("57P01");
    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.reject(failure);
        },
        { attempts: 3 },
      ),
    ).rejects.toBe(failure);
    expect(calls).toBe(3);
  });

  it("does not retry an array code that stringifies to the retry SQLSTATE", async () => {
    // Deliberately invalid: a malformed driver payload may carry `code` as an
    // array. String coercion could otherwise let it impersonate a SQLSTATE.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deliberately invalid driver payload, asserted to reach a typed API
    const malformed = ["57P01"] as unknown as string;
    let calls = 0;
    const failure = failureWithCode(malformed);
    await expect(
      withDbRetry(
        () => {
          calls += 1;
          return Promise.reject(failure);
        },
        { code: malformed },
      ),
    ).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  it.each(["abc", "xx57P01", "57P01xx"])(
    "does not retry a custom retry code %s that is not a SQLSTATE",
    async (code) => {
      let calls = 0;
      const failure = failureWithCode(code);
      await expect(
        withDbRetry(
          () => {
            calls += 1;
            return Promise.reject(failure);
          },
          { code },
        ),
      ).rejects.toBe(failure);
      expect(calls).toBe(1);
    },
  );
});
