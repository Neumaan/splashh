import type { PlatformDb } from "@saas/db";
import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  findLiveMediaAsset: vi.fn(),
  listPageLiveMediaAssetIds: vi.fn(),
  clearPageLiveMediaPlacements: vi.fn(),
  hasLiveMediaReference: vi.fn(),
}));

vi.mock("@saas/db", () => ({
  findLiveMediaAsset: dbMocks.findLiveMediaAsset,
  listPageLiveMediaAssetIds: dbMocks.listPageLiveMediaAssetIds,
  clearPageLiveMediaPlacements: dbMocks.clearPageLiveMediaPlacements,
  hasLiveMediaReference: dbMocks.hasLiveMediaReference,
}));

import {
  authorizeLiveMediaAccess,
  LIVE_MEDIA_CACHE_CONTROL,
  REVOKED_MEDIA_CACHE_CONTROL,
  releaseLiveMediaReferences,
} from "../../src/media/access";

/**
 * Live media authorization seam behavior (T06.11, D228/D238):
 * - Live bytes are authorized against the API row before any cache response;
 *   a missing live reference is a `no-store` 404.
 * - Successful live authorization requires browser revalidation.
 * - Releasing live references clears placements, purges only assets whose last
 *   live reference disappeared, and purges the affected page URLs with them.
 * - Draft/version/hold protected assets with another live reference are kept.
 */

// The seam only reads/writes through the mocked db helpers; the Drizzle client
// type is wider than the test double needs.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment
const db = {} as PlatformDb;

const OWNER_ID = "01950000-0000-7000-8000-000000000001";
const PAGE_ID = "01950000-0000-7000-8000-000000000011";
const ASSET_A = "01950000-0000-7000-8000-000000000101";
const ASSET_B = "01950000-0000-7000-8000-000000000102";
const DEPLOY_ID = "deploy-1";

const purgeEnv = {
  CLOUDFLARE_API_BASE_URL: "https://cloudflare.test",
  CLOUDFLARE_API_TOKEN: "token",
  CLOUDFLARE_ZONE_ID: "zone",
};

function fakeAsset(id: string) {
  return {
    id,
    userId: OWNER_ID,
    filename: "photo.png",
    kind: "image",
    status: "ready",
    contentType: "image/png",
    byteLength: 100,
    width: 10,
    height: 10,
    failureReason: null,
    suggestedAlt: "photo",
    uploadKey: `media/${OWNER_ID}/${id}/upload`,
    originalKey: `media/${OWNER_ID}/${id}/original`,
    confirmedAt: new Date("2026-12-14T10:00:00.000Z"),
    readyAt: new Date("2026-12-14T10:00:00.000Z"),
    deletionClaimedAt: null,
    createdAt: new Date("2026-12-14T10:00:00.000Z"),
    updatedAt: new Date("2026-12-14T10:00:00.000Z"),
  };
}

