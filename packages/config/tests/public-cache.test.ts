import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import {
  publicPageCacheHeaders,
  publicPageDeniedHeaders,
  publicPagePermission,
  publicProfileCacheKey,
  normalizePublicCacheSearch,
  renewPublicPagePermission,
} from "../public-cache";

describe("public profile cache key normalization (D134)", () => {
  it("uses the configured origin, @ path and deploy id", () => {
    expect(publicProfileCacheKey("https://splashh.me", "asha", "abc1234")).toBe(
      "https://splashh.me/@asha?v=abc1234",
    );
  });

  it("strips fbclid, igsh and utm_* so tagged and untagged arrivals share a key", () => {
    const untagged = publicProfileCacheKey(
      "https://splashh.me",
      "asha",
      "abc1234",
    );
    const tagged = publicProfileCacheKey(
      "https://splashh.me",
      "asha",
      "abc1234",
      "?utm_source=instagram&fbclid=xyz&igsh=abc&utm_campaign=launch",
    );
    expect(tagged).toBe(untagged);
  });

  it("normalizes parameter order and case for the same deterministic key", () => {
    expect(normalizePublicCacheSearch("?b=2&a=1")).toBe("a=1&b=2");
    expect(normalizePublicCacheSearch("a=1")).toBe("a=1");
    expect(normalizePublicCacheSearch("?src=qr&UTM_SOURCE=x")).toBe("src=qr");
    expect(normalizePublicCacheSearch("?fbclid=x&FBCLID=y&v=old")).toBe("");
  });

  it("keeps duplicate parameter names stable while sorting distinct names", () => {
    expect(normalizePublicCacheSearch("?c=3&a=first&b=2&a=second")).toBe(
      "a=first&a=second&b=2&c=3",
    );
    expect(normalizePublicCacheSearch("?z=1&y=2&x=3")).toBe("x=3&y=2&z=1");
  });

  it("strips every trailing slash from the configured origin", () => {
    expect(
      publicProfileCacheKey("https://splashh.me///", "asha", "abc1234"),
    ).toBe("https://splashh.me/@asha?v=abc1234");
  });

  it("retains non-tracking arrival parameters in the key", () => {
    expect(
      publicProfileCacheKey(
        "https://splashh.me",
        "asha",
        "abc1234",
        "?src=qr&utm_source=ig",
      ),
    ).toBe("https://splashh.me/@asha?v=abc1234&src=qr");
  });

  it("strips a trailing slash from the configured origin", () => {
    expect(
      publicProfileCacheKey("https://splashh.me/", "asha", "abc1234"),
    ).toBe("https://splashh.me/@asha?v=abc1234");
  });
});

const T0 = Date.parse("2026-12-23T10:00:00.000Z");
const MINUTE_MS = 60_000;

describe("verified-public five-minute permission policy (Spec 7, D134)", () => {
  it("serves and caches at t0 within the ceiling", () => {
    const decision = publicPagePermission({ verifiedAtMs: T0, nowMs: T0 });
    expect(decision.allowed).toBe(true);
    expect(decision.remainingSeconds).toBe(
      limits.cache.verifiedPublicCeilingSeconds,
    );
    expect(decision.headers["Cache-Control"]).toBe(
      "max-age=0, must-revalidate",
    );
    expect(decision.headers["CDN-Cache-Control"]).toBe("max-age=300");
    expect(decision.headers["Cloudflare-CDN-Cache-Control"]).toBe(
      "max-age=300",
    );
    expect(decision.headers["Surrogate-Control"]).toBe("max-age=300");
    expect(decision.headers).not.toHaveProperty("Set-Cookie");
    expect(decision.headers).not.toHaveProperty("Vary");
  });

  it("allows renewal at t0+4m while permission remains", () => {
    const decision = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 4 * MINUTE_MS,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.remainingSeconds).toBe(60);
    expect(decision.edgeTtlSeconds).toBe(60);
  });

  it("refuses at t0+5m so old HTML cannot be served", () => {
    const decision = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 5 * MINUTE_MS,
    });
    expect(decision).toMatchObject({
      allowed: false,
      reason: "verification-expired",
      remainingSeconds: 0,
      edgeTtlSeconds: 0,
    });
    expect(decision.headers).toStrictEqual(publicPageDeniedHeaders());
    expect(decision.headers["Cache-Control"]).toBe("no-store");
    expect(decision.headers["CDN-Cache-Control"]).toBe("max-age=0");
    expect(decision.headers["Cloudflare-CDN-Cache-Control"]).toBe("max-age=0");
    expect(decision.headers["Surrogate-Control"]).toBe("max-age=0");
  });

  it("counts inherited Age against the ceiling and never restarts on copy", () => {
    const copied = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 3 * MINUTE_MS,
      inheritedAgeSeconds: 2 * 60,
    });
    expect(copied.allowed).toBe(false);

    const older = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 2 * MINUTE_MS,
      inheritedAgeSeconds: 2 * 60,
    });
    expect(older.allowed).toBe(true);
    expect(older.remainingSeconds).toBe(60);
    expect(older.edgeTtlSeconds).toBe(60);
  });

  it("bounds edge metadata by the next visibility transition", () => {
    const transition = T0 + 90_000;
    const decision = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0,
      nextVisibilityTransitionMs: transition,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.edgeTtlSeconds).toBe(90);
    expect(decision.headers["Surrogate-Control"]).toBe("max-age=90");
  });

  it("ignores a null transition and fails closed on a malformed one", () => {
    const noTransition = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0,
      nextVisibilityTransitionMs: null,
    });
    expect(noTransition.edgeTtlSeconds).toBe(300);

    const malformed = publicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0,
      nextVisibilityTransitionMs: Number.NaN,
    });
    expect(malformed).toMatchObject({
      allowed: false,
      reason: "invalid-input",
      edgeTtlSeconds: 0,
    });
    expect(malformed.headers["Cache-Control"]).toBe("no-store");
  });

  it("renews only after a fresh successful verification", () => {
    const succeeded = renewPublicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 4 * MINUTE_MS,
      verificationSucceeded: true,
    });
    expect(succeeded.allowed).toBe(true);
    expect(succeeded.remainingSeconds).toBe(
      limits.cache.verifiedPublicCeilingSeconds,
    );

    const failed = renewPublicPagePermission({
      verifiedAtMs: T0,
      nowMs: T0 + 5 * MINUTE_MS,
      verificationSucceeded: false,
    });
    expect(failed).toMatchObject({
      allowed: false,
      reason: "verification-expired",
    });
    expect(publicPageCacheHeaders(failed)["Cache-Control"]).toBe("no-store");
  });

  it("rejects malformed or negative inputs fail-closed", () => {
    const nan = publicPagePermission({
      verifiedAtMs: Number.NaN,
      nowMs: T0,
    });
    expect(nan).toMatchObject({
      allowed: false,
      reason: "invalid-input",
    });
    expect(
      publicPagePermission({
        verifiedAtMs: T0,
        nowMs: T0,
        inheritedAgeSeconds: -1,
      }),
    ).toMatchObject({
      allowed: false,
      reason: "invalid-input",
    });
  });
});
