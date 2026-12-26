/**
 * Behaviours under test — the deploy-versioned cache key and purge helper:
 *
 * - The key is built from config (apex host + `/@{slug}` + `?v=<deployId>`).
 * - A missing token, zone or base URL disables the helper without a request.
 * - A failed Cloudflare call maps to a typed failure, not a thrown error.
 */
import { describe, expect, it } from "vitest";

import {
  PUBLIC_PAGE_INVALIDATION_EVENTS,
  cacheKey,
  mediaCacheKey,
  purgeProfile,
  purgePublicPageLifecycle,
} from "../../src/cache/purge";

const full = {
  CLOUDFLARE_API_BASE_URL: "https://cloudflare.test",
  CLOUDFLARE_API_TOKEN: "token",
  CLOUDFLARE_ZONE_ID: "zone",
};

describe("cache key", () => {
  it("uses the configured apex, @ path and deploy id", () => {
    expect(cacheKey("asha", "abc1234")).toBe(
      "https://splashh.me/@asha?v=abc1234",
    );
  });

  it("matches the marketing short deploy id when the API receives a full commit SHA", () => {
    const fullSha = "abcdef0123456789abcdef0123456789abcdef01";
    expect(cacheKey("asha", fullSha)).toBe(
      "https://splashh.me/@asha?v=abcdef0",
    );
    expect(mediaCacheKey("asset-id", fullSha)).toBe(
      "https://splashh.me/media/asset-id?v=abcdef0",
    );
  });

  it("shares one key between tagged and untagged arrivals", () => {
    expect(cacheKey("asha", "abc1234", "?src=qr")).toBe(
      cacheKey("asha", "abc1234"),
    );
    expect(
      cacheKey("asha", "abc1234", "?utm_source=instagram&src=qr&fbclid=x"),
    ).toBe("https://splashh.me/@asha?v=abc1234");
  });

  it("drops the tag and keeps unrelated sorted parameters", () => {
    expect(cacheKey("asha", "abc1234", "?b=2&src=qr&a=1")).toBe(
      "https://splashh.me/@asha?v=abc1234&a=1&b=2",
    );
  });
});

describe("purgeProfile", () => {
  it.each([
    { CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_ZONE_ID: "z" },
    {
      CLOUDFLARE_API_BASE_URL: "https://cloudflare.test",
      CLOUDFLARE_ZONE_ID: "z",
    },
    {
      CLOUDFLARE_API_BASE_URL: "https://cloudflare.test",
      CLOUDFLARE_API_TOKEN: "t",
    },
  ])("returns disabled when a value is missing", async (env) => {
    const result = await purgeProfile("asha", "abc1234", env);
    expect(result).toStrictEqual({
      status: "disabled",
      reason: "cache.purge.skipped",
    });
  });

  it("posts the exact URL, zone, method and auth header", async () => {
    const calls: Array<{ url: string; options: unknown }> = [];
    const fetcher = {
      post: (
        url: string,
        options: { headers: Record<string, string>; json: { files: string[] } },
      ) => {
        calls.push({ url, options });
        return Promise.resolve(undefined);
      },
    };
    const result = await purgeProfile("asha", "abc1234", full, fetcher);
    expect(result).toStrictEqual({ status: "sent" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://cloudflare.test/zones/zone/purge_cache",
    );
    expect(calls[0]?.options).toMatchObject({
      headers: { authorization: "Bearer token" },
      json: { files: ["https://splashh.me/@asha?v=abc1234"] },
    });
  });

  it("maps an unreachable Cloudflare API to a typed failure", async () => {
    const fetcher = {
      post: () => Promise.reject(new Error("ECONNREFUSED")),
    };
    const result = await purgeProfile("asha", "abc1234", full, fetcher);
    expect(result).toStrictEqual({
      status: "failed",
      code: "UPSTREAM_UNAVAILABLE",
    });
  });
});

describe("purgePublicPageLifecycle", () => {
  it("covers publish, unpublish, suspension, lock and deletion", () => {
    expect(PUBLIC_PAGE_INVALIDATION_EVENTS).toStrictEqual([
      "publish",
      "unpublish",
      "suspension",
      "lock",
      "deletion",
    ]);
  });

  it.each(PUBLIC_PAGE_INVALIDATION_EVENTS)(
    "purges the normalized deploy-versioned URL on %s",
    async (event) => {
      const files: string[][] = [];
      const fetcher = {
        post: (
          _url: string,
          options: {
            headers: Record<string, string>;
            json: { files: string[] };
          },
        ) => {
          files.push(options.json.files);
          return Promise.resolve(undefined);
        },
      };
      const result = await purgePublicPageLifecycle({
        slug: "asha",
        deployId: "abc1234",
        event,
        env: full,
        fetcher,
      });
      expect(result).toStrictEqual({ status: "sent" });
      expect(files).toStrictEqual([["https://splashh.me/@asha?v=abc1234"]]);
    },
  );
});
