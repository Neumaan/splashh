/**
 * Real Postgres 18 contract for link-preview image ingestion and response
 * materialization (T07.04): a fetched preview image becomes an owned ready
 * media asset through the T06.11 reserve/confirm pipeline, failures are
 * recorded without leaking objects, and preview access checks ownership and
 * ready status on every response. The storage port is an in-memory double of
 * the sanctioned media port; every row, quota and ownership check runs against
 * Postgres.
 */
import { limits } from "@saas/config/limits";
import {
  findOwnedMediaAsset,
  getOwnedMediaAssetDetail,
  schema,
} from "@saas/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import sharp from "sharp";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import { ingestFetchedImage } from "../../src/media/ingest-fetched";
import { createLinkPreviewService } from "../../src/links/service";
import {
  linkPreviewDestinationDigest,
  type CachedLinkPreviewMetadata,
  type CachedRobotsPermission,
  type LinkPreviewJobDecision,
  type LinkPreviewJobRequest,
  type LinkPreviewStore,
} from "../../src/links/store";
import {
  createMediaStorage,
  type MediaObjectPort,
  type MediaStorage,
} from "../../src/storage/r2-media";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const NOW = new Date("2026-12-22T10:00:00.000Z");
const DESTINATION = "https://example.com/article";

async function insertUser(email: string): Promise<string> {
  const [row] = await db
    .insert(schema.user)
    .values({ email, name: "Asha" })
    .returning({ id: schema.user.id });
  if (row === undefined) {
    throw new Error("Expected inserted user");
  }
  return row.id;
}

interface FakeMediaStore {
  readonly objects: Map<string, { bytes: Uint8Array; contentType: string }>;
  readonly deletedKeys: string[];
  readonly storage: MediaStorage;
  setFailPuts(fail: boolean): void;
}

function createFakeMediaStore(): FakeMediaStore {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const deletedKeys: string[] = [];
  let failPuts = false;
  const port: MediaObjectPort = {
    signPut: ({ key, contentType }) =>
      Promise.resolve(`https://r2.test/put/${key}?type=${contentType}`),
    signGet: ({ key }) => Promise.resolve(`https://r2.test/get/${key}`),
    getBytes: ({ key }) => {
      const entry = objects.get(key);
      return Promise.resolve(
        entry === undefined
          ? { status: "absent" as const }
          : { status: "present" as const, bytes: entry.bytes },
      );
    },
    putBytes: ({ key, bytes, contentType }) => {
      if (failPuts) {
        return Promise.resolve({ status: "failed" as const });
      }
      objects.set(key, { bytes: new Uint8Array(bytes), contentType });
      return Promise.resolve({ status: "stored" as const });
    },
    deleteBytes: ({ key }) => {
      deletedKeys.push(key);
      objects.delete(key);
      return Promise.resolve({ status: "deleted" as const });
    },
  };
  const storage = createMediaStorage({ R2_MEDIA_BUCKET: "test-media" }, port);
  return {
    objects,
    deletedKeys,
    storage,
    setFailPuts: (fail) => {
      failPuts = fail;
    },
  };
}

function memoryStore(
  metadata: Map<string, CachedLinkPreviewMetadata>,
): LinkPreviewStore {
  const robots = new Map<string, CachedRobotsPermission>();
  return {
    getMetadata: (ownerId, digest) =>
      Promise.resolve(metadata.get(`${ownerId}:${digest}`) ?? null),
    setMetadata: (ownerId, digest, value) => {
      metadata.set(`${ownerId}:${digest}`, value);
      return Promise.resolve();
    },
    getRobots: (digest) => Promise.resolve(robots.get(digest) ?? null),
    setRobots: (digest, value) => {
      robots.set(digest, value);
      return Promise.resolve();
    },
    consumeJob: (
      _input: LinkPreviewJobRequest,
    ): Promise<LinkPreviewJobDecision> => Promise.resolve({ allowed: true }),
  };
}

let pngBytes: Uint8Array;

beforeAll(async () => {
  pngBytes = new Uint8Array(
    await sharp({
      create: {
        width: 800,
        height: 400,
        channels: 3,
        background: { r: 20, g: 120, b: 220 },
      },
    })
      .png()
      .toBuffer(),
  );
});

beforeEach(async () => {
  await truncatePublicTables(pool);
});

afterEach(async () => {
  await truncatePublicTables(pool);
});

afterAll(async () => {
  await pool.end();
});

