import type { PlatformDb } from "@saas/db";
import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  findLiveMediaAsset: vi.fn(),
  hasLiveMediaReference: vi.fn(),
}));

vi.mock("@saas/db", () => ({
  findLiveMediaAsset: dbMocks.findLiveMediaAsset,
  hasLiveMediaReference: dbMocks.hasLiveMediaReference,
}));

import {
  authorizeLiveMediaAccess,
  LIVE_MEDIA_CACHE_CONTROL,
  purgeLostLiveMediaReferences,
  REVOKED_MEDIA_CACHE_CONTROL,
  warnIncompletePurge,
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
const ASSET_A = "01950000-0000-7000-8000-000000000101";
const ASSET_B = "01950000-0000-7000-8000-000000000102";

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

describe("purgeLostLiveMediaReferences", () => {
  it("purges only assets losing their last live reference along with the page URLs", async () => {
    const purgeMediaAssets = vi.fn().mockResolvedValue({ status: "sent" });
    const purgeSlug = vi.fn().mockResolvedValue({ status: "sent" });
    dbMocks.hasLiveMediaReference.mockImplementation(
      (_db: unknown, input: { assetId: string }) =>
        Promise.resolve(input.assetId === ASSET_B),
    );

    const result = await purgeLostLiveMediaReferences(db, {
      userId: OWNER_ID,
      assetIds: [ASSET_A, ASSET_B],
      pageSlugs: ["asha"],
      cachePurger: { purgeMediaAssets, purgeSlug },
    });

    expect(dbMocks.hasLiveMediaReference).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      assetId: ASSET_A,
    });
    expect(dbMocks.hasLiveMediaReference).toHaveBeenCalledWith(db, {
      userId: OWNER_ID,
      assetId: ASSET_B,
    });
    expect(result).toStrictEqual({
      removedLiveAssets: [ASSET_A],
      purged: "media",
      purge: { status: "sent" },
    });
    expect(purgeMediaAssets).toHaveBeenCalledTimes(1);
    expect(purgeMediaAssets).toHaveBeenCalledWith([ASSET_A], ["asha"]);
    expect(purgeSlug).not.toHaveBeenCalled();
  });

  it("purges affected page URLs when every asset still has another live reference", async () => {
    const purgeMediaAssets = vi.fn().mockResolvedValue({ status: "sent" });
    const purgeSlug = vi.fn().mockResolvedValue({ status: "sent" });
    dbMocks.hasLiveMediaReference.mockResolvedValue(true);

    const result = await purgeLostLiveMediaReferences(db, {
      userId: OWNER_ID,
      assetIds: [ASSET_A],
      pageSlugs: ["asha"],
      cachePurger: { purgeMediaAssets, purgeSlug },
    });

    expect(result).toStrictEqual({
      removedLiveAssets: [],
      purged: "slug",
      purge: { status: "sent" },
    });
    expect(purgeMediaAssets).not.toHaveBeenCalled();
    expect(purgeSlug).toHaveBeenCalledWith("asha");
  });

  it("still purges page URLs through the slug path when media purge is unavailable or failed", async () => {
    const purgeSlug = vi.fn().mockResolvedValue({ status: "sent" });
    dbMocks.hasLiveMediaReference.mockResolvedValue(false);

    const unavailable = await purgeLostLiveMediaReferences(db, {
      userId: OWNER_ID,
      assetIds: [ASSET_A],
      pageSlugs: ["asha"],
      cachePurger: { purgeSlug },
    });
    expect(unavailable).toStrictEqual({
      removedLiveAssets: [ASSET_A],
      purged: "slug",
      purge: {
        status: "disabled",
        reason: "cache.media_purge.not_configured",
      },
    });
    expect(purgeSlug).toHaveBeenCalledWith("asha");

    const purgeMediaAssets = vi
      .fn()
      .mockResolvedValue({ status: "failed", code: "UPSTREAM_UNAVAILABLE" });
    purgeSlug.mockClear();
    const failed = await purgeLostLiveMediaReferences(db, {
      userId: OWNER_ID,
      assetIds: [ASSET_A],
      pageSlugs: ["asha"],
      cachePurger: { purgeSlug, purgeMediaAssets },
    });
    expect(failed).toStrictEqual({
      removedLiveAssets: [ASSET_A],
      purged: "slug",
      purge: { status: "failed", code: "UPSTREAM_UNAVAILABLE" },
    });
    expect(purgeSlug).toHaveBeenCalledWith("asha");
  });

  it("warns for incomplete purges and normalizes a missing purger result", () => {
    const warn = vi.fn();
    warnIncompletePurge(
      { warn },
      {
        event: "pages.delete_purge_incomplete",
        pageId: "page-1",
        purge: { status: "sent" },
      },
    );
    expect(warn).not.toHaveBeenCalled();

    warnIncompletePurge(
      { warn },
      {
        event: "pages.delete_purge_incomplete",
        pageId: "page-1",
        purge: null,
      },
    );
    expect(warn).toHaveBeenCalledWith({
      event: "pages.delete_purge_incomplete",
      pageId: "page-1",
      purge: { status: "disabled", reason: "cache.purge.not_configured" },
    });
  });
});
