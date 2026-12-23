import type { PlatformDb } from "@saas/db";
import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  findOwnedMediaAsset: vi.fn(),
}));

vi.mock("@saas/db", () => ({
  findOwnedMediaAsset: dbMocks.findOwnedMediaAsset,
}));

import {
  assertPublishMediaReady,
  checkPublishMediaReadiness,
  collectImageAssetIds,
} from "../../src/media/publish";

/**
 * Publish readiness helper behavior (T06.11, D228/D238):
 * - Extracts image asset IDs from flat and nested document blocks.
 * - Returns an empty array for non-objects or documents without image blocks.
 * - Publish readiness requires every referenced asset to be owned and ready;
 *   processing, failed and unowned assets block Publish.
 */

// The readiness seam only calls the mocked owner-scoped reader; the Drizzle
// client type is wider than the test double needs.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment
const db = {} as PlatformDb;

const OWNER_ID = "01950000-0000-7000-8000-000000000001";
const ID_1 = "01950000-0000-7000-8000-000000000101";
const ID_2 = "01950000-0000-7000-8000-000000000102";

describe("collectImageAssetIds", () => {
  it("returns empty for null, primitives or documents without blocks", () => {
    expect(collectImageAssetIds(null)).toStrictEqual([]);
    expect(collectImageAssetIds("text")).toStrictEqual([]);
    expect(collectImageAssetIds({})).toStrictEqual([]);
    expect(collectImageAssetIds({ blocks: [] })).toStrictEqual([]);
  });

  it("collects image assetIds from top-level and nested children/blocks", () => {
    const id1 = "01950000-0000-7000-8000-000000000001";
    const id2 = "01950000-0000-7000-8000-000000000002";
    const id3 = "01950000-0000-7000-8000-000000000003";
    const doc = {
      blocks: [
        { type: "image", data: { assetId: id1 } },
        {
          type: "section",
          children: [
            { type: "link", data: { url: "https://example.com" } },
            { type: "image", data: { assetId: id2 } },
          ],
        },
        {
          type: "grid",
          blocks: [{ type: "image", data: { assetId: id3 } }],
        },
      ],
    };

    expect(collectImageAssetIds(doc)).toStrictEqual([id1, id2, id3]);
  });
});

describe("checkPublishMediaReadiness", () => {
  it("accepts owned ready assets and deduplicates asset IDs", async () => {
    dbMocks.findOwnedMediaAsset.mockImplementation(
      (input: { assetId: string; userId: string }) =>
        Promise.resolve({
          id: input.assetId,
          userId: input.userId,
          status: "ready",
        }),
    );

    const result = await checkPublishMediaReadiness(db, {
      userId: OWNER_ID,
      assetIds: [ID_1, ID_1, ID_2],
    });

    expect(result).toStrictEqual({ ok: true, unreadyAssetIds: [] });
    expect(dbMocks.findOwnedMediaAsset).toHaveBeenCalledTimes(2);
    expect(dbMocks.findOwnedMediaAsset).toHaveBeenCalledWith(db, {
      assetId: ID_1,
      userId: OWNER_ID,
    });
    expect(dbMocks.findOwnedMediaAsset).toHaveBeenCalledWith(db, {
      assetId: ID_2,
      userId: OWNER_ID,
    });
  });

  it("reports processing, failed and unowned assets as unready", async () => {
    dbMocks.findOwnedMediaAsset.mockImplementation(
      (input: { assetId: string }) => {
        if (input.assetId === ID_1) {
          return Promise.resolve({ id: ID_1, status: "processing" });
        }
        return Promise.resolve(undefined);
      },
    );

    const result = await checkPublishMediaReadiness(db, {
      userId: OWNER_ID,
      assetIds: [ID_1, ID_2],
    });

    expect(result).toStrictEqual({
      ok: false,
      unreadyAssetIds: [ID_1, ID_2],
    });
  });

  it("accepts an empty document", async () => {
    dbMocks.findOwnedMediaAsset.mockClear();
    await expect(
      checkPublishMediaReadiness(db, { userId: OWNER_ID, assetIds: [] }),
    ).resolves.toStrictEqual({ ok: true, unreadyAssetIds: [] });
    expect(dbMocks.findOwnedMediaAsset).not.toHaveBeenCalled();
  });
});

describe("assertPublishMediaReady", () => {
  it("resolves when every image is ready", async () => {
    dbMocks.findOwnedMediaAsset.mockResolvedValue({
      id: ID_1,
      status: "ready",
    });
    await expect(
      assertPublishMediaReady(db, { userId: OWNER_ID, assetIds: [ID_1] }),
    ).resolves.toBeUndefined();
  });

  it("throws VALIDATION_FAILED when an image is not ready", async () => {
    dbMocks.findOwnedMediaAsset.mockResolvedValue({
      id: ID_1,
      status: "failed",
    });
    await expect(
      assertPublishMediaReady(db, { userId: OWNER_ID, assetIds: [ID_1] }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
