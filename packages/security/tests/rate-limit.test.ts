import { describe, expect, it, vi } from "vitest";

import {
  buildRateLimitKey,
  failOpen,
  slidingWindow,
  throttledWarning,
  type LimiterDecision,
  type RateLimitTelemetry,
} from "../index";

/**
 * Behaviour: rate-limit keys never contain a raw IP or email; sliding windows
 * turn a rejected decision into 429 + Retry-After with no X-RateLimit headers;
 * a Redis failure fails open with a Sentry error and a throttled warning.
 */
const SALT = "a-stable-rate-limit-salt";
const NOW = 1_800_000_000_000;

function decision(success: boolean, reset: number): LimiterDecision {
  return { success, reset };
}

function telemetry(): RateLimitTelemetry & {
  errors: unknown[];
  warnings: string[];
} {
  return {
    errors: [],
    warnings: [],
    captureException(error: unknown) {
      this.errors.push(error);
    },
    warnThrottled(message: string) {
      this.warnings.push(message);
    },
  };
}

describe("salted key builder", () => {
  it("never exposes the raw identity and is deterministic", () => {
    const input = {
      route: "newsletter",
      identity: "asha@example.com",
      salt: SALT,
      userOrCreatorId: "creator_1",
      formId: "signup",
    };
    const key = buildRateLimitKey(input);
    expect(key).not.toContain("asha@example.com");
    expect(key.startsWith("newsletter:")).toBe(true);
    expect(key).toContain("creator_1");
    expect(key).toContain("signup");
    expect(buildRateLimitKey(input)).toBe(key);
  });

  it("changes with the salt and with the identity", () => {
    const base = { route: "contact", identity: "203.0.113.9", salt: SALT };
    expect(buildRateLimitKey(base)).not.toBe(
      buildRateLimitKey({ ...base, salt: "another-salt" }),
    );
    expect(buildRateLimitKey(base)).not.toBe(
      buildRateLimitKey({ ...base, identity: "203.0.113.10" }),
    );
  });

  it("contains only route, digest and the optional id components", () => {
    const base = { route: "booking", identity: "asha@example.com", salt: SALT };
    const minimal = buildRateLimitKey(base).split(":");
    expect(minimal).toHaveLength(2);
    expect(minimal[0]).toBe("booking");
    expect(minimal[1]).toMatch(/^[A-Za-z0-9_-]+$/u);
    expect(minimal[1]).toHaveLength(21);

    const withCreator = buildRateLimitKey({
      ...base,
      userOrCreatorId: "creator_1",
    }).split(":");
    expect(withCreator).toStrictEqual([...minimal, "creator_1"]);

    const withForm = buildRateLimitKey({
      ...base,
      userOrCreatorId: "creator_1",
      formId: "signup",
    }).split(":");
    expect(withForm).toStrictEqual([...minimal, "creator_1", "signup"]);
  });

  it("hides a long or unicode identity behind the same fixed digest", () => {
    const identity = "用户.name+tag@example.co.uk-".repeat(20);
    const key = buildRateLimitKey({ route: "quiz", identity, salt: SALT });
    expect(key).not.toContain(identity);
    expect(key.split(":")[1]).toHaveLength(21);
    expect(key).toBe(
      buildRateLimitKey({ route: "quiz", identity, salt: SALT }),
    );
  });
});

