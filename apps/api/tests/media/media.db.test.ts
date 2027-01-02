/**
 * Real Postgres 18 + Fastify + Clerk contract for image media (T06.11,
 * D228, D234, D238-D240): reservation quota/ceiling before upload access,
 * exact-object confirmation and WebP variants, deletion-claim races with
 * holds, attachments and confirmation, owner isolation, library search/filter
 * and 24-item pages, explicit replacement + live promotion, page-hold release,
 * cache purge evidence and 24h unconfirmed cleanup.
 *
 * Storage ports are injected in-memory doubles (the sanctioned port-double
 * pattern); every row, lock and race runs against the real database.
 */
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  acquireOwnedMediaHold,
  claimOwnedMediaDeletion,
  cleanupExpiredUnconfirmedMedia,
  confirmOwnedMediaAsset,
  finalizeOwnedMediaDeletion,
  findLiveMediaAsset,
  hasLiveMediaReference,
  listMediaAssetStorageKeys,
  listOwnerMediaStorageKeys,
  promotePageMediaPlacements,
  schema,
  upsertDraftMediaPlacement,
} from "@saas/db";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { testPool, truncatePublicTables } from "../../../../tests/setup/db-url";
import { createTestClerkAuth, seedClerkUserCookie } from "../clerk-test-auth";
import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import type { R2ConditionalPort } from "../../src/storage/r2-client";
import {
  draftKey,
  createDraftBackupStorage,
} from "../../src/storage/r2-drafts";
import {
  createMediaStorage,
  type MediaObjectPort,
  type MediaStorage,
} from "../../src/storage/r2-media";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });
const APP_ORIGIN = site.urls.app;
const BASE_MS = new Date("2026-12-14T10:00:00.000Z").getTime();
const FIXED_NOW = new Date(BASE_MS);
const MIB = limits.budgets.kibBytes * limits.budgets.kibBytes;
const IMAGE_CAP = limits.uploads.imagesMib * MIB;
const BUDGET = limits.media.storageBudgetMib * MIB;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function testUuid(n: number): string {
  return `01960000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;
}

function rpcJson(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function rpcData(body: Record<string, unknown>): Record<string, unknown> {
  return rpcJson(body);
}

function assetIdsOf(body: Record<string, unknown>): readonly unknown[] {
  const assets = rpcData(body)["assets"];
  if (!Array.isArray(assets)) {
    throw new Error("expected a media list to return assets");
  }
  return assets.map((asset) =>
    typeof asset === "object" && asset !== null ? asset["id"] : undefined,
  );
}

function rpcErrorCode(body: Record<string, unknown>): unknown {
  const data = rpcJson(body)["data"];
  if (!isRecord(data) || !("error" in data)) {
    return undefined;
  }
  const error = data["error"];
  return isRecord(error) ? error["code"] : undefined;
}

interface FakeMediaStore {
  readonly objects: Map<string, { bytes: Uint8Array; contentType: string }>;
  readonly previewKeys: string[];
  readonly storage: MediaStorage;
}

function createFakeMediaStore(): FakeMediaStore {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const previewKeys: string[] = [];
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
      objects.set(key, { bytes: new Uint8Array(bytes), contentType });
      return Promise.resolve({ status: "stored" as const });
    },
    deleteBytes: ({ key }) => {
      objects.delete(key);
      return Promise.resolve({ status: "deleted" as const });
    },
  };
  const base = createMediaStorage({ R2_MEDIA_BUCKET: "test-media" }, port);
  const storage: MediaStorage = {
    ...base,
    createPreviewAccess: (input) => {
      previewKeys.push(input.key);
      return base.createPreviewAccess(input);
    },
  };
  return { objects, previewKeys, storage };
}

function createFakeDraftPort(): {
  readonly entries: Map<string, { bytes: Uint8Array; etag: string }>;
  readonly port: R2ConditionalPort;
} {
  const entries = new Map<string, { bytes: Uint8Array; etag: string }>();
  let sequence = 0;
  return {
    entries,
    port: {
      putObjectConditional: (input) => {
        const current = entries.get(input.key);
        if (input.ifNoneMatch === "*" && current !== undefined) {
          return Promise.resolve({ status: "precondition-failed" as const });
        }
        if (
          input.ifMatch !== undefined &&
          (current === undefined || current.etag !== input.ifMatch)
        ) {
          return Promise.resolve({ status: "precondition-failed" as const });
        }
        sequence += 1;
        const etag = `"etag-${String(sequence)}"`;
        entries.set(input.key, {
          bytes: new Uint8Array(input.body),
          etag,
        });
        return Promise.resolve({ status: "written" as const, etag });
      },
      getObjectConditional: (input) => {
        const current = entries.get(input.key);
        return Promise.resolve(
          current === undefined
            ? { status: "absent" as const }
            : {
                status: "present" as const,
                bytes: current.bytes,
                etag: current.etag,
              },
        );
      },
      deleteObject: (input) => {
        entries.delete(input.key);
        return Promise.resolve({ status: "deleted" as const });
      },
    },
  };
}

function buildAnalyticsDouble() {
  return {
    trackAccountCreated: vi.fn(),
    trackOnboardingStepCompleted: vi.fn(),
    trackPageCreated: vi.fn(),
    trackPageDuplicated: vi.fn(),
    trackPageRenamed: vi.fn(),
    trackPageDeleted: vi.fn(),
    trackPageDraftSaved: vi.fn(),
    trackPagePublished: vi.fn(),
    trackAssetUploaded: vi.fn(),
    trackAssetDeleted: vi.fn(),
    trackLinkSafetyBlocked: vi.fn(),
    shutdown: vi.fn().mockResolvedValue(undefined),
  };
}

interface AppDoubles {
  readonly app: ReturnType<typeof buildApp>;
  readonly analytics: ReturnType<typeof buildAnalyticsDouble>;
  readonly purgeSlug: ReturnType<typeof vi.fn>;
  readonly purgeMediaAssets: ReturnType<typeof vi.fn>;
}

function buildMediaApp(
  media: FakeMediaStore,
  draftPort?: ReturnType<typeof createFakeDraftPort>,
): AppDoubles {
  const analytics = buildAnalyticsDouble();
  const purgeSlug = vi.fn(
    (_slug: string): Promise<{ readonly status: "sent" }> =>
      Promise.resolve({ status: "sent" }),
  );
  const purgeMediaAssets = vi.fn(
    (
      _assetIds: readonly string[],
      _slugs: readonly string[],
    ): Promise<{ readonly status: "sent" }> =>
      Promise.resolve({ status: "sent" }),
  );
  const draftStorage =
    draftPort === undefined
      ? undefined
      : createDraftBackupStorage(
          { R2_DRAFTS_BUCKET: "test-drafts" },
          draftPort.port,
        );
  const app = buildApp({
    db: { ping: () => pool.query("select 1").then(() => undefined) },
    redis: { ping: () => Promise.resolve("PONG") },
    clock: { uptimeSeconds: () => 1, nowMs: () => BASE_MS },
    logger: loggerOptions("silent"),
    version: "1.0.0",
    commit: "abc1234",
    corsDevOrigins: [],
    production: false,
    dbClient: db,
    auth: createTestClerkAuth(() => BASE_MS),
    authEnv: {},
    analytics,
    cachePurger: { purgeSlug, purgeMediaAssets },
    draftBackupStorage: draftStorage,
    mediaStorage: media.storage,
  });
  return {
    app,
    analytics,
    purgeSlug,
    purgeMediaAssets,
  };
}

async function signUpAndCookie(
  _app: ReturnType<typeof buildApp>,
  email: string,
): Promise<string> {
  return seedClerkUserCookie(db, {
    email,
    now: new Date(BASE_MS),
  });
}

async function userIdByEmail(email: string): Promise<string> {
  const [row] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email.toLowerCase()))
    .limit(1);
  if (row === undefined) {
    throw new Error(`expected a signed-up user for ${email}`);
  }
  return row.id;
}

async function callRpc(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  path: string,
  json: unknown,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc/${path}`,
    headers: {
      origin: APP_ORIGIN,
      cookie,
      "content-type": "application/json",
    },
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

async function callMedia(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  path: string,
  json: unknown,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  return callRpc(app, cookie, `media/${path}`, json);
}

let pngBytes: Uint8Array;
let jpegBytes: Uint8Array;

async function uploadReadyAsset(
  doubles: AppDoubles,
  media: FakeMediaStore,
  cookie: string,
  options: {
    readonly filename?: string;
    readonly kind?: "image" | "avatar";
    readonly bytes?: Uint8Array;
    readonly contentType?: string;
  } = {},
): Promise<Record<string, unknown>> {
  const bytes = options.bytes ?? pngBytes;
  const contentType = options.contentType ?? "image/png";
  const payload: Record<string, unknown> = {
    filename: options.filename ?? "Cover Image.png",
    contentType,
    byteLength: bytes.byteLength,
  };
  if (options.kind !== undefined) {
    payload["kind"] = options.kind;
  }
  const init = await callMedia(doubles.app, cookie, "initUpload", payload);
  expect(init.statusCode).toBe(200);
  const initData = rpcData(init.body);
  const assetId = initData["assetId"];
  const uploadKey = initData["uploadKey"];
  if (typeof assetId !== "string" || typeof uploadKey !== "string") {
    throw new Error("expected initUpload to return assetId and uploadKey");
  }
  media.objects.set(uploadKey, { bytes, contentType });
  const confirm = await callMedia(doubles.app, cookie, "confirmUpload", {
    assetId,
  });
  expect(confirm.statusCode).toBe(200);
  return rpcData(confirm.body);
}

function assetRecord(
  userId: string,
  id: string,
  input: {
    readonly filename: string;
    readonly byteLength?: number;
    readonly kind?: "image" | "avatar";
    readonly createdAt?: Date;
  },
) {
  const createdAt = input.createdAt ?? FIXED_NOW;
  return {
    id,
    userId,
    filename: input.filename,
    kind: input.kind ?? "image",
    status: "ready" as const,
    contentType: "image/png",
    byteLength: input.byteLength ?? 100,
    width: 10,
    height: 10,
    suggestedAlt: input.filename,
    uploadKey: `media/${userId}/${id}/upload`,
    originalKey: `media/${userId}/${id}/original`,
    confirmedAt: createdAt,
    readyAt: createdAt,
    createdAt,
    updatedAt: createdAt,
  };
}

async function createPage(
  app: ReturnType<typeof buildApp>,
  cookie: string,
  slug: string,
): Promise<string> {
  const created = await callRpc(app, cookie, "pages/create", {
    title: `Page ${slug}`,
    slug,
  });
  expect(created.statusCode).toBe(200);
  const id = rpcData(created.body)["id"];
  if (typeof id !== "string") {
    throw new Error("expected pages/create to return an id");
  }
  return id;
}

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
  jpegBytes = new Uint8Array(
    await sharp({
      create: {
        width: 800,
        height: 400,
        channels: 3,
        background: { r: 120, g: 20, b: 220 },
      },
    })
      .jpeg()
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

describe("image media on Postgres 18", () => {
  it("reserves bytes before upload access and serializes concurrent quota reservations", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");

    // Seed 495 MiB of retained originals so only one 5 MiB upload fits.
    const rows = Array.from({ length: 99 }, (_, index) =>
      assetRecord(userId, testUuid(index + 1), {
        filename: `Seeded ${String(index)}.png`,
        byteLength: IMAGE_CAP,
      }),
    );
    await db.insert(schema.mediaAssets).values(rows);

    const results = await Promise.all([
      callMedia(doubles.app, cookie, "initUpload", {
        filename: "First.png",
        contentType: "image/png",
        byteLength: IMAGE_CAP,
      }),
      callMedia(doubles.app, cookie, "initUpload", {
        filename: "Second.png",
        contentType: "image/png",
        byteLength: IMAGE_CAP,
      }),
    ]);
    const statuses = results
      .map((result) => result.statusCode)
      .toSorted((left, right) => left - right);
    expect(statuses).toStrictEqual([200, 409]);
    const rejected = results.find((result) => result.statusCode === 409);
    expect(rpcErrorCode(rejected?.body ?? {})).toBe("QUOTA_EXCEEDED");

    const list = await callMedia(doubles.app, cookie, "list", {});
    expect(list.statusCode).toBe(200);
    expect(rpcData(list.body)["usage"]).toMatchObject({
      usedBytes: BUDGET,
      budgetBytes: BUDGET,
      assetCount: 100,
      assetCeiling: limits.media.assetCeiling,
    });
    // One reservation accepted, one rejected before any row was created.
    expect(media.objects.size).toBe(0);
  });

  it("enforces the asset ceiling before issuing upload access", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "ceiling@example.com");
    const userId = await userIdByEmail("ceiling@example.com");
    const rows = Array.from({ length: limits.media.assetCeiling }, (_, index) =>
      assetRecord(userId, testUuid(index + 1), {
        filename: `Ceiling ${String(index)}.png`,
        byteLength: 1,
      }),
    );
    await db.insert(schema.mediaAssets).values(rows);

    const init = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Over.png",
      contentType: "image/png",
      byteLength: 1,
    });
    expect(init.statusCode).toBe(409);
    expect(rpcErrorCode(init.body)).toBe("QUOTA_EXCEEDED");
    expect(media.objects.size).toBe(0);
  });

  it("verifies exact uploaded object identity, stores variants and stays idempotent on retry", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "confirm@example.com");
    const userId = await userIdByEmail("confirm@example.com");

    const confirmed = await uploadReadyAsset(doubles, media, cookie);
    expect(confirmed).toMatchObject({
      filename: "Cover Image.png",
      kind: "image",
      status: "ready",
      contentType: "image/png",
      byteLength: pngBytes.byteLength,
      width: 800,
      height: 400,
      usage: { draftCount: 0, liveCount: 0, holdCount: 0 },
    });
    expect(typeof confirmed["id"]).toBe("string");
    expect(String(confirmed["suggestedAlt"]).length).toBeGreaterThan(0);
    const assetId = String(confirmed["id"]);
    expect(doubles.analytics.trackAssetUploaded).toHaveBeenCalledTimes(1);
    expect(doubles.analytics.trackAssetUploaded).toHaveBeenCalledWith(
      userId,
      assetId,
      "image",
    );

    const detail = await callMedia(doubles.app, cookie, "get", { assetId });
    expect(detail.statusCode).toBe(200);
    const detailData = rpcData(detail.body);
    const variants = detailData["variants"];
    if (!Array.isArray(variants)) {
      throw new Error("expected variants array");
    }
    const variantWidths: number[] = [];
    for (const variant of variants) {
      if (isRecord(variant) && typeof variant["width"] === "number") {
        variantWidths.push(variant["width"]);
        expect(variant["format"]).toBe("webp");
        expect(variant["height"]).toBe(variant["width"] / 2);
      }
    }
    expect(variantWidths).toStrictEqual([96, 192, 320, 384, 640]);

    const originalKey = `media/${userId}/${assetId}/original`;
    const uploadKey = `media/${userId}/${assetId}/upload`;
    expect(media.objects.has(originalKey)).toBe(true);
    expect(media.objects.has(uploadKey)).toBe(false);
    expect(media.objects.has(`media/${userId}/${assetId}/w-640.webp`)).toBe(
      true,
    );
    expect(media.objects.get(originalKey)?.contentType).toBe("image/png");

    const usage = detailData["usage"];
    expect(isRecord(usage)).toBe(true);
    let variantBytes = 0;
    for (const variant of variants) {
      if (isRecord(variant) && typeof variant["byteLength"] === "number") {
        variantBytes += variant["byteLength"];
      }
    }
    const listed = await callMedia(doubles.app, cookie, "list", {});
    expect(rpcData(listed.body)["usage"]).toMatchObject({
      usedBytes: pngBytes.byteLength + variantBytes,
      assetCount: 1,
    });

    const retry = await callMedia(doubles.app, cookie, "confirmUpload", {
      assetId,
    });
    expect(retry.statusCode).toBe(200);
    expect(rpcData(retry.body)).toMatchObject({
      id: assetId,
      status: "ready",
    });
    expect(doubles.analytics.trackAssetUploaded).toHaveBeenCalledTimes(1);

    const preview = await callMedia(doubles.app, cookie, "previewAccess", {
      assetId,
    });
    expect(preview.statusCode).toBe(200);
    expect(media.previewKeys).toStrictEqual([
      `media/${userId}/${assetId}/w-640.webp`,
    ]);
    expect(media.previewKeys[0]).not.toBe(originalKey);

    const avatar = await uploadReadyAsset(doubles, media, cookie, {
      filename: "Avatar.png",
      kind: "avatar",
    });
    expect(avatar).toMatchObject({ kind: "avatar", width: 800, height: 400 });
  });

  it("rejects size/content mismatches, malformed and animated uploads, and cleans their staged objects", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "reject@example.com");

    const init = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Short.png",
      contentType: "image/png",
      byteLength: pngBytes.byteLength,
    });
    const shortId = String(rpcData(init.body)["assetId"]);
    const shortKey = String(rpcData(init.body)["uploadKey"]);
    media.objects.set(shortKey, {
      bytes: pngBytes.slice(0, 100),
      contentType: "image/png",
    });
    const mismatch = await callMedia(doubles.app, cookie, "confirmUpload", {
      assetId: shortId,
    });
    expect(mismatch.statusCode).toBe(400);
    expect(rpcErrorCode(mismatch.body)).toBe("VALIDATION_FAILED");

    const failedDetail = await callMedia(doubles.app, cookie, "get", {
      assetId: shortId,
    });
    expect(rpcData(failedDetail.body)).toMatchObject({
      status: "failed",
      failureReason: "VALIDATION_FAILED",
    });

    const gifBytes = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00,
      0x00, 0x3b,
    ]);
    const gifInit = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Animated.gif.png",
      contentType: "image/png",
      byteLength: gifBytes.byteLength,
    });
    const gifId = String(rpcData(gifInit.body)["assetId"]);
    const gifKey = String(rpcData(gifInit.body)["uploadKey"]);
    media.objects.set(gifKey, { bytes: gifBytes, contentType: "image/png" });
    const gifConfirm = await callMedia(doubles.app, cookie, "confirmUpload", {
      assetId: gifId,
    });
    expect(gifConfirm.statusCode).toBe(415);
    expect(rpcErrorCode(gifConfirm.body)).toBe("UNSUPPORTED_MEDIA_TYPE");

    const jpegInit = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Mislabelled.png",
      contentType: "image/png",
      byteLength: jpegBytes.byteLength,
    });
    const jpegId = String(rpcData(jpegInit.body)["assetId"]);
    const jpegKey = String(rpcData(jpegInit.body)["uploadKey"]);
    media.objects.set(jpegKey, {
      bytes: jpegBytes,
      contentType: "image/png",
    });
    const jpegConfirm = await callMedia(doubles.app, cookie, "confirmUpload", {
      assetId: jpegId,
    });
    expect(jpegConfirm.statusCode).toBe(415);
    expect(rpcErrorCode(jpegConfirm.body)).toBe("UNSUPPORTED_MEDIA_TYPE");

    // Failed assets retain no original/variant objects; deleting removes the
    // staged upload object and the row.
    expect([...media.objects.keys()].some((key) => key.includes(shortId))).toBe(
      true,
    );
    expect(
      [...media.objects.keys()].some((key) => key.includes("/original")),
    ).toBe(false);
    const deleted = await callMedia(doubles.app, cookie, "delete", {
      assetId: gifId,
    });
    expect(deleted.statusCode).toBe(200);
    expect(media.objects.has(gifKey)).toBe(false);
    expect(doubles.analytics.trackAssetDeleted).toHaveBeenCalledWith(
      await userIdByEmail("reject@example.com"),
      gifId,
    );

    const oversized = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Avatar.png",
      kind: "avatar",
      contentType: "image/png",
      byteLength: limits.uploads.avatarsMib * MIB + 1,
    });
    expect(oversized.statusCode).toBe(413);
    expect(rpcErrorCode(oversized.body)).toBe("PAYLOAD_TOO_LARGE");
  });

  it("serializes deletion claims with holds, attachments and concurrent confirmation", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "races@example.com");
    const userId = await userIdByEmail("races@example.com");

    const heldAsset = await uploadReadyAsset(doubles, media, cookie);
    const heldAssetId = String(heldAsset["id"]);
    const heldKeys = [...media.objects.keys()].filter((key) =>
      key.includes(heldAssetId),
    );
    expect(heldKeys.length).toBeGreaterThan(0);

    const holdPageId = await createPage(doubles.app, cookie, "hold-page");
    const acquired = await callMedia(doubles.app, cookie, "holds/acquire", {
      assetId: heldAssetId,
      scopeKind: "working_copy",
      scopeId: "local-tab-1",
      pageId: holdPageId,
    });
    expect(acquired.statusCode).toBe(200);
    const holdId = String(rpcData(acquired.body)["id"]);
    const [storedHold] = await db
      .select()
      .from(schema.mediaHolds)
      .where(eq(schema.mediaHolds.id, holdId));
    expect(storedHold?.pageId).toBe(holdPageId);

    const unknownPage = await callMedia(doubles.app, cookie, "holds/acquire", {
      assetId: heldAssetId,
      scopeKind: "working_copy",
      scopeId: "local-tab-2",
      pageId: testUuid(999_999),
    });
    expect(unknownPage.statusCode).toBe(404);
    expect(rpcErrorCode(unknownPage.body)).toBe("NOT_FOUND");

    const blockedByHold = await callMedia(doubles.app, cookie, "delete", {
      assetId: heldAssetId,
    });
    expect(blockedByHold.statusCode).toBe(409);
    expect(rpcErrorCode(blockedByHold.body)).toBe("CONFLICT");

    const heldFilename = String(heldAsset["filename"]);
    const wrongConfirm = await callMedia(doubles.app, cookie, "holds/release", {
      holdId,
      mode: "discarded",
      confirmFilename: "wrong.png",
    });
    expect(wrongConfirm.statusCode).toBe(400);
    expect(rpcErrorCode(wrongConfirm.body)).toBe("VALIDATION_FAILED");
    const stillHeld = await callMedia(doubles.app, cookie, "delete", {
      assetId: heldAssetId,
    });
    expect(stillHeld.statusCode).toBe(409);

    const released = await callMedia(doubles.app, cookie, "holds/release", {
      holdId,
      mode: "discarded",
      confirmFilename: heldFilename,
    });
    expect(released.statusCode).toBe(200);
    expect(rpcData(released.body)).toStrictEqual({ released: true });

    const deleted = await callMedia(doubles.app, cookie, "delete", {
      assetId: heldAssetId,
    });
    expect(deleted.statusCode).toBe(200);
    expect(rpcData(deleted.body)).toStrictEqual({ deleted: true });
    expect(media.objects.has(heldKeys[0] ?? "")).toBe(false);
    for (const key of heldKeys) {
      expect(media.objects.has(key)).toBe(false);
    }
    expect(doubles.analytics.trackAssetDeleted).toHaveBeenCalledTimes(1);

    const missing = await callMedia(doubles.app, cookie, "get", {
      assetId: heldAssetId,
    });
    expect(missing.statusCode).toBe(404);

    // Confirmation racing a deletion claim: either confirm commits and the
    // claim follows, or the claim wins and confirm cannot insert variants.
    for (let index = 0; index < 3; index += 1) {
      const reserved = await callMedia(doubles.app, cookie, "initUpload", {
        filename: `Race ${String(index)}.png`,
        contentType: "image/png",
        byteLength: pngBytes.byteLength,
      });
      const reservedId = String(rpcData(reserved.body)["assetId"]);
      expect(reserved.statusCode).toBe(200);
      const [confirmOutcome, claimOutcome] = await Promise.all([
        confirmOwnedMediaAsset(db, {
          assetId: reservedId,
          userId,
          contentType: "image/png",
          byteLength: pngBytes.byteLength,
          width: 800,
          height: 400,
          suggestedAlt: "race",
          originalKey: `media/${userId}/${reservedId}/original`,
          variants: [
            {
              width: 320,
              height: 160,
              byteLength: 50,
              format: "webp",
              storageKey: `media/${userId}/${reservedId}/w-320.webp`,
            },
          ],
          now: FIXED_NOW,
        }),
        claimOwnedMediaDeletion(db, {
          assetId: reservedId,
          userId,
          now: FIXED_NOW,
        }),
      ]);
      expect(claimOutcome.ok).toBe(true);
      const [row] = await db
        .select()
        .from(schema.mediaAssets)
        .where(eq(schema.mediaAssets.id, reservedId));
      const variants = await db
        .select()
        .from(schema.mediaAssetVariants)
        .where(eq(schema.mediaAssetVariants.assetId, reservedId));
      if (confirmOutcome.ok) {
        expect(row?.status).toBe("ready");
        expect(variants).toHaveLength(1);
      } else {
        expect(confirmOutcome.reason).toBe("not_processing");
        expect(row?.status).toBe("processing");
        expect(variants).toHaveLength(0);
      }
      await finalizeOwnedMediaDeletion(db, {
        userId,
        assetId: reservedId,
      });
    }

    // Hold acquisition racing a deletion claim: exactly one wins.
    for (let index = 0; index < 3; index += 1) {
      const assetId = testUuid(3000 + index);
      await db.insert(schema.mediaAssets).values(
        assetRecord(userId, assetId, {
          filename: `Hold race ${String(index)}.png`,
        }),
      );
      const [holdOutcome, claimOutcome] = await Promise.all([
        acquireOwnedMediaHold(db, {
          assetId,
          userId,
          scopeKind: "working_copy",
          scopeId: `tab-${String(index)}`,
          now: FIXED_NOW,
        }),
        claimOwnedMediaDeletion(db, { assetId, userId, now: FIXED_NOW }),
      ]);
      if (claimOutcome.ok) {
        expect(holdOutcome).toStrictEqual({
          ok: false,
          reason: "deletion_claimed",
        });
        expect(await hasActiveHold(userId, assetId)).toBe(false);
      } else {
        expect(claimOutcome.reason).toBe("held");
        expect(holdOutcome.ok).toBe(true);
        expect(await hasActiveHold(userId, assetId)).toBe(true);
      }
    }

    // Attachment can never succeed after a deletion claim; a ready asset with
    // a draft placement is referenced and blocks deletion.
    const pageId = await createPage(doubles.app, cookie, "races-page");
    const attachAsset = await uploadReadyAsset(doubles, media, cookie);
    const attachId = String(attachAsset["id"]);
    const blockId = testUuid(4000);
    const claimed = await claimOwnedMediaDeletion(db, {
      assetId: attachId,
      userId,
      now: FIXED_NOW,
    });
    expect(claimed.ok).toBe(true);
    const blockedAttach = await upsertDraftMediaPlacement(db, {
      assetId: attachId,
      userId,
      pageId,
      blockId,
      now: FIXED_NOW,
    });
    expect(blockedAttach).toStrictEqual({
      ok: false,
      reason: "deletion_claimed",
    });
    await finalizeOwnedMediaDeletion(db, { userId, assetId: attachId });

    const referencedAsset = await uploadReadyAsset(doubles, media, cookie);
    const referencedId = String(referencedAsset["id"]);
    const attached = await upsertDraftMediaPlacement(db, {
      assetId: referencedId,
      userId,
      pageId,
      blockId,
      now: FIXED_NOW,
    });
    expect(attached).toStrictEqual({ ok: true });
    const blockedByReference = await callMedia(doubles.app, cookie, "delete", {
      assetId: referencedId,
    });
    expect(blockedByReference.statusCode).toBe(409);
    expect(rpcErrorCode(blockedByReference.body)).toBe("CONFLICT");
  });

  it("isolates owners across list, preview, deletion and replacement", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const ashaCookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const benCookie = await signUpAndCookie(doubles.app, "ben@example.com");
    const ashaId = await userIdByEmail("asha@example.com");
    const benId = await userIdByEmail("ben@example.com");

    const ashaAsset = await uploadReadyAsset(doubles, media, ashaCookie, {
      filename: "Asha secret.png",
    });
    const ashaAssetId = String(ashaAsset["id"]);
    const benPageId = await createPage(doubles.app, benCookie, "ben-page");

    const benList = await callMedia(doubles.app, benCookie, "list", {});
    expect(rpcData(benList.body)).toMatchObject({
      assets: [],
      usage: { usedBytes: 0, assetCount: 0 },
    });

    for (const [path, payload] of [
      ["get", { assetId: ashaAssetId }],
      ["previewAccess", { assetId: ashaAssetId }],
      ["delete", { assetId: ashaAssetId }],
      [
        "holds/acquire",
        {
          assetId: ashaAssetId,
          scopeKind: "working_copy",
          scopeId: "ben-tab",
          pageId: benPageId,
        },
      ],
    ] as const) {
      const response = await callMedia(doubles.app, benCookie, path, payload);
      expect(response.statusCode).toBe(404);
    }

    const benAsset = await uploadReadyAsset(doubles, media, benCookie, {
      filename: "Ben image.png",
    });
    const benAssetId = String(benAsset["id"]);
    expect(benAsset["id"]).not.toBe(ashaAssetId);
    const crossReplace = await callMedia(
      doubles.app,
      benCookie,
      "replacePlacements",
      {
        fromAssetId: ashaAssetId,
        toAssetId: benAssetId,
        placements: [{ pageId: benPageId, blockId: testUuid(5001) }],
      },
    );
    expect(crossReplace.statusCode).toBe(404);

    const attachCrossOwner = await upsertDraftMediaPlacement(db, {
      assetId: ashaAssetId,
      userId: benId,
      pageId: benPageId,
      blockId: testUuid(5002),
      now: FIXED_NOW,
    });
    expect(attachCrossOwner).toStrictEqual({
      ok: false,
      reason: "not_found",
    });

    const ashaList = await callMedia(doubles.app, ashaCookie, "list", {});
    expect(rpcData(ashaList.body)["assets"]).toHaveLength(1);
    expect(rpcData(ashaList.body)["assets"]).toEqual([
      expect.objectContaining({ id: ashaAssetId }),
    ]);
    const ashaPreview = await callMedia(
      doubles.app,
      ashaCookie,
      "previewAccess",
      { assetId: ashaAssetId },
    );
    expect(ashaPreview.statusCode).toBe(200);
    expect(media.previewKeys).toHaveLength(1);
    expect(media.previewKeys[0]).toContain(ashaAssetId);
    expect(media.previewKeys[0]).not.toContain(benAssetId);
    const [benAssetRow] = await db
      .select({ userId: schema.mediaAssets.userId })
      .from(schema.mediaAssets)
      .where(eq(schema.mediaAssets.id, benAssetId));
    expect(benAssetRow?.userId).toBe(benId);
    expect(ashaId).not.toBe(benId);
  });

  it("lists library batches of 24 with owner filename search, filters and usage totals", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "library@example.com");
    const userId = await userIdByEmail("library@example.com");
    const otherCookie = await signUpAndCookie(
      doubles.app,
      "other-library@example.com",
    );
    const otherId = await userIdByEmail("other-library@example.com");

    const rows = [
      assetRecord(userId, testUuid(1), {
        filename: "100%_cover.png",
        byteLength: 11,
        createdAt: new Date(BASE_MS - 100_000),
      }),
    ];
    for (let index = 1; index <= 25; index += 1) {
      rows.push(
        assetRecord(userId, testUuid(index + 1), {
          filename: `Photo-${String(index).padStart(2, "0")}.png`,
          kind: index % 2 === 0 ? "avatar" : "image",
          byteLength: 100 + index,
          createdAt: new Date(BASE_MS + index * 1000),
        }),
      );
    }
    rows.push(
      assetRecord(otherId, testUuid(900), {
        filename: "Asha library leak.png",
        createdAt: new Date(BASE_MS + 50_000),
      }),
    );
    await db.insert(schema.mediaAssets).values(rows);
    await db.insert(schema.mediaAssetVariants).values({
      assetId: testUuid(2),
      userId,
      width: 320,
      height: 160,
      byteLength: 77,
      format: "webp",
      storageKey: `media/${userId}/${testUuid(2)}/w-320.webp`,
      createdAt: FIXED_NOW,
    });

    const pageId = await createPage(doubles.app, cookie, "library-page");
    // Photo-25 is placed, Photo-24 is held; a released hold on Photo-23 does
    // not count as active use.
    const placed = await upsertDraftMediaPlacement(db, {
      assetId: testUuid(26),
      userId,
      pageId,
      blockId: testUuid(6001),
      now: FIXED_NOW,
    });
    expect(placed).toStrictEqual({ ok: true });
    await db.insert(schema.mediaHolds).values([
      {
        userId,
        assetId: testUuid(25),
        scopeKind: "working_copy",
        scopeId: "tab-hold",
        acquiredAt: FIXED_NOW,
      },
      {
        userId,
        assetId: testUuid(24),
        scopeKind: "working_copy",
        scopeId: "tab-released",
        acquiredAt: FIXED_NOW,
        releasedAt: FIXED_NOW,
        releaseMode: "reconciled",
      },
    ]);

    const first = await callMedia(doubles.app, cookie, "list", {});
    expect(first.statusCode).toBe(200);
    const firstData = rpcData(first.body);
    const firstAssets = firstData["assets"];
    if (!Array.isArray(firstAssets)) {
      throw new Error("expected assets array");
    }
    expect(firstAssets).toHaveLength(24);
    expect(typeof firstData["nextCursor"]).toBe("string");
    expect(firstAssets[0]).toMatchObject({
      id: testUuid(26),
      filename: "Photo-25.png",
      usage: { draftCount: 1, liveCount: 0, holdCount: 0 },
    });
    let expectedUsedBytes = 0;
    for (const row of rows) {
      if (row.userId === userId) {
        expectedUsedBytes += row.byteLength;
      }
    }
    expectedUsedBytes += 77;
    expect(firstData["usage"]).toMatchObject({
      usedBytes: expectedUsedBytes,
      budgetBytes: BUDGET,
      assetCount: 26,
      assetCeiling: limits.media.assetCeiling,
    });

    const second = await callMedia(doubles.app, cookie, "list", {
      cursor: String(firstData["nextCursor"]),
    });
    expect(second.statusCode).toBe(200);
    const secondAssets = rpcData(second.body)["assets"];
    expect(Array.isArray(secondAssets) && secondAssets).toHaveLength(2);
    expect(rpcData(second.body)["nextCursor"]).toBeNull();

    const searched = await callMedia(doubles.app, cookie, "list", {
      search: "PHOTO-2",
    });
    const searchedAssets = rpcData(searched.body)["assets"];
    expect(Array.isArray(searchedAssets) && searchedAssets).toHaveLength(6);

    const escaped = await callMedia(doubles.app, cookie, "list", {
      search: "100%",
    });
    const escapedAssets = rpcData(escaped.body)["assets"];
    if (!Array.isArray(escapedAssets)) {
      throw new Error("expected escaped assets array");
    }
    expect(escapedAssets).toHaveLength(1);
    expect(escapedAssets[0]).toMatchObject({ id: testUuid(1) });
    const percent = await callMedia(doubles.app, cookie, "list", {
      search: "%",
    });
    const percentAssets = rpcData(percent.body)["assets"];
    expect(Array.isArray(percentAssets) && percentAssets).toHaveLength(1);

    const images = await callMedia(doubles.app, cookie, "list", {
      filter: "images",
    });
    const imageAssets = rpcData(images.body)["assets"];
    expect(Array.isArray(imageAssets) && imageAssets).toHaveLength(24);

    const unused = await callMedia(doubles.app, cookie, "list", {
      filter: "unused",
    });
    const unusedData = rpcData(unused.body);
    const unusedAssets = unusedData["assets"];
    if (!Array.isArray(unusedAssets)) {
      throw new Error("expected unused assets array");
    }
    expect(unusedAssets).toHaveLength(24);
    expect(unusedData["nextCursor"]).toBeNull();
    const unusedIds = new Set(
      unusedAssets
        .filter(isRecord)
        .map((asset) => asset["id"])
        .filter((id): id is string => typeof id === "string"),
    );
    expect(unusedIds.has(testUuid(26))).toBe(false);
    expect(unusedIds.has(testUuid(25))).toBe(false);
    expect(unusedIds.has(testUuid(24))).toBe(true);

    const otherList = await callMedia(doubles.app, otherCookie, "list", {});
    const otherAssets = rpcData(otherList.body)["assets"];
    if (!Array.isArray(otherAssets)) {
      throw new Error("expected other assets array");
    }
    expect(otherAssets).toHaveLength(1);
    expect(otherAssets[0]).toMatchObject({
      filename: "Asha library leak.png",
    });
    const otherSearch = await callMedia(doubles.app, otherCookie, "list", {
      search: "100%",
    });
    expect(rpcData(otherSearch.body)["assets"]).toStrictEqual([]);
  });

  it("replaces selected draft placements and draft backups, promotes live refs, and purges caches on page deletion", async () => {
    const media = createFakeMediaStore();
    const draftPort = createFakeDraftPort();
    const doubles = buildMediaApp(media, draftPort);
    const cookie = await signUpAndCookie(doubles.app, "replace@example.com");
    const userId = await userIdByEmail("replace@example.com");

    const source = await uploadReadyAsset(doubles, media, cookie, {
      filename: "Source.png",
    });
    const target = await uploadReadyAsset(doubles, media, cookie, {
      filename: "Target.png",
    });
    const sourceId = String(source["id"]);
    const targetId = String(target["id"]);
    const pageId = await createPage(doubles.app, cookie, "replace-page");
    const blockOne = testUuid(7001);
    const blockTwo = testUuid(7002);
    const blockThree = testUuid(7003);

    for (const blockId of [blockOne, blockTwo, blockThree]) {
      const attached = await upsertDraftMediaPlacement(db, {
        assetId: sourceId,
        userId,
        pageId,
        blockId,
        now: FIXED_NOW,
      });
      expect(attached).toStrictEqual({ ok: true });
    }
    await promotePageMediaPlacements(db, {
      userId,
      pageId,
      now: FIXED_NOW,
    });

    const backupDocument = {
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        {
          id: blockOne,
          type: "image",
          data: { assetId: sourceId, alt: "First", role: "content" },
          placement: { crop: "1:1", focalPoint: { x: 0.4, y: 0.6 } },
        },
        {
          id: blockTwo,
          type: "image",
          data: { assetId: sourceId, alt: "Second", role: "content" },
        },
        {
          id: blockThree,
          type: "image",
          data: { assetId: sourceId, alt: "Third", role: "content" },
        },
        { id: testUuid(7004), type: "divider", data: {} },
      ],
    };
    const draft = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      draftPort.port,
    );
    const savedBackup = await draft.saveDraftBackup({
      ownerId: userId,
      pageId,
      body: new TextEncoder().encode(JSON.stringify(backupDocument)),
    });
    expect(savedBackup.ok).toBe(true);

    const replaced = await callMedia(doubles.app, cookie, "replacePlacements", {
      fromAssetId: sourceId,
      toAssetId: targetId,
      placements: [
        { pageId, blockId: blockOne },
        { pageId, blockId: blockTwo },
        { pageId, blockId: blockOne },
      ],
    });
    expect(replaced.statusCode).toBe(200);
    expect(rpcData(replaced.body)).toMatchObject({
      replaced: 2,
      asset: { id: targetId, status: "ready" },
    });

    const backupEntry = draftPort.entries.get(draftKey(userId, pageId));
    if (backupEntry === undefined) {
      throw new Error("expected a rewritten draft backup");
    }
    const rewritten: unknown = JSON.parse(
      new TextDecoder().decode(backupEntry.bytes),
    );
    if (
      !isRecord(rewritten) ||
      !Array.isArray(rewritten["blocks"]) ||
      !isRecord(rewritten["blocks"][0]) ||
      !isRecord(rewritten["blocks"][0]["data"]) ||
      !isRecord(rewritten["blocks"][1]) ||
      !isRecord(rewritten["blocks"][1]["data"]) ||
      !isRecord(rewritten["blocks"][2]) ||
      !isRecord(rewritten["blocks"][2]["data"])
    ) {
      throw new Error("expected a valid rewritten document");
    }
    expect(rewritten["blocks"][0]["data"]["assetId"]).toBe(targetId);
    expect(rewritten["blocks"][0]["placement"]).toMatchObject({
      crop: "1:1",
      focalPoint: { x: 0.4, y: 0.6 },
    });
    expect(rewritten["blocks"][0]["data"]["alt"]).toBe("First");
    expect(rewritten["blocks"][1]["data"]["assetId"]).toBe(targetId);
    expect(rewritten["blocks"][2]["data"]["assetId"]).toBe(sourceId);
    expect(rewritten["blocks"][3]).toMatchObject({ type: "divider" });

    const placements = await db
      .select()
      .from(schema.mediaPlacements)
      .where(eq(schema.mediaPlacements.pageId, pageId));
    const draftByBlock = new Map(
      placements
        .filter((placement) => placement.kind === "draft")
        .map((placement) => [placement.blockId, placement.assetId]),
    );
    const liveByBlock = new Map(
      placements
        .filter((placement) => placement.kind === "live")
        .map((placement) => [placement.blockId, placement.assetId]),
    );
    expect(draftByBlock.get(blockOne)).toBe(targetId);
    expect(draftByBlock.get(blockTwo)).toBe(targetId);
    expect(draftByBlock.get(blockThree)).toBe(sourceId);
    // Live placements still point at the old immutable asset until Publish.
    expect(liveByBlock.get(blockOne)).toBe(sourceId);
    expect(liveByBlock.get(blockTwo)).toBe(sourceId);

    const promoted = await promotePageMediaPlacements(db, {
      userId,
      pageId,
      now: FIXED_NOW,
    });
    expect(promoted).toBe(3);
    expect(
      await findLiveMediaAsset(db, { userId, assetId: targetId }),
    ).toMatchObject({ id: targetId });
    expect(
      await findLiveMediaAsset(db, { userId, assetId: sourceId }),
    ).toMatchObject({ id: sourceId });

    const unmatched = await callMedia(
      doubles.app,
      cookie,
      "replacePlacements",
      {
        fromAssetId: sourceId,
        toAssetId: targetId,
        placements: [{ pageId, blockId: blockOne }],
      },
    );
    expect(unmatched.statusCode).toBe(409);
    expect(rpcErrorCode(unmatched.body)).toBe("CONFLICT");
    const backupAfterFailure = draftPort.entries.get(draftKey(userId, pageId));
    expect(backupAfterFailure?.bytes).toStrictEqual(backupEntry.bytes);

    // A second page still references the source; deleting the first page must
    // purge the page slug without purging the still-live media asset.
    const secondPageId = await createPage(doubles.app, cookie, "second-page");
    const secondAttach = await upsertDraftMediaPlacement(db, {
      assetId: sourceId,
      userId,
      pageId: secondPageId,
      blockId: testUuid(7005),
      now: FIXED_NOW,
    });
    expect(secondAttach).toStrictEqual({ ok: true });
    await promotePageMediaPlacements(db, {
      userId,
      pageId: secondPageId,
      now: FIXED_NOW,
    });
    const secondDelete = await callRpc(doubles.app, cookie, "pages/delete", {
      pageId: secondPageId,
      confirmSlug: "second-page",
    });
    expect(secondDelete.statusCode).toBe(200);
    expect(doubles.purgeMediaAssets).not.toHaveBeenCalled();
    expect(doubles.purgeSlug).toHaveBeenCalledWith("second-page");
    expect(await hasLiveMediaReference(db, { userId, assetId: sourceId })).toBe(
      true,
    );

    // Page-scoped and working-copy holds scoped to the page are discarded on
    // permanent page deletion (D239).
    const pageHold = await callMedia(doubles.app, cookie, "holds/acquire", {
      assetId: sourceId,
      scopeKind: "working_copy",
      scopeId: "local-tab-1",
      pageId,
    });
    expect(pageHold.statusCode).toBe(200);
    const orphanHold = await callMedia(doubles.app, cookie, "holds/acquire", {
      assetId: targetId,
      scopeKind: "page",
      scopeId: pageId,
      pageId,
    });
    expect(orphanHold.statusCode).toBe(200);

    const pageDelete = await callRpc(doubles.app, cookie, "pages/delete", {
      pageId,
      confirmSlug: "replace-page",
    });
    expect(pageDelete.statusCode).toBe(200);
    expect(doubles.purgeMediaAssets).toHaveBeenCalledTimes(1);
    expect(doubles.purgeMediaAssets).toHaveBeenCalledWith(
      expect.arrayContaining([sourceId, targetId]),
      ["replace-page"],
    );
    expect(await hasLiveMediaReference(db, { userId, assetId: sourceId })).toBe(
      false,
    );
    expect(await hasLiveMediaReference(db, { userId, assetId: targetId })).toBe(
      false,
    );
    const holds = await db
      .select()
      .from(schema.mediaHolds)
      .where(eq(schema.mediaHolds.userId, userId));
    expect(holds.length).toBe(2);
    for (const hold of holds) {
      expect(hold.releasedAt).not.toBeNull();
      expect(hold.releaseMode).toBe("discarded");
    }
    expect(draftPort.entries.has(draftKey(userId, pageId))).toBe(false);
    const deletedTarget = await callMedia(doubles.app, cookie, "delete", {
      assetId: targetId,
    });
    expect(deletedTarget.statusCode).toBe(200);
  });

  it("cleans expired unconfirmed uploads after 24 hours and lists owner storage keys", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "cleanup@example.com");
    const userId = await userIdByEmail("cleanup@example.com");

    const ready = await uploadReadyAsset(doubles, media, cookie);
    const readyId = String(ready["id"]);
    const oldInit = await callMedia(doubles.app, cookie, "initUpload", {
      filename: "Stale.png",
      contentType: "image/png",
      byteLength: 120,
    });
    const staleId = String(rpcData(oldInit.body)["assetId"]);
    const staleKey = String(rpcData(oldInit.body)["uploadKey"]);
    media.objects.set(staleKey, {
      bytes: new Uint8Array(120),
      contentType: "image/png",
    });
    await db
      .update(schema.mediaAssets)
      .set({ createdAt: new Date(BASE_MS - 25 * 3_600_000) })
      .where(eq(schema.mediaAssets.id, staleId));

    const expired = await cleanupExpiredUnconfirmedMedia(db, {
      now: FIXED_NOW,
    });
    expect(expired.map((asset) => asset.id)).toStrictEqual([staleId]);
    const expiredKeys = await listMediaAssetStorageKeys(db, {
      userId,
      assetId: staleId,
    });
    expect(expiredKeys).toStrictEqual({
      uploadKey: staleKey,
      originalKey: null,
      sanitizedKey: null,
      variantKeys: [],
    });

    const ownerKeys = await listOwnerMediaStorageKeys(db, userId);
    expect(ownerKeys).toHaveLength(2);
    const readyKeys = ownerKeys.find((entry) =>
      entry.uploadKey.includes(readyId),
    );
    expect(readyKeys?.originalKey).toContain(`${readyId}/original`);
    expect(readyKeys?.variantKeys).toHaveLength(5);

    // Nothing newer than 24h, already confirmed, or freshly claimed by an
    // in-flight purge is returned by a later run.
    const again = await cleanupExpiredUnconfirmedMedia(db, { now: FIXED_NOW });
    expect(again).toStrictEqual([]);

    // A stale claim left behind by a crashed purge is re-claimed.
    await db
      .update(schema.mediaAssets)
      .set({ deletionClaimedAt: new Date(BASE_MS - 30 * 3_600_000) })
      .where(eq(schema.mediaAssets.id, staleId));
    const reclaimed = await cleanupExpiredUnconfirmedMedia(db, {
      now: FIXED_NOW,
    });
    expect(reclaimed.map((asset) => asset.id)).toStrictEqual([staleId]);
    const reclaimedAgain = await cleanupExpiredUnconfirmedMedia(db, {
      now: FIXED_NOW,
    });
    expect(reclaimedAgain).toStrictEqual([]);
    const oldButConfirmed = await db
      .update(schema.mediaAssets)
      .set({ createdAt: new Date(BASE_MS - 25 * 3_600_000) })
      .where(eq(schema.mediaAssets.id, readyId))
      .returning({ id: schema.mediaAssets.id });
    expect(oldButConfirmed).toHaveLength(1);
    const afterConfirm = await cleanupExpiredUnconfirmedMedia(db, {
      now: FIXED_NOW,
    });
    expect(afterConfirm).toStrictEqual([]);

    media.objects.delete(staleKey);
    await finalizeOwnedMediaDeletion(db, { userId, assetId: staleId });
    const missing = await callMedia(doubles.app, cookie, "get", {
      assetId: staleId,
    });
    expect(missing.statusCode).toBe(404);
  });
});

