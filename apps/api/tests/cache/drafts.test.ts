/**
 * Behaviors under test — API draft-cache refresh seam (D231, T06.03):
 *
 * - The cache key is owner/page namespaced with a stable prefix/version.
 * - Writes carry the exact `{etag, document}` JSON payload with the TTL.
 * - Cache failures are logged and swallowed; Private R2 stays authoritative.
 */
import type { PageDocumentV1Draft } from "@saas/api-contract";
import { describe, expect, it, vi } from "vitest";

import {
  createDraftCache,
  draftCacheKey,
  scheduleDraftCacheRefresh,
  type DraftCacheRefreshInput,
  type DraftCacheRedisPort,
} from "../../src/cache/drafts";

const DOCUMENT: PageDocumentV1Draft = {
  schemaVersion: 1,
  profile: { displayName: "Asha" },
  blocks: [],
};

const INPUT: DraftCacheRefreshInput = {
  ownerId: "owner-1",
  pageId: "page-1",
  etag: "etag-1",
  document: DOCUMENT,
};

describe("draftCacheKey", () => {
  it("namespaces the key by owner and page", () => {
    expect(draftCacheKey("owner-1", "page-1")).not.toBe(
      draftCacheKey("owner-1", "page-2"),
    );
    expect(draftCacheKey("owner-1", "page-1")).not.toBe(
      draftCacheKey("owner-2", "page-1"),
    );
    expect(draftCacheKey("owner-1", "page-1")).toContain("owner-1");
    expect(draftCacheKey("owner-1", "page-1")).toContain("page-1");
  });
});

describe("createDraftCache (D231)", () => {
  it("stores the etag and document as JSON with the cache TTL", async () => {
    const set = vi.fn().mockResolvedValue("OK");
    const redis: DraftCacheRedisPort = { set };
    const cache = createDraftCache(redis);

    await cache.refresh(INPUT);

    expect(set).toHaveBeenCalledTimes(1);
    const [key, payload, options] = set.mock.calls[0] ?? [];
    expect(key).toBe(draftCacheKey("owner-1", "page-1"));
    expect(JSON.parse(String(payload))).toStrictEqual({
      etag: "etag-1",
      document: DOCUMENT,
    });
    expect(options).toStrictEqual({ ex: 60 * 60 });
  });
});

describe("scheduleDraftCacheRefresh (D231)", () => {
  it("does nothing when no cache is configured", () => {
    expect(() => scheduleDraftCacheRefresh(undefined, INPUT)).not.toThrow();
  });

  it("starts the refresh without blocking the caller", async () => {
    let resolveRefresh: (() => void) | undefined;
    const refresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    const pending = scheduleDraftCacheRefresh({ refresh }, INPUT);
    expect(pending).toBeUndefined();
    expect(refresh).toHaveBeenCalledWith(INPUT);
    resolveRefresh?.();
    await Promise.resolve();
  });

  it("logs and swallows a cache failure so the R2 save stays successful", async () => {
    const warn = vi.fn();
    const refresh = vi.fn().mockRejectedValue(new Error("upstash down"));
    scheduleDraftCacheRefresh({ refresh }, INPUT, { warn });
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledTimes(1);
    });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "pages.draft_cache_refresh_failed",
        pageId: "page-1",
        error: "upstash down",
      }),
    );
  });
});