describe("sliding-window result", () => {
  it("allows a successful decision with no extra fields", async () => {
    const limit = slidingWindow(() => Promise.resolve(decision(true, NOW)));
    await expect(limit("key", NOW)).resolves.toStrictEqual({ allowed: true });
  });

  it("returns 429, RATE_LIMITED and only Retry-After", async () => {
    const limit = slidingWindow(() =>
      Promise.resolve(decision(false, NOW + 30_000)),
    );
    const result = await limit("key", NOW);
    expect(result).toStrictEqual({
      allowed: false,
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
      retryAfter: 30,
      headers: { "Retry-After": "30" },
    });
    expect(Object.keys(result.headers ?? {})).toEqual(["Retry-After"]);
  });

  it("rounds a partial second up and never returns zero", async () => {
    const limit = slidingWindow(() =>
      Promise.resolve(decision(false, NOW + 1)),
    );
    expect((await limit("key", NOW)).retryAfter).toBe(1);
  });

  it.each([
    { reset: NOW, expected: 1 },
    { reset: NOW + 1001, expected: 2 },
    { reset: NOW + 59_999, expected: 60 },
  ])(
    "turns a $reset reset into Retry-After $expected",
    async ({ reset, expected }) => {
      const limit = slidingWindow(() =>
        Promise.resolve(decision(false, reset)),
      );
      const result = await limit("key", NOW);
      expect(result.retryAfter).toBe(expected);
      expect(result.headers).toStrictEqual({ "Retry-After": String(expected) });
    },
  );

  it("passes the exact key to the limiter check", async () => {
    const check = vi.fn(() => Promise.resolve(decision(true, NOW)));
    await slidingWindow(check)("newsletter:digest:creator", NOW);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith("newsletter:digest:creator");
  });
});

describe("fail-open wrapper", () => {
  it("allows the request and reports when the limiter throws", async () => {
    const reporter = telemetry();
    const guarded = failOpen(
      () => Promise.reject(new Error("redis down")),
      reporter,
    );
    await expect(guarded("key", NOW)).resolves.toStrictEqual({ allowed: true });
    expect(reporter.errors).toHaveLength(1);
    expect(reporter.warnings).toEqual([
      "rate limiter unavailable; failing open",
    ]);
  });

  it("passes a successful decision through unchanged", async () => {
    const reporter = telemetry();
    const allowed = { allowed: true } as const;
    const guarded = failOpen(() => Promise.resolve(allowed), reporter);
    await expect(guarded("key", NOW)).resolves.toBe(allowed);
    expect(reporter.errors).toEqual([]);
    expect(reporter.warnings).toEqual([]);
  });

  it("forwards the key and clock to the wrapped checker", async () => {
    const reporter = telemetry();
    const check = vi.fn((_key: string, _now: number) =>
      Promise.resolve({ allowed: true } as const),
    );
    await failOpen(check, reporter)("contact:digest", NOW + 42);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith("contact:digest", NOW + 42);
  });

  it("captures the exact error and fails open on a synchronous throw", async () => {
    const reporter = telemetry();
    const failure = new Error("redis is down");
    const guarded = failOpen(() => {
      throw failure;
    }, reporter);
    await expect(guarded("key", NOW)).resolves.toStrictEqual({ allowed: true });
    expect(reporter.errors).toStrictEqual([failure]);
    expect(reporter.warnings).toStrictEqual([
      "rate limiter unavailable; failing open",
    ]);
  });

  it("fails open when the limiter rejects rather than throws", async () => {
    const reporter = telemetry();
    const failure = new Error("connection reset");
    const guarded = failOpen(() => Promise.reject(failure), reporter);
    await expect(guarded("key", NOW)).resolves.toStrictEqual({ allowed: true });
    expect(reporter.errors).toStrictEqual([failure]);
  });
});

describe("throttled warning", () => {
  it("emits at most once in a window and again after it", () => {
    let clock = NOW;
    const warn = throttledWarning(60_000, () => clock);
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    warn("first");
    clock += 30_000;
    warn("again");
    clock += 31_000;
    warn("later");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(1, "first");
    expect(spy).toHaveBeenNthCalledWith(2, "later");
    spy.mockRestore();
  });

  it("emits immediately on the first call and again exactly at the window edge", () => {
    let clock = NOW;
    const warn = throttledWarning(60_000, () => clock);
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    warn("a");
    clock += 59_999;
    warn("b");
    clock += 1;
    warn("c");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenNthCalledWith(2, "c");
    spy.mockRestore();
  });
});
