import type { PlatformDb } from "@saas/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

const dbMocks = vi.hoisted(() => ({
  cleanupExpiredUnconfirmedMedia: vi.fn(),
  finalizeOwnedMediaDeletion: vi.fn(),
  listMediaAssetStorageKeys: vi.fn(),
  listOwnerMediaStorageKeys: vi.fn(),
  releaseOwnedMediaDeletionClaim: vi.fn(),
}));

vi.mock("@saas/db", () => ({
  cleanupExpiredUnconfirmedMedia: dbMocks.cleanupExpiredUnconfirmedMedia,
  finalizeOwnedMediaDeletion: dbMocks.finalizeOwnedMediaDeletion,
  listMediaAssetStorageKeys: dbMocks.listMediaAssetStorageKeys,
  listOwnerMediaStorageKeys: dbMocks.listOwnerMediaStorageKeys,
  releaseOwnedMediaDeletionClaim: dbMocks.releaseOwnedMediaDeletionClaim,
}));

import { createMediaCleanup } from "../../src/media/cleanup";
import type { MediaStorage } from "../../src/storage/r2-media";

/**
 * Media cleanup jobs behavior (T06.11, D239):
 * - Unconfirmed upload objects older than 24h are deleted with their originals
 *   and variants before the asset row is finalized.
 * - One failed object releases that asset's deletion claim, does not strand the
 *   rest of the claimed batch, and the first error is still reported.
 * - Unconfigured storage fails explicitly when stored keys must be deleted.
 * - Account deletion removes every stored key the creator still owns.
 */

// The cleanup jobs only call the mocked db helpers; the Drizzle client type is
// wider than the mocks need.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment
const db = {} as PlatformDb;

const NOW = new Date("2026-12-15T10:00:00.000Z");

interface StorageDoubles {
  readonly storage: MediaStorage;
  readonly deleteObject: Mock<
    (key: string) => Promise<{ status: "deleted" } | { status: "failed" }>
  >;
}

function makeStorage(configured = true): StorageDoubles {
  const deleteObject: StorageDoubles["deleteObject"] = vi
    .fn<
      (key: string) => Promise<{ status: "deleted" } | { status: "failed" }>
    >()
    .mockResolvedValue({ status: "deleted" });
  const storage: MediaStorage = {
    isConfigured: () => configured,
    createUploadAccess: () => Promise.resolve({ status: "not-configured" }),
    readObject: () => Promise.resolve({ status: "not-configured" }),
    putObject: () => Promise.resolve({ status: "not-configured" }),
    deleteObject,
    createPreviewAccess: () => Promise.resolve({ status: "not-configured" }),
  };
  return { storage, deleteObject };
}

const EXPIRED_ASSET = {
  id: "01950000-0000-7000-8000-000000000101",
  userId: "01950000-0000-7000-8000-000000000001",
};
const SECOND_ASSET = {
  id: "01950000-0000-7000-8000-000000000102",
  userId: "01950000-0000-7000-8000-000000000002",
};

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.cleanupExpiredUnconfirmedMedia.mockResolvedValue([]);
  dbMocks.listMediaAssetStorageKeys.mockResolvedValue(undefined);
  dbMocks.listOwnerMediaStorageKeys.mockResolvedValue([]);
  dbMocks.finalizeOwnedMediaDeletion.mockResolvedValue(true);
  dbMocks.releaseOwnedMediaDeletionClaim.mockResolvedValue(undefined);
});