describe("authorizeLiveMediaAccess", () => {
  it("authorizes a ready asset with a live reference and requires revalidation", async () => {
    const asset = fakeAsset(ASSET_A);
    dbMocks.findLiveMediaAsset.mockResolvedValue(asset);

    const result = await authorizeLiveMediaAccess(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });

    expect(result).toStrictEqual({
      status: "ok",
      cacheControl: LIVE_MEDIA_CACHE_CONTROL,
      asset,
    });
    expect(LIVE_MEDIA_CACHE_CONTROL).toBe("public, max-age=0, must-revalidate");
    expect(dbMocks.findLiveMediaAsset).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });
  });

  it("fails closed with a no-store 404 when no live reference exists", async () => {
    dbMocks.findLiveMediaAsset.mockResolvedValue(undefined);

    const result = await authorizeLiveMediaAccess(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });

    expect(result).toStrictEqual({
      status: "not-found",
      cacheControl: REVOKED_MEDIA_CACHE_CONTROL,
    });
    expect(REVOKED_MEDIA_CACHE_CONTROL).toBe("no-store");
    expect("asset" in result).toBe(false);
  });

  it("re-authorizes on every request so revocation applies before cached bytes", async () => {
    const asset = fakeAsset(ASSET_A);
    dbMocks.findLiveMediaAsset.mockResolvedValueOnce(asset);
    dbMocks.findLiveMediaAsset.mockResolvedValueOnce(undefined);

    const allowed = await authorizeLiveMediaAccess(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });
    const revoked = await authorizeLiveMediaAccess(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });

    expect(allowed.status).toBe("ok");
    expect(allowed.cacheControl).toBe(LIVE_MEDIA_CACHE_CONTROL);
    expect(LIVE_MEDIA_CACHE_CONTROL).not.toContain("immutable");
    expect(LIVE_MEDIA_CACHE_CONTROL).not.toContain("private");
    expect(revoked).toStrictEqual({
      status: "not-found",
      cacheControl: "no-store",
    });
    expect(dbMocks.findLiveMediaAsset).toHaveBeenCalledTimes(2);
  });

  it("refuses private cache storage for revoked or unauthorized media", async () => {
    dbMocks.findLiveMediaAsset.mockResolvedValue(undefined);

    const result = await authorizeLiveMediaAccess(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });

    // A CDN or browser must not store a refusal for later playback; each
    // denied request misses the cache and rechecks live authorization.
    expect(result.cacheControl).toBe("no-store");
    expect(result.status).toBe("not-found");
    expect(result.cacheControl).not.toContain("public");
    expect(result.cacheControl).not.toContain("max-age");
  });
});

describe("releaseLiveMediaReferences", () => {
  it("clears page live placements and purges only assets losing their last live reference", async () => {
    const calls: Array<{ url: string; files: string[] }> = [];
    dbMocks.listPageLiveMediaAssetIds.mockResolvedValue([ASSET_A, ASSET_B]);
    dbMocks.clearPageLiveMediaPlacements.mockResolvedValue(undefined);
    dbMocks.hasLiveMediaReference.mockImplementation(
      (_db: unknown, input: { assetId: string }) =>
        Promise.resolve(input.assetId === ASSET_B),
    );

    const result = await releaseLiveMediaReferences(db, {
      userId: OWNER_ID,
      pageId: PAGE_ID,
      pageSlugs: ["asha"],
      deployId: DEPLOY_ID,
      env: purgeEnv,
      fetcher: {
        post: (url, options) => {
          calls.push({ url, files: options.json.files });
          return Promise.resolve(undefined);
        },
      },
    });

    expect(dbMocks.listPageLiveMediaAssetIds).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      pageId: PAGE_ID,
    });
    expect(dbMocks.clearPageLiveMediaPlacements).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      pageId: PAGE_ID,
    });
    expect(dbMocks.hasLiveMediaReference).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });
    expect(dbMocks.hasLiveMediaReference).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      assetId: ASSET_B,
    });
    expect(result.removedLiveAssets).toStrictEqual([ASSET_A]);
    expect(result.purge).toStrictEqual({ status: "sent" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://cloudflare.test/zones/zone/purge_cache",
    );
    expect(calls[0]?.files).toStrictEqual([
      "https://splashh.me/media/01950000-0000-7000-8000-000000000101?v=deploy-1",
      "https://splashh.me/@asha?v=deploy-1",
    ]);
  });

  it("returns no purge when every asset still has another live reference", async () => {
    const post = vi.fn();
    dbMocks.listPageLiveMediaAssetIds.mockResolvedValue([ASSET_A]);
    dbMocks.clearPageLiveMediaPlacements.mockResolvedValue(undefined);
    dbMocks.hasLiveMediaReference.mockResolvedValue(true);

    const result = await releaseLiveMediaReferences(db, {
      userId: OWNER_ID,
      pageId: PAGE_ID,
      pageSlugs: ["asha"],
      deployId: DEPLOY_ID,
      env: purgeEnv,
      fetcher: { post },
    });

    expect(result).toStrictEqual({ removedLiveAssets: [], purge: null });
    expect(post).not.toHaveBeenCalled();
  });
});
