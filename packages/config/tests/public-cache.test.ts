import { describe, expect, it } from "vitest";

import {
  normalizeDeployId,
  normalizePublicCacheSearch,
  publicProfileCacheKey,
} from "../public-cache";

/**
 * T07.01/T07.07 cache-key normalization: source and campaign tags (including
 * `src=qr`) are stripped from the deploy-versioned HTML cache key so tagged
 * and untagged arrivals share one HTML entry, while the visitor URL keeps the
 * tag for attribution.
 */
describe("public profile cache key (T07.01, T07.07)", () => {
  it("drops src=qr and campaign parameters from the key", () => {
    expect(
      publicProfileCacheKey("https://splashh.me", "asha", "abc1234", "?src=qr"),
    ).toBe("https://splashh.me/@asha?v=abc1234");
    expect(
      publicProfileCacheKey(
        "https://splashh.me",
        "asha",
        "abc1234",
        "?utm_source=instagram&src=qr&fbclid=xyz&igsh=abc",
      ),
    ).toBe("https://splashh.me/@asha?v=abc1234");
  });

  it("normalizes parameter case and keeps unrelated parameters sorted", () => {
    expect(
      normalizePublicCacheSearch("?SRC=qr&UTM_CAMPAIGN=launch&b=2&a=1"),
    ).toBe("a=1&b=2");
    expect(
      publicProfileCacheKey(
        "https://splashh.me/",
        "asha",
        "abc1234",
        "?b=2&src=qr&a=1",
      ),
    ).toBe("https://splashh.me/@asha?v=abc1234&a=1&b=2");
  });

  it("replaces any v parameter with the configured deploy id", () => {
    expect(
      publicProfileCacheKey(
        "https://splashh.me",
        "asha",
        "abcdef1234567890",
        "?v=forged&src=qr",
      ),
    ).toBe("https://splashh.me/@asha?v=abcdef1");
    expect(normalizeDeployId(undefined)).toBe("unknown");
  });

  it("shares one key for tagged and untagged arrivals", () => {
    const tagged = publicProfileCacheKey(
      "https://splashh.me",
      "asha",
      "abc1234",
      "?src=qr",
    );
    const untagged = publicProfileCacheKey(
      "https://splashh.me",
      "asha",
      "abc1234",
    );
    expect(tagged).toBe(untagged);
  });
});