describe("link previews on Postgres 18", () => {
  it("ingests a fetched preview image as an owned ready asset through the media pipeline", async () => {
    const userId = await insertUser("asha@example.com");
    const otherUserId = await insertUser("other@example.com");
    const media = createFakeMediaStore();

    const ingested = await ingestFetchedImage(
      { db, storage: media.storage },
      {
        ownerId: userId,
        bytes: pngBytes,
        filename: "preview.png",
        now: NOW,
      },
    );

    expect(ingested).not.toBeNull();
    if (ingested === null) {
      return;
    }
    const detail = await getOwnedMediaAssetDetail(db, {
      assetId: ingested.assetId,
      userId,
    });
    expect(detail).toBeDefined();
    if (detail === undefined) {
      return;
    }
    expect(detail.asset.status).toBe("ready");
    expect(detail.asset.contentType).toBe("image/png");
    expect(detail.asset.filename).toBe("preview.png");
    expect(detail.asset.width).toBe(800);
    expect(detail.asset.height).toBe(400);
    expect(detail.variants.length).toBeGreaterThan(0);
    for (const variant of detail.variants) {
      const stored = media.objects.get(variant.storageKey);
      expect(stored?.contentType).toBe("image/webp");
      expect(stored?.bytes.byteLength).toBe(variant.byteLength);
    }
    const originalKey = detail.asset.originalKey;
    expect(originalKey).not.toBeNull();
    if (originalKey === null) {
      return;
    }
    expect(media.objects.has(originalKey)).toBe(true);

    // Another owner can neither read the asset nor materialize it in a preview.
    expect(
      await findOwnedMediaAsset(db, {
        assetId: ingested.assetId,
        userId: otherUserId,
      }),
    ).toBeUndefined();
    const metadata = new Map<string, CachedLinkPreviewMetadata>();
    const digest = linkPreviewDestinationDigest(new URL(DESTINATION));
    metadata.set(`${userId}:${digest}`, {
      title: "Example article",
      imageAssetId: ingested.assetId,
    });
    metadata.set(`${otherUserId}:${digest}`, {
      title: "Other suggestion",
      imageAssetId: ingested.assetId,
    });
    const service = createLinkPreviewService({
      store: memoryStore(metadata),
      db,
      storage: media.storage,
      nowMs: () => NOW.getTime(),
    });
    const previewReady = await service.preview({
      ownerId: userId,
      url: DESTINATION,
      mode: "automatic",
    });
    expect(previewReady).toMatchObject({
      url: DESTINATION,
      status: "ready",
      title: "Example article",
      image: {
        assetId: ingested.assetId,
      },
    });
    expect(previewReady.image?.url).toContain("https://r2.test/get/");

    const otherPreview = await service.preview({
      ownerId: otherUserId,
      url: DESTINATION,
      mode: "automatic",
    });
    expect(otherPreview).toMatchObject({
      status: "ready",
      title: "Other suggestion",
      image: null,
    });
  });

  it("fails and cleans up when storage rejects every preview image write", async () => {
    const userId = await insertUser("asha@example.com");
    const media = createFakeMediaStore();
    media.setFailPuts(true);

    const ingested = await ingestFetchedImage(
      { db, storage: media.storage },
      {
        ownerId: userId,
        bytes: pngBytes,
        filename: "preview.png",
        now: NOW,
      },
    );

    expect(ingested).toBeNull();
    const rows = await db
      .select({ status: schema.mediaAssets.status })
      .from(schema.mediaAssets)
      .where(eq(schema.mediaAssets.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("failed");
    expect(media.objects.size).toBe(0);
  });

  it("bounds preview image reservation by the owner's storage quota", async () => {
    const userId = await insertUser("asha@example.com");
    const media = createFakeMediaStore();
    const mib = limits.budgets.kibBytes * limits.budgets.kibBytes;
    const existingBytes =
      limits.media.storageBudgetMib * mib -
      Math.max(1, pngBytes.byteLength - 1);
    await db.insert(schema.mediaAssets).values({
      id: "01960000-0000-7000-8000-000000000001",
      userId,
      filename: "Almost full.png",
      kind: "image",
      status: "ready",
      contentType: "image/png",
      byteLength: existingBytes,
      width: 10,
      height: 10,
      suggestedAlt: "Almost full",
      uploadKey: `media/${userId}/01960000-0000-7000-8000-000000000001/upload`,
      originalKey: `media/${userId}/01960000-0000-7000-8000-000000000001/original`,
      confirmedAt: NOW,
      readyAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const ingested = await ingestFetchedImage(
      { db, storage: media.storage },
      {
        ownerId: userId,
        bytes: pngBytes,
        filename: "preview.png",
        now: NOW,
      },
    );

    expect(ingested).toBeNull();
    expect(media.objects.size).toBe(0);
  });
});