async function hasActiveHold(
  userId: string,
  assetId: string,
): Promise<boolean> {
  const holds = await db
    .select()
    .from(schema.mediaHolds)
    .where(
      and(
        eq(schema.mediaHolds.userId, userId),
        eq(schema.mediaHolds.assetId, assetId),
      ),
    );
  return holds.some((hold) => hold.releasedAt === null);
}

describe("font media on Postgres 18 (T08.03)", () => {
  const FONT_FIXTURES = join(__dirname, "fixtures", "fonts");
  const staticFontBytes = () =>
    new Uint8Array(readFileSync(join(FONT_FIXTURES, "static-minimal.woff2")));
  const ttfBytes = () =>
    new Uint8Array(readFileSync(join(FONT_FIXTURES, "static-minimal.ttf")));

  async function uploadReadyFont(
    doubles: AppDoubles,
    media: FakeMediaStore,
    cookie: string,
    options: {
      readonly bytes?: Uint8Array;
      readonly licenceAcknowledged?: boolean;
    } = {},
  ): Promise<{
    readonly statusCode: number;
    readonly body: Record<string, unknown>;
  }> {
    const bytes = options.bytes ?? staticFontBytes();
    const payload: Record<string, unknown> = {
      kind: "font",
      filename: "Brand WOFF2.woff2",
      contentType: "font/woff2",
      byteLength: bytes.byteLength,
      licenceAcknowledged: options.licenceAcknowledged ?? true,
    };
    const init = await callMedia(doubles.app, cookie, "initUpload", payload);
    if (init.statusCode !== 200) {
      return init;
    }
    const initData = rpcData(init.body);
    const assetId = initData["assetId"];
    const uploadKey = initData["uploadKey"];
    if (typeof assetId !== "string" || typeof uploadKey !== "string") {
      throw new Error("expected initUpload to return assetId and uploadKey");
    }
    media.objects.set(uploadKey, { bytes, contentType: "font/woff2" });
    return callMedia(doubles.app, cookie, "confirmUpload", { assetId });
  }

  it("refuses a font reservation without the explicit licence acknowledgement", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");

    const refused = await callMedia(doubles.app, cookie, "initUpload", {
      kind: "font",
      filename: "Brand WOFF2.woff2",
      contentType: "font/woff2",
      byteLength: 512,
      licenceAcknowledged: false,
    });
    // The contract's refinement refuses the reservation before any access is
    // issued, with the acknowledgement named in the issue list.
    expect(refused.statusCode).toBe(400);
    const refusal = JSON.stringify(refused.body);
    expect(refusal).toContain('"code":"BAD_REQUEST"');
    expect(refusal).toContain(
      "a font upload requires an explicit licence acknowledgement",
    );
  });

  it("stores only the sanitized rebuild and records the acknowledgement", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");

    const confirmed = await uploadReadyFont(doubles, media, cookie);
    expect(confirmed.statusCode).toBe(200);
    const asset = rpcData(confirmed.body);
    const assetId = asset["id"];
    if (typeof assetId !== "string") {
      throw new Error("expected a confirmed asset id");
    }
    expect(asset["kind"]).toBe("font");
    expect(asset["contentType"]).toBe("font/woff2");
    expect(asset["width"]).toBeNull();
    expect(asset["height"]).toBeNull();
    const sanitizedByteLength = asset["sanitizedByteLength"];
    expect(typeof sanitizedByteLength).toBe("number");
    expect(sanitizedByteLength).toBe(asset["byteLength"]);

    const row = await db
      .select()
      .from(schema.mediaAssets)
      .where(eq(schema.mediaAssets.id, assetId))
      .limit(1);
    const record = row[0];
    expect(record?.kind).toBe("font");
    expect(record?.licenceAcknowledgedAt).not.toBeNull();
    expect(record?.sanitizedKey).toBe(`media/${userId}/${assetId}/font.woff2`);
    expect(record?.originalKey).toBeNull();
    expect(record?.sanitizedByteLength).toBe(sanitizedByteLength);

    // The original upload is gone: only the sanitized deliverable is stored.
    const sanitizedKey = record?.sanitizedKey ?? "";
    expect(media.objects.has(`media/${userId}/${assetId}/upload`)).toBe(false);
    const stored = media.objects.get(sanitizedKey);
    expect(stored?.contentType).toBe("font/woff2");
    expect(stored?.bytes.byteLength).toBe(sanitizedByteLength);
    expect(doubles.analytics.trackAssetUploaded).toHaveBeenCalledWith(
      userId,
      assetId,
      "font",
    );
  });

  it("fails a confirmation whose bytes are not static WOFF2", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const userId = await userIdByEmail("asha@example.com");

    const confirmed = await uploadReadyFont(doubles, media, cookie, {
      bytes: ttfBytes(),
    });
    expect(confirmed.statusCode).toBe(415);
    expect(rpcErrorCode(confirmed.body)).toBe("UNSUPPORTED_MEDIA_TYPE");

    const rows = await db
      .select()
      .from(schema.mediaAssets)
      .where(eq(schema.mediaAssets.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("failed");
    expect(rows[0]?.failureReason).toBe("UNSUPPORTED_MEDIA_TYPE");
    expect(rows[0]?.sanitizedKey).toBeNull();
    // No deliverable object was ever stored for the failed font.
    expect(
      [...media.objects.keys()].some((key) => key.endsWith("font.woff2")),
    ).toBe(false);
  });

  it("lists font assets under the fonts filter and previews the sanitized object", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const font = await uploadReadyFont(doubles, media, cookie);
    expect(font.statusCode).toBe(200);
    const fontAssetId = rpcData(font.body)["id"];
    const image = await uploadReadyAsset(doubles, media, cookie, {
      filename: "Photo.png",
    });
    expect(typeof image["id"]).toBe("string");

    const fontsList = await callMedia(doubles.app, cookie, "list", {
      filter: "fonts",
    });
    expect(fontsList.statusCode).toBe(200);
    expect(assetIdsOf(fontsList.body)).toStrictEqual([fontAssetId]);

    const imagesList = await callMedia(doubles.app, cookie, "list", {
      filter: "images",
    });
    expect(assetIdsOf(imagesList.body)).toHaveLength(1);

    const preview = await callMedia(doubles.app, cookie, "previewAccess", {
      assetId: fontAssetId,
    });
    expect(preview.statusCode).toBe(200);
    const url = rpcData(preview.body)["url"];
    expect(typeof url).toBe("string");
    expect(String(url)).toContain("/font.woff2");
  });

  it("deletes a font asset together with its sanitized object", async () => {
    const media = createFakeMediaStore();
    const doubles = buildMediaApp(media);
    const cookie = await signUpAndCookie(doubles.app, "asha@example.com");
    const font = await uploadReadyFont(doubles, media, cookie);
    const assetId = rpcData(font.body)["id"];
    if (typeof assetId !== "string") {
      throw new Error("expected a confirmed asset id");
    }
    expect(
      [...media.objects.keys()].some((key) => key.endsWith("font.woff2")),
    ).toBe(true);

    const deleted = await callMedia(doubles.app, cookie, "delete", { assetId });
    expect(deleted.statusCode).toBe(200);
    expect(
      [...media.objects.keys()].some((key) => key.endsWith("font.woff2")),
    ).toBe(false);
    expect(doubles.analytics.trackAssetDeleted).toHaveBeenCalledWith(
      await userIdByEmail("asha@example.com"),
      assetId,
    );
  });
});
