import { limits } from "@saas/config/limits";
import { describe, expect, it, vi } from "vitest";

import { createQrCache } from "../../src/qr/cache";
import { generateQr } from "../../src/qr/generator";
import { createQrService, profileQrPayload } from "../../src/qr/service";

function fakeImage(payload: string): Awaited<ReturnType<typeof generateQr>> {
  const bytes = Buffer.from(payload, "utf8");
  return {
    bytes,
    format: "png",
    sizePx: 512,
    widthPx: 512,
    heightPx: 512,
    contentType: "image/png",
  };
}

describe("QR generation cache (T07.07)", () => {
  const ttlSeconds = limits.qr.cacheTtlSeconds;
  const maxEntries = limits.qr.cacheEntries;

  it("expires entries at the configured TTL and refreshes recency on read", () => {
    let now = 0;
    const cache = createQrCache({
      maxEntries,
      ttlSeconds,
      nowMs: () => now,
    });
    const first = fakeImage("first");
    cache.set("a", first);
    now = ttlSeconds * 1000 - 1;
    expect(cache.get("a")).toBe(first);
    now = ttlSeconds * 1000;
    expect(cache.get("a")).toBeUndefined();
  });

  it("evicts the least recently used entry at the configured ceiling", () => {
    let now = 0;
    const cache = createQrCache({
      maxEntries: 2,
      ttlSeconds,
      nowMs: () => now,
    });
    const a = fakeImage("a");
    const b = fakeImage("b");
    const c = fakeImage("c");
    cache.set("a", a);
    cache.set("b", b);
    now = 1;
    expect(cache.get("a")).toBe(a);
    cache.set("c", c);
    expect(cache.get("a")).toBe(a);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("c")).toBe(c);
  });

  it("does not retain entries when the ceiling is zero or fewer", () => {
    const cache = createQrCache({
      maxEntries: 0,
      ttlSeconds,
      nowMs: () => 0,
    });
    cache.set("a", fakeImage("a"));
    expect(cache.get("a")).toBeUndefined();
  });

  it("serves repeated QR renders from cache and regenerates on TTL expiry", async () => {
    let now = 0;
    const generate = vi.fn(async (input) => generateQr(input));
    const service = createQrService({
      nowMs: () => now,
      generate,
    });
    const request = {
      payload: profileQrPayload("ada"),
      filename: "page-ada-qr.png",
    };
    const first = await service.render(request);
    const second = await service.render(request);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(second.dataBase64).toBe(first.dataBase64);

    now = ttlSeconds * 1000;
    await service.render(request);
    expect(generate).toHaveBeenCalledTimes(2);

    await service.render({ ...request, payload: profileQrPayload("grace") });
    expect(generate).toHaveBeenCalledTimes(3);
  });
});