describe("createMediaCleanup", () => {
  it("deletes upload, original and variant keys then finalizes each expired asset", async () => {
    const { storage, deleteObject } = makeStorage();
    dbMocks.cleanupExpiredUnconfirmedMedia.mockResolvedValue([EXPIRED_ASSET]);
    dbMocks.listMediaAssetStorageKeys.mockResolvedValue({
      uploadKey: "media/owner/asset/upload",
      originalKey: "media/owner/asset/original",
      variantKeys: ["media/owner/asset/w-320.webp"],
    });

    const cleanup = createMediaCleanup(db, storage);
    await expect(cleanup.purgeUnconfirmedMedia(NOW)).resolves.toBe(1);

    expect(dbMocks.cleanupExpiredUnconfirmedMedia).toHaveBeenCalledWith(db, {
      now: NOW,
    });
    expect(dbMocks.listMediaAssetStorageKeys).toHaveBeenCalledWith(db, {
      userId: EXPIRED_ASSET.userId,
      assetId: EXPIRED_ASSET.id,
    });
    expect(deleteObject.mock.calls.map((call) => call[0])).toStrictEqual([
      "media/owner/asset/upload",
      "media/owner/asset/original",
      "media/owner/asset/w-320.webp",
    ]);
    expect(dbMocks.finalizeOwnedMediaDeletion).toHaveBeenCalledWith(db, {
      userId: EXPIRED_ASSET.userId,
      assetId: EXPIRED_ASSET.id,
    });
    expect(dbMocks.releaseOwnedMediaDeletionClaim).not.toHaveBeenCalled();
  });

  it("releases the failed asset's claim, finishes the batch and rethrows the first error", async () => {
    const { storage, deleteObject } = makeStorage();
    dbMocks.cleanupExpiredUnconfirmedMedia.mockResolvedValue([
      EXPIRED_ASSET,
      SECOND_ASSET,
    ]);
    dbMocks.listMediaAssetStorageKeys.mockImplementation(
      (_db: unknown, input: { assetId: string }) =>
        Promise.resolve({
          uploadKey: `media/${input.assetId}/upload`,
          originalKey: null,
          variantKeys: [],
        }),
    );
    deleteObject.mockImplementation((key: string) =>
      key.includes(EXPIRED_ASSET.id)
        ? Promise.resolve({ status: "failed" })
        : Promise.resolve({ status: "deleted" }),
    );

    const cleanup = createMediaCleanup(db, storage);
    await expect(cleanup.purgeUnconfirmedMedia(NOW)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });

    expect(dbMocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
    expect(dbMocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledWith(db, {
      userId: EXPIRED_ASSET.userId,
      assetId: EXPIRED_ASSET.id,
      now: NOW,
    });
    expect(dbMocks.finalizeOwnedMediaDeletion).toHaveBeenCalledTimes(1);
    expect(dbMocks.finalizeOwnedMediaDeletion).toHaveBeenCalledWith(db, {
      userId: SECOND_ASSET.userId,
      assetId: SECOND_ASSET.id,
    });
  });

  it("fails explicitly and releases the claim when storage is unconfigured and keys exist", async () => {
    const { storage, deleteObject } = makeStorage(false);
    dbMocks.cleanupExpiredUnconfirmedMedia.mockResolvedValue([EXPIRED_ASSET]);
    dbMocks.listMediaAssetStorageKeys.mockResolvedValue({
      uploadKey: "media/owner/asset/upload",
      originalKey: null,
      variantKeys: [],
    });

    const cleanup = createMediaCleanup(db, storage);
    await expect(cleanup.purgeUnconfirmedMedia(NOW)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
    expect(deleteObject).not.toHaveBeenCalled();
    expect(dbMocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
    expect(dbMocks.finalizeOwnedMediaDeletion).not.toHaveBeenCalled();
  });

  it("finalizes an expired row with no stored keys without needing storage", async () => {
    dbMocks.cleanupExpiredUnconfirmedMedia.mockResolvedValue([EXPIRED_ASSET]);
    dbMocks.listMediaAssetStorageKeys.mockResolvedValue(undefined);

    const cleanup = createMediaCleanup(db, undefined);
    await expect(cleanup.purgeUnconfirmedMedia(NOW)).resolves.toBe(1);
    expect(dbMocks.finalizeOwnedMediaDeletion).toHaveBeenCalledTimes(1);
  });

  it("purges every stored key owned by a deleted account", async () => {
    const { storage, deleteObject } = makeStorage();
    dbMocks.listOwnerMediaStorageKeys.mockResolvedValue([
      {
        uploadKey: "media/owner/asset-1/upload",
        originalKey: "media/owner/asset-1/original",
        variantKeys: ["media/owner/asset-1/w-320.webp"],
      },
      {
        uploadKey: "media/owner/asset-2/upload",
        originalKey: null,
        variantKeys: [],
      },
    ]);

    const cleanup = createMediaCleanup(db, storage);
    await cleanup.purgeCreatorMedia(EXPIRED_ASSET.userId);

    expect(dbMocks.listOwnerMediaStorageKeys).toHaveBeenCalledWith(
      db,
      EXPIRED_ASSET.userId,
    );
    expect(deleteObject.mock.calls.map((call) => call[0])).toStrictEqual([
      "media/owner/asset-1/upload",
      "media/owner/asset-1/original",
      "media/owner/asset-1/w-320.webp",
      "media/owner/asset-2/upload",
    ]);
  });

  it("refuses account media purge when storage is unconfigured and objects exist", async () => {
    const { storage, deleteObject } = makeStorage(false);
    dbMocks.listOwnerMediaStorageKeys.mockResolvedValue([
      {
        uploadKey: "media/owner/asset-1/upload",
        originalKey: null,
        variantKeys: [],
      },
    ]);

    const cleanup = createMediaCleanup(db, storage);
    await expect(
      cleanup.purgeCreatorMedia(EXPIRED_ASSET.userId),
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
    expect(deleteObject).not.toHaveBeenCalled();
  });
});
