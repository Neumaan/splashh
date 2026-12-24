import { limits } from "@saas/config/limits";
import { describe, expect, it, vi } from "vitest";

import {
  createShortLinkLookupCache,
  shortLinkLookupKey,
  type LookupRedisPort,
} from "../../src/short-links/lookup-cache";

function fakeRedis() {
  const get = vi.fn((_key: string): Promise<unknown> => Promise.resolve(null));
  const set = vi.fn(() => Promise.resolve("OK"));
  const redis: LookupRedisPort = { get, set };
  return { redis, get, set };
}

describe("short identity-only lookup cache (T07.03)", () => {
  it("uses a versioned prefixed key per code", () => {
    expect(shortLinkLookupKey("ab12cd34")).toBe(
      "short-link-lookup:v1:ab12cd34",
    );
  });

  it("reads only non-empty string identities and treats everything else as a miss", async () => {
    const f = fakeRedis();
    const cache = createShortLinkLookupCache(f.redis);
    for (const value of [undefined, null, "", 42, { id: "x" }, ["x"]]) {
      f.get.mockResolvedValueOnce(value);
      await expect(cache.get("ab12cd34")).resolves.toBeUndefined();
    }
    f.get.mockResolvedValueOnce("01980000-0000-7000-8000-0000000000a1");
    await expect(cache.get("ab12cd34")).resolves.toBe(
      "01980000-0000-7000-8000-0000000000a1",
    );
    expect(f.get).toHaveBeenCalledWith("short-link-lookup:v1:ab12cd34");
  });

  it("stores only the link id with the configured expiry", async () => {
    const f = fakeRedis();
    const cache = createShortLinkLookupCache(f.redis);
    await cache.set("ab12cd34", "link-id");
    expect(f.set).toHaveBeenCalledWith(
      "short-link-lookup:v1:ab12cd34",
      "link-id",
      { ex: limits.shortLinks.lookupCacheTtlSeconds },
    );

    const custom = createShortLinkLookupCache(f.redis, 12);
    await custom.set("ab12cd34", "link-id");
    expect(f.set).toHaveBeenLastCalledWith(
      "short-link-lookup:v1:ab12cd34",
      "link-id",
      { ex: 12 },
    );
  });
});
