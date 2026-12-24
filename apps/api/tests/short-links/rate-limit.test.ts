import { describe, expect, it, vi } from "vitest";

import {
  createMemoryRedirectCheck,
  createRedirectLimiter,
} from "../../src/short-links/rate-limit";

const NOW = Date.UTC(2026, 11, 14, 10, 0, 0);
const MINUTE = 60_000;

function telemetry() {
  return {
    captureException: vi.fn(),
    warnThrottled: vi.fn(),
  };
}

describe("in-memory redirect rate limiter (D114)", () => {
  it("allows requests up to the configured per-minute ceiling and blocks the next", async () => {
    const now = NOW;
    const limiter = createRedirectLimiter({
      limitPerMinute: 3,
      nowMs: () => now,
      salt: "test-salt",
      telemetry: telemetry(),
    });
    await expect(limiter("203.0.113.1", now)).resolves.toStrictEqual({
      allowed: true,
    });
    await expect(limiter("203.0.113.1", now)).resolves.toStrictEqual({
      allowed: true,
    });
    await expect(limiter("203.0.113.1", now)).resolves.toStrictEqual({
      allowed: true,
    });
    const blocked = await limiter("203.0.113.1", now);
    expect(blocked).toMatchObject({
      allowed: false,
      status: 429,
      code: "RATE_LIMITED",
      retryAfter: 60,
      headers: { "Retry-After": "60" },
    });
  });

  it("isolates clients by salted IP digest and never exposes the raw IP", async () => {
    const now = NOW;
    const limiter = createRedirectLimiter({
      limitPerMinute: 1,
      nowMs: () => now,
      salt: "test-salt",
      telemetry: telemetry(),
    });
    await expect(limiter("203.0.113.1", now)).resolves.toMatchObject({
      allowed: true,
    });
    await expect(limiter("203.0.113.2", now)).resolves.toMatchObject({
      allowed: true,
    });
    await expect(limiter("203.0.113.1", now)).resolves.toMatchObject({
      allowed: false,
    });
  });

  it("slides the window so an expired oldest hit frees capacity", async () => {
    let now = NOW;
    const check = createMemoryRedirectCheck({
      limitPerMinute: 2,
      nowMs: () => now,
    });
    await expect(check("k")).resolves.toStrictEqual({
      success: true,
      reset: NOW + MINUTE,
    });
    now += 10_000;
    await expect(check("k")).resolves.toStrictEqual({
      success: true,
      reset: NOW + 10_000 + MINUTE,
    });
    now += 10_000;
    await expect(check("k")).resolves.toStrictEqual({
      success: false,
      reset: NOW + MINUTE,
    });
    // The first hit is now exactly one window old and drops out.
    now = NOW + MINUTE;
    await expect(check("k")).resolves.toMatchObject({ success: true });
    // Only hits strictly inside the window remain; the second hit expired at
    // NOW + 10_000 + MINUTE.
    now = NOW + 10_000 + MINUTE;
    await expect(check("k")).resolves.toMatchObject({ success: true });
  });

  it("honors a custom window length", async () => {
    let now = NOW;
    const check = createMemoryRedirectCheck({
      limitPerMinute: 1,
      nowMs: () => now,
      windowMs: 10_000,
    });
    await expect(check("k")).resolves.toMatchObject({ success: true });
    now += 9_999;
    await expect(check("k")).resolves.toMatchObject({ success: false });
    now += 1;
    await expect(check("k")).resolves.toMatchObject({ success: true });
  });

  it("fails open and reports telemetry when the check throws", async () => {
    const t = telemetry();
    const limiter = createRedirectLimiter({
      limitPerMinute: 1,
      nowMs: () => {
        throw new Error("clock unavailable");
      },
      salt: "test-salt",
      telemetry: t,
    });
    await expect(limiter("203.0.113.1", NOW)).resolves.toStrictEqual({
      allowed: true,
    });
    expect(t.captureException).toHaveBeenCalledWith(expect.any(Error));
    expect(t.warnThrottled).toHaveBeenCalledWith(
      "rate limiter unavailable; failing open",
    );
  });
});
