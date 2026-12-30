import type { AuthInstance } from "@saas/auth";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import type * as DbModule from "@saas/db";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { loggerOptions } from "../../src/logger";
import { buildApp } from "../../src/server";
import {
  createDraftBackupStorage,
  draftKey,
  type DraftBackupStorage,
} from "../../src/storage/r2-drafts";
import type { R2ConditionalPort } from "../../src/storage/r2-client";
import type { MediaStorage } from "../../src/storage/r2-media";

const mocks = vi.hoisted(() => ({
  findUserByClerkId: vi.fn(),
  findClerkSessionVerifiedAt: vi.fn(),
  findUserSessionState: vi.fn(),
  findLiveSession: vi.fn(),
  listOwnedMediaAssets: vi.fn(),
  reserveOwnedMediaUpload: vi.fn(),
  claimOwnedMediaDeletion: vi.fn(),
  finalizeOwnedMediaDeletion: vi.fn(),
  findOwnedMediaAsset: vi.fn(),
  failOwnedMediaAsset: vi.fn(),
  getOwnedMediaAssetDetail: vi.fn(),
  confirmOwnedMediaAsset: vi.fn(),
  releaseOwnedMediaDeletionClaim: vi.fn(),
  acquireOwnedMediaHold: vi.fn(),
  releaseOwnedMediaHold: vi.fn(),
  replaceOwnedMediaPlacements: vi.fn(),
}));

vi.mock("@saas/db", async (importOriginal) => {
  const actual = await importOriginal<typeof DbModule>();
  return { ...actual, ...mocks };
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function makeAnalytics() {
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

async function callMedia(
  app: ReturnType<typeof buildApp>,
  path: string,
  json: unknown,
): Promise<{
  statusCode: number;
  body: Record<string, unknown>;
}> {
  const response = await app.inject({
    method: "POST",
    url: `/api/rpc/media/${path}`,
    headers: {
      origin: site.urls.app,
      cookie: "session=test",
      "content-type": "application/json",
    },
    payload: { json, meta: [] },
  });
  return { statusCode: response.statusCode, body: response.json() };
}

function rpcJson(body: Record<string, unknown>): Record<string, unknown> {
  const json = body["json"];
  return isRecord(json) ? json : {};
}

function rpcErrorCode(body: Record<string, unknown>): unknown {
  const data = rpcJson(body)["data"];
  if (!isRecord(data) || !("error" in data)) {
    return undefined;
  }
  const error = data["error"];
  return isRecord(error) ? error["code"] : undefined;
}

/**
 * Media RPC handler behavior through the HTTP boundary (T06.11, D228,
 * D234, D238-D240). Database helpers are mocked so these run offline; the
 * real Postgres integration lives in `media.db.test.ts`.
 *
 * Covered:
 * - Reservation before upload access, byte caps (5 MiB image / 2 MiB avatar),
 *   content-type allow-list, quota failures and release on storage failure.
 * - Confirmation: exact object identity/size/MIME checks, variant storage,
 *   staging cleanup, failure transition, idempotent retries and concurrent
 *   winner handling; `asset_uploaded` emits only after success.
 * - Preview access selects a ready WebP variant and never the private original.
 * - Replacement validates asset readiness/ownership and restores draft backups
 *   when the DB update fails.
 * - Delete blocks on holds/references, removes every object, emits
 *   `asset_deleted` once, and releases its claim on storage failure.
 * - Durable hold acquisition/release outcomes and error mapping.
 */
describe("media RPC handlers", () => {
  const ownerId = "01950000-0000-7000-8000-000000000001";
  const assetId = "01950000-0000-7000-8000-000000000101";
  const secondAssetId = "01950000-0000-7000-8000-000000000102";
  const pageId = "01950000-0000-7000-8000-000000000011";
  const blockId = "01950000-0000-7000-8000-000000000201";
  const holdId = "01950000-0000-7000-8000-000000000301";
  const now = new Date("2026-12-14T10:00:00.000Z");
  const nowMs = now.getTime();
  const uploadKey = `media/${ownerId}/${assetId}/upload`;
  const originalKey = `media/${ownerId}/${assetId}/original`;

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

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findUserByClerkId.mockResolvedValue({ id: ownerId });
    mocks.findClerkSessionVerifiedAt.mockResolvedValue(now);
    mocks.findUserSessionState.mockResolvedValue({
      id: ownerId,
      email: "asha@example.com",
      name: "Asha",
      role: "creator",
      timezone: "UTC",
      twoFactorEnabled: false,
      hasPassword: true,
      linkedProviders: [],
      onboardingStep: "completed",
      onboardingCompletedAt: now,
      termsAcceptedAt: now,
      ageConfirmedAt: now,
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      banned: false,
      banReason: null,
    });
    mocks.findLiveSession.mockResolvedValue({
      id: "session-1",
      userId: ownerId,
      lastVerifiedAt: now,
      expiresAt: new Date(now.getTime() + 86_400_000),
    });
  });

  function assetRecord(
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      id: assetId,
      userId: ownerId,
      filename: "cover_image.png",
      kind: "image",
      status: "ready",
      contentType: "image/png",
      byteLength: 1234,
      width: 800,
      height: 400,
      sanitizedKey: null,
      sanitizedByteLength: null,
      licenceAcknowledgedAt: null,
      failureReason: null,
      suggestedAlt: "cover image",
      uploadKey,
      originalKey,
      confirmedAt: now,
      readyAt: now,
      deletionClaimedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  function variants(): Record<string, unknown>[] {
    return [320, 640].map((width) => ({
      id: `01950000-0000-7000-8000-0000000004${String(width).padStart(2, "0")}`,
      assetId,
      userId: ownerId,
      width,
      height: width / 2,
      byteLength: width * 10,
      format: "webp",
      storageKey: `media/${ownerId}/${assetId}/w-${String(width)}.webp`,
      createdAt: now,
    }));
  }

  function assetDetail(
    asset: Record<string, unknown> = assetRecord(),
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    const rawId = asset["id"];
    const id = typeof rawId === "string" ? rawId : assetId;
    return {
      asset,
      usage: { draftCount: 0, liveCount: 0, holdCount: 0 },
      placements: [],
      holds: [],
      variants:
        id === assetId
          ? variants()
          : variants().map((variant) => ({ ...variant, assetId: id })),
      ...overrides,
    };
  }

  function processingAsset(
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return assetRecord({
      status: "processing",
      contentType: "image/png",
      byteLength: pngBytes.byteLength,
      width: null,
      height: null,
      suggestedAlt: "",
      originalKey: null,
      confirmedAt: null,
      readyAt: null,
      ...overrides,
    });
  }

  function makeStorage(overrides: Partial<MediaStorage> = {}): MediaStorage {
    return {
      isConfigured: () => true,
      createUploadAccess: vi.fn().mockResolvedValue({
        status: "ok",
        value: {
          uploadKey,
          uploadUrl: "https://r2.test/upload",
          uploadHeaders: { "content-type": "image/png" },
          expiresAt: new Date(now.getTime() + 300_000),
        },
      }),
      readObject: vi.fn().mockResolvedValue({
        status: "present",
        bytes: pngBytes,
      }),
      putObject: vi.fn().mockResolvedValue({ status: "stored" }),
      deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
      createPreviewAccess: vi.fn().mockResolvedValue({
        status: "ok",
        value: {
          url: "https://r2.test/preview",
          expiresAt: new Date(now.getTime() + 300_000),
        },
      }),
      ...overrides,
    };
  }

  function makeApp(
    options: {
      readonly storage?: MediaStorage;
      readonly draftBackupStorage?: DraftBackupStorage;
      readonly unauthenticated?: boolean;
    } = {},
  ) {
    const analytics = makeAnalytics();
    const auth = {
      provider: "clerk" as const,
      verifySession: vi.fn().mockResolvedValue(
        options.unauthenticated === true
          ? null
          : {
              clerkUserId: "user_clerk_test",
              sessionId: "sess_test_1",
              authTime: now,
              expiresAt: new Date(now.getTime() + 86_400_000),
            },
      ),
      getUserProfile: vi.fn().mockResolvedValue(null),
      listSessions: vi.fn().mockResolvedValue([]),
      revokeSession: vi.fn().mockResolvedValue(false),
      deleteUser: vi.fn().mockResolvedValue(undefined),
    };
    // The router reads only the mocked db helpers; the Drizzle client type is
    // wider than this HTTP-boundary double.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- the Drizzle client type is wider than the mocked helpers this boundary reads
    const db = {} as DbModule.PlatformDb;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fake auth port satisfies the fields requireActiveSession reads
    const authPort = auth as unknown as AuthInstance;
    const app = buildApp({
      db: { ping: () => Promise.resolve() },
      redis: { ping: () => Promise.resolve("PONG") },
      clock: { uptimeSeconds: () => 1, nowMs: () => nowMs },
      logger: loggerOptions("silent"),
      version: "1.0.0",
      commit: "abc1234",
      corsDevOrigins: [],
      production: false,
      dbClient: db,
      auth: authPort,
      authEnv: {},
      mediaStorage: options.storage ?? makeStorage(),
      draftBackupStorage: options.draftBackupStorage,
      analytics,
    });
    return { app, analytics };
  }

  describe("list and get", () => {
    it("lists owner assets with usage and maps cursor errors", async () => {
      const { app } = makeApp();
      const record = assetRecord();
      mocks.listOwnedMediaAssets.mockResolvedValueOnce({
        ok: true,
        result: {
          assets: [
            {
              asset: record,
              usage: { draftCount: 1, liveCount: 2, holdCount: 3 },
            },
          ],
          nextCursor: "cursor-2",
          usage: {
            usedBytes: 1234,
            budgetBytes: 524_288_000,
            assetCount: 1,
            assetCeiling: 1_000,
          },
        },
      });
      mocks.listOwnedMediaAssets.mockResolvedValueOnce({
        ok: false,
        reason: "invalid_cursor",
      });

      const listed = await callMedia(app, "list", {
        search: "cover",
        filter: "images",
        cursor: "cursor-1",
      });
      expect(listed.statusCode).toBe(200);
      expect(rpcJson(listed.body)).toMatchObject({
        nextCursor: "cursor-2",
        usage: {
          usedBytes: 1234,
          budgetBytes: 524_288_000,
          assetCount: 1,
          assetCeiling: 1_000,
        },
      });
      expect(mocks.listOwnedMediaAssets).toHaveBeenCalledWith(
        expect.anything(),
        {
          userId: ownerId,
          search: "cover",
          filter: "images",
          cursor: "cursor-1",
        },
      );

      const invalid = await callMedia(app, "list", { cursor: "bad" });
      expect(invalid.statusCode).toBe(400);
      expect(rpcErrorCode(invalid.body)).toBe("VALIDATION_FAILED");
    });

    it("returns detail with placements, holds and WebP variants or 404", async () => {
      const { app } = makeApp();
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(
        assetDetail(assetRecord(), {
          placements: [{ pageId, blockId, kind: "draft" }],
          holds: [
            {
              id: holdId,
              assetId,
              userId: ownerId,
              scopeKind: "page",
              scopeId: pageId,
              acquiredAt: now,
              releasedAt: null,
              releaseMode: null,
            },
          ],
        }),
      );
      const found = await callMedia(app, "get", { assetId });
      expect(found.statusCode).toBe(200);
      expect(rpcJson(found.body)).toMatchObject({
        id: assetId,
        placements: [{ pageId, blockId, kind: "draft" }],
        holds: [{ id: holdId, scopeKind: "page", scopeId: pageId }],
        variants: [
          { width: 320, format: "webp" },
          { width: 640, format: "webp" },
        ],
      });

      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(undefined);
      const missing = await callMedia(app, "get", { assetId });
      expect(missing.statusCode).toBe(404);
      expect(rpcErrorCode(missing.body)).toBe("NOT_FOUND");
    });
  });

  describe("initUpload", () => {
    it("reserves the image kind by default and returns scoped upload access", async () => {
      const { app } = makeApp();
      let uploadKeyFor: ((assetId: string) => string) | undefined;
      mocks.reserveOwnedMediaUpload.mockImplementationOnce(
        (
          _db: unknown,
          input: { readonly uploadKeyFor: (id: string) => string },
        ) => {
          uploadKeyFor = input.uploadKeyFor;
          return Promise.resolve({
            ok: true,
            asset: assetRecord({
              status: "processing",
              uploadKey: input.uploadKeyFor(assetId),
            }),
          });
        },
      );
      mocks.claimOwnedMediaDeletion.mockResolvedValue({
        ok: true,
        asset: assetRecord(),
        variants: [],
      });
      mocks.finalizeOwnedMediaDeletion.mockResolvedValue(true);

      const response = await callMedia(app, "initUpload", {
        filename: "cover.png",
        contentType: "image/png",
        byteLength: 1234,
      });
      expect(response.statusCode, JSON.stringify(response.body)).toBe(200);
      expect(rpcJson(response.body)).toMatchObject({
        uploadKey,
        uploadUrl: "https://r2.test/upload",
        uploadHeaders: { "content-type": "image/png" },
      });
      expect(rpcJson(response.body)["assetId"]).toEqual(expect.any(String));
      expect(mocks.reserveOwnedMediaUpload).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          userId: ownerId,
          filename: "cover.png",
          kind: "image",
          contentType: "image/png",
          byteLength: 1234,
          uploadKeyFor: expect.any(Function),
        }),
      );
      expect(uploadKeyFor?.(assetId)).toBe(uploadKey);
    });

    it("reserves avatar uploads and enforces the 2 MiB avatar cap", async () => {
      const storage = makeStorage();
      const { app } = makeApp({ storage });
      mocks.reserveOwnedMediaUpload.mockResolvedValue({
        ok: true,
        asset: assetRecord({ kind: "avatar", status: "processing" }),
      });
      const avatarBytes =
        limits.uploads.avatarsMib *
        limits.budgets.kibBytes *
        limits.budgets.kibBytes;

      const accepted = await callMedia(app, "initUpload", {
        kind: "avatar",
        filename: "avatar.png",
        contentType: "image/png",
        byteLength: avatarBytes,
      });
      expect(accepted.statusCode).toBe(200);
      expect(mocks.reserveOwnedMediaUpload).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ kind: "avatar" }),
      );

      const rejected = await callMedia(app, "initUpload", {
        kind: "avatar",
        filename: "avatar.png",
        contentType: "image/png",
        byteLength: avatarBytes + 1,
      });
      expect(rejected.statusCode).toBe(413);
      expect(rpcErrorCode(rejected.body)).toBe("PAYLOAD_TOO_LARGE");
      expect(storage.createUploadAccess).toHaveBeenCalledTimes(1);
    });

    it("rejects unsupported content types, oversized images and quota failures before reserving", async () => {
      const { app } = makeApp();
      const maxImageBytes =
        limits.uploads.imagesMib *
        limits.budgets.kibBytes *
        limits.budgets.kibBytes;

      const unsupported = await callMedia(app, "initUpload", {
        filename: "anim.gif",
        contentType: "image/gif",
        byteLength: 100,
      });
      expect(unsupported.statusCode).toBe(415);
      expect(rpcErrorCode(unsupported.body)).toBe("UNSUPPORTED_MEDIA_TYPE");

      const tooLarge = await callMedia(app, "initUpload", {
        filename: "huge.png",
        contentType: "image/png",
        byteLength: maxImageBytes + 1,
      });
      expect(tooLarge.statusCode).toBe(413);
      expect(mocks.reserveOwnedMediaUpload).not.toHaveBeenCalled();

      mocks.reserveOwnedMediaUpload.mockResolvedValueOnce({
        ok: false,
        reason: "quota_exceeded",
      });
      const quota = await callMedia(app, "initUpload", {
        filename: "cover.png",
        contentType: "image/png",
        byteLength: 100,
      });
      expect(quota.statusCode).toBe(409);
      expect(rpcErrorCode(quota.body)).toBe("QUOTA_EXCEEDED");

      mocks.reserveOwnedMediaUpload.mockResolvedValueOnce({
        ok: false,
        reason: "asset_ceiling",
      });
      const ceiling = await callMedia(app, "initUpload", {
        filename: "cover.png",
        contentType: "image/png",
        byteLength: 100,
      });
      expect(ceiling.statusCode).toBe(409);
      expect(rpcErrorCode(ceiling.body)).toBe("QUOTA_EXCEEDED");
    });

    it("releases the reservation when upload access fails or throws", async () => {
      for (const failing of [
        makeStorage({
          createUploadAccess: vi.fn().mockResolvedValue({ status: "failed" }),
        }),
        makeStorage({
          createUploadAccess: vi.fn().mockRejectedValue(new Error("network")),
        }),
        makeStorage({
          createUploadAccess: vi
            .fn()
            .mockResolvedValue({ status: "not-configured" }),
        }),
      ]) {
        vi.clearAllMocks();
        const { app } = makeApp({ storage: failing });
        mocks.reserveOwnedMediaUpload.mockResolvedValue({
          ok: true,
          asset: assetRecord({ status: "processing" }),
        });
        mocks.claimOwnedMediaDeletion.mockResolvedValue({
          ok: true,
          asset: assetRecord(),
          variants: [],
        });
        mocks.finalizeOwnedMediaDeletion.mockResolvedValue(true);

        const response = await callMedia(app, "initUpload", {
          filename: "cover.png",
          contentType: "image/png",
          byteLength: 100,
        });
        expect(response.statusCode).toBe(503);
        expect(rpcErrorCode(response.body)).toBe("UPSTREAM_UNAVAILABLE");
        expect(mocks.claimOwnedMediaDeletion).toHaveBeenCalledTimes(1);
        expect(mocks.finalizeOwnedMediaDeletion).toHaveBeenCalledTimes(1);
      }
    });

    it("refuses media work when private storage is unconfigured", async () => {
      const storage = makeStorage({ isConfigured: () => false });
      const { app } = makeApp({ storage });
      const response = await callMedia(app, "initUpload", {
        filename: "cover.png",
        contentType: "image/png",
        byteLength: 100,
      });
      expect(response.statusCode).toBe(503);
      expect(rpcErrorCode(response.body)).toBe("UPSTREAM_UNAVAILABLE");
      expect(mocks.reserveOwnedMediaUpload).not.toHaveBeenCalled();
    });
  });

  describe("confirmUpload", () => {
    it("verifies exact bytes, stores original and WebP variants, deletes staging and emits once", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      const ready = assetRecord({ byteLength: pngBytes.byteLength });
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(processingAsset());
      mocks.confirmOwnedMediaAsset.mockResolvedValueOnce({
        ok: true,
        asset: ready,
      });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail(ready));

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode, JSON.stringify(response.body)).toBe(200);
      expect(rpcJson(response.body)).toMatchObject({
        id: assetId,
        status: "ready",
        width: 800,
        height: 400,
      });
      expect(storage.putObject).toHaveBeenCalledTimes(6);
      expect(storage.putObject).toHaveBeenNthCalledWith(1, {
        key: originalKey,
        bytes: pngBytes,
        contentType: "image/png",
      });
      const expectedWidths = [96, 192, 320, 384, 640];
      for (const [index, width] of expectedWidths.entries()) {
        expect(storage.putObject).toHaveBeenNthCalledWith(index + 2, {
          key: `media/${ownerId}/${assetId}/w-${String(width)}.webp`,
          bytes: expect.any(Uint8Array),
          contentType: "image/webp",
        });
      }
      expect(storage.deleteObject).toHaveBeenCalledWith(uploadKey);
      expect(mocks.confirmOwnedMediaAsset).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          assetId,
          userId: ownerId,
          contentType: "image/png",
          byteLength: pngBytes.byteLength,
          width: 800,
          height: 400,
          originalKey,
          variants: expectedWidths.map((width) =>
            expect.objectContaining({
              width,
              height: width / 2,
              format: "webp",
              storageKey: `media/${ownerId}/${assetId}/w-${String(width)}.webp`,
            }),
          ),
        }),
      );
      expect(analytics.trackAssetUploaded).toHaveBeenCalledTimes(1);
      expect(analytics.trackAssetUploaded).toHaveBeenCalledWith(
        ownerId,
        assetId,
        "image",
      );
    });

    it("rejects content-type mismatch with the detected bytes before storing", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      const processing = processingAsset({ contentType: "image/jpeg" });
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(processing);
      mocks.failOwnedMediaAsset.mockResolvedValueOnce(
        assetRecord({
          status: "failed",
          failureReason: "UNSUPPORTED_MEDIA_TYPE",
        }),
      );

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode).toBe(415);
      expect(rpcErrorCode(response.body)).toBe("UNSUPPORTED_MEDIA_TYPE");
      expect(storage.putObject).not.toHaveBeenCalled();
      expect(mocks.failOwnedMediaAsset).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          assetId,
          userId: ownerId,
          reason: "UNSUPPORTED_MEDIA_TYPE",
        }),
      );
      expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
    });

    it("returns UPSTREAM_UNAVAILABLE and leaves the row processing when a storage read throws", async () => {
      const storage = makeStorage({
        readObject: vi.fn().mockRejectedValue(new Error("socket closed")),
      });
      const { app, analytics } = makeApp({ storage });
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(processingAsset());

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode).toBe(503);
      expect(rpcErrorCode(response.body)).toBe("UPSTREAM_UNAVAILABLE");
      expect(mocks.failOwnedMediaAsset).not.toHaveBeenCalled();
      expect(storage.putObject).not.toHaveBeenCalled();
      expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
    });

    it("fails confirmation on absent, size-mismatched or unsupported bytes", async () => {
      const cases: readonly {
        readonly read: Record<string, unknown>;
        readonly processingByteLength?: number;
        readonly reason: string;
      }[] = [
        { read: { status: "absent" }, reason: "VALIDATION_FAILED" },
        {
          read: { status: "present", bytes: new Uint8Array([1, 2, 3]) },
          processingByteLength: 4,
          reason: "VALIDATION_FAILED",
        },
        {
          read: {
            status: "present",
            bytes: new TextEncoder().encode("GIF89a123456"),
          },
          processingByteLength: 12,
          reason: "UNSUPPORTED_MEDIA_TYPE",
        },
      ];
      for (const entry of cases) {
        vi.clearAllMocks();
        mocks.findUserSessionState.mockResolvedValue({
          id: ownerId,
          deletionRequestedAt: null,
          banned: false,
        });
        mocks.findLiveSession.mockResolvedValue({ lastVerifiedAt: now });
        const storage = makeStorage({
          readObject: vi.fn().mockResolvedValue(entry.read),
        });
        const { app, analytics } = makeApp({ storage });
        const bytes =
          entry.read["status"] === "present" ? entry.read["bytes"] : undefined;
        mocks.findOwnedMediaAsset.mockResolvedValueOnce(
          processingAsset({
            byteLength:
              entry.processingByteLength ??
              (bytes instanceof Uint8Array ? bytes.byteLength : 10),
          }),
        );
        mocks.failOwnedMediaAsset.mockResolvedValueOnce(assetRecord());

        const response = await callMedia(app, "confirmUpload", { assetId });
        expect(response.statusCode, JSON.stringify(response.body)).not.toBe(
          200,
        );
        expect(rpcErrorCode(response.body)).toBe(entry.reason);
        expect(mocks.failOwnedMediaAsset).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ reason: entry.reason }),
        );
        expect(storage.putObject).not.toHaveBeenCalled();
        expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
      }
    });

    it("deletes stored objects and fails the asset when final quota check rejects", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(processingAsset());
      mocks.confirmOwnedMediaAsset.mockResolvedValueOnce({
        ok: false,
        reason: "quota_exceeded",
      });
      mocks.failOwnedMediaAsset.mockResolvedValueOnce(
        assetRecord({ status: "failed", failureReason: "QUOTA_EXCEEDED" }),
      );

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode).toBe(409);
      expect(rpcErrorCode(response.body)).toBe("QUOTA_EXCEEDED");
      expect(storage.deleteObject).toHaveBeenCalledWith(originalKey);
      expect(storage.deleteObject).toHaveBeenCalledWith(
        `media/${ownerId}/${assetId}/w-320.webp`,
      );
      expect(storage.deleteObject).toHaveBeenCalledWith(
        `media/${ownerId}/${assetId}/w-640.webp`,
      );
      expect(mocks.failOwnedMediaAsset).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ reason: "QUOTA_EXCEEDED" }),
      );
      expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
    });

    it("is idempotent for an already-ready asset and emits no duplicate event", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      const ready = assetRecord();
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(ready);
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail(ready));

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode).toBe(200);
      expect(rpcJson(response.body)).toMatchObject({
        id: assetId,
        status: "ready",
      });
      expect(storage.readObject).not.toHaveBeenCalled();
      expect(storage.putObject).not.toHaveBeenCalled();
      expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
    });

    it("returns the ready winner when a concurrent confirmation loses without deleting its objects", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      const processing = processingAsset();
      const ready = assetRecord({ byteLength: pngBytes.byteLength });
      mocks.findOwnedMediaAsset
        .mockResolvedValueOnce(processing)
        .mockResolvedValueOnce(ready);
      mocks.confirmOwnedMediaAsset.mockResolvedValueOnce({
        ok: false,
        reason: "not_processing",
      });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail(ready));

      const response = await callMedia(app, "confirmUpload", { assetId });
      expect(response.statusCode).toBe(200);
      expect(rpcJson(response.body)).toMatchObject({
        id: assetId,
        status: "ready",
      });
      expect(storage.deleteObject).not.toHaveBeenCalled();
      expect(mocks.failOwnedMediaAsset).not.toHaveBeenCalled();
      expect(analytics.trackAssetUploaded).not.toHaveBeenCalled();
    });

    it("returns 404 for an unowned/missing asset and validation failure for a failed row", async () => {
      const { app } = makeApp();
      mocks.findOwnedMediaAsset.mockResolvedValueOnce(undefined);
      const missing = await callMedia(app, "confirmUpload", { assetId });
      expect(missing.statusCode).toBe(404);
      expect(rpcErrorCode(missing.body)).toBe("NOT_FOUND");

      mocks.findOwnedMediaAsset.mockResolvedValueOnce(
        assetRecord({ status: "failed", failureReason: "PROCESSING_FAILED" }),
      );
      const failed = await callMedia(app, "confirmUpload", { assetId });
      expect(failed.statusCode).toBe(400);
      expect(rpcErrorCode(failed.body)).toBe("VALIDATION_FAILED");
    });
  });

  describe("previewAccess", () => {
    it("selects the smallest ready variant meeting the request and never the private original", async () => {
      const storage = makeStorage();
      const { app } = makeApp({ storage });
      mocks.getOwnedMediaAssetDetail.mockResolvedValue(assetDetail());

      const mid = await callMedia(app, "previewAccess", {
        assetId,
        width: 500,
      });
      expect(mid.statusCode).toBe(200);
      expect(storage.createPreviewAccess).toHaveBeenLastCalledWith({
        key: `media/${ownerId}/${assetId}/w-640.webp`,
      });

      const large = await callMedia(app, "previewAccess", {
        assetId,
        width: limits.media.maxDimension,
      });
      expect(large.statusCode).toBe(200);
      expect(storage.createPreviewAccess).toHaveBeenLastCalledWith({
        key: `media/${ownerId}/${assetId}/w-640.webp`,
      });

      const small = await callMedia(app, "previewAccess", {
        assetId,
        width: 96,
      });
      expect(small.statusCode).toBe(200);
      expect(storage.createPreviewAccess).toHaveBeenLastCalledWith({
        key: `media/${ownerId}/${assetId}/w-320.webp`,
      });
      expect(storage.createPreviewAccess).not.toHaveBeenCalledWith({
        key: originalKey,
      });
      expect(storage.createPreviewAccess).not.toHaveBeenCalledWith({
        key: uploadKey,
      });
    });

    it("refuses missing, unready or variant-less assets and maps storage failure", async () => {
      const storage = makeStorage();
      const { app } = makeApp({ storage });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(undefined);
      const missing = await callMedia(app, "previewAccess", { assetId });
      expect(missing.statusCode).toBe(404);

      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(
        assetDetail(assetRecord({ status: "processing" })),
      );
      const unready = await callMedia(app, "previewAccess", { assetId });
      expect(unready.statusCode).toBe(404);
      expect(rpcErrorCode(unready.body)).toBe("NOT_FOUND");

      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(
        assetDetail(assetRecord(), { variants: [] }),
      );
      const noVariants = await callMedia(app, "previewAccess", { assetId });
      expect(noVariants.statusCode).toBe(404);

      vi.mocked(storage.createPreviewAccess).mockResolvedValueOnce({
        status: "failed",
      });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail());
      const failed = await callMedia(app, "previewAccess", { assetId });
      expect(failed.statusCode).toBe(503);
      expect(rpcErrorCode(failed.body)).toBe("UPSTREAM_UNAVAILABLE");

      vi.mocked(storage.createPreviewAccess).mockResolvedValueOnce({
        status: "not-configured",
      });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail());
      const unconfigured = await callMedia(app, "previewAccess", { assetId });
      expect(unconfigured.statusCode).toBe(503);
    });

    it("refuses anonymous draft preview and marks preview responses no-store", async () => {
      const storage = makeStorage();
      const anonymousApp = makeApp({ storage, unauthenticated: true }).app;
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(assetDetail());

      const anonymous = await anonymousApp.inject({
        method: "POST",
        url: "/api/rpc/media/previewAccess",
        headers: {
          origin: site.urls.app,
          "content-type": "application/json",
        },
        payload: { json: { assetId }, meta: [] },
      });
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.headers["cache-control"]).toBe("no-store");
      expect(storage.createPreviewAccess).not.toHaveBeenCalled();

      const { app } = makeApp({ storage });
      const owned = await app.inject({
        method: "POST",
        url: "/api/rpc/media/previewAccess",
        headers: {
          origin: site.urls.app,
          cookie: "session=test",
          "content-type": "application/json",
        },
        payload: { json: { assetId }, meta: [] },
      });
      expect(owned.statusCode).toBe(200);
      expect(owned.headers["cache-control"]).toBe("no-store");
      expect(rpcJson(owned.json())).toMatchObject({
        url: "https://r2.test/preview",
      });
    });
  });

  describe("delete", () => {
    it("deletes every stored object, finalizes, releases the claim implicitly and emits once", async () => {
      const storage = makeStorage();
      const { app, analytics } = makeApp({ storage });
      mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
        ok: true,
        asset: assetRecord(),
        variants: variants(),
      });
      mocks.finalizeOwnedMediaDeletion.mockResolvedValueOnce(true);

      const response = await callMedia(app, "delete", { assetId });
      expect(response.statusCode).toBe(200);
      expect(rpcJson(response.body)).toStrictEqual({ deleted: true });
      expect(storage.deleteObject).toHaveBeenCalledWith(uploadKey);
      expect(storage.deleteObject).toHaveBeenCalledWith(originalKey);
      expect(storage.deleteObject).toHaveBeenCalledWith(
        `media/${ownerId}/${assetId}/w-320.webp`,
      );
      expect(storage.deleteObject).toHaveBeenCalledWith(
        `media/${ownerId}/${assetId}/w-640.webp`,
      );
      expect(analytics.trackAssetDeleted).toHaveBeenCalledTimes(1);
      expect(analytics.trackAssetDeleted).toHaveBeenCalledWith(
        ownerId,
        assetId,
      );
    });

    it.each([
      { reason: "not_found", status: 404, code: "NOT_FOUND" },
      { reason: "held", status: 409, code: "CONFLICT" },
      { reason: "referenced", status: 409, code: "CONFLICT" },
      { reason: "already_claimed", status: 409, code: "CONFLICT" },
    ] as const)(
      "maps $reason claim failure to $status $code without touching objects",
      async ({ reason, status, code }) => {
        const storage = makeStorage();
        const { app, analytics } = makeApp({ storage });
        mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
          ok: false,
          reason,
        });
        const response = await callMedia(app, "delete", { assetId });
        expect(response.statusCode).toBe(status);
        expect(rpcErrorCode(response.body)).toBe(code);
        expect(storage.deleteObject).not.toHaveBeenCalled();
        expect(analytics.trackAssetDeleted).not.toHaveBeenCalled();
      },
    );

    it("releases the deletion claim and emits nothing when storage deletion or finalize fails", async () => {
      const failingStorage = makeStorage({
        deleteObject: vi.fn().mockResolvedValue({ status: "failed" }),
      });
      const first = makeApp({ storage: failingStorage });
      mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
        ok: true,
        asset: assetRecord(),
        variants: variants(),
      });
      const storageFailed = await callMedia(first.app, "delete", { assetId });
      expect(storageFailed.statusCode).toBe(503);
      expect(rpcErrorCode(storageFailed.body)).toBe("UPSTREAM_UNAVAILABLE");
      expect(mocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
      expect(first.analytics.trackAssetDeleted).not.toHaveBeenCalled();

      vi.clearAllMocks();
      mocks.findUserSessionState.mockResolvedValue({
        id: ownerId,
        deletionRequestedAt: null,
        banned: false,
      });
      mocks.findLiveSession.mockResolvedValue({ lastVerifiedAt: now });
      const storage = makeStorage();
      const second = makeApp({ storage });
      mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
        ok: true,
        asset: assetRecord(),
        variants: [],
      });
      mocks.finalizeOwnedMediaDeletion.mockResolvedValueOnce(false);
      const finalizeFailed = await callMedia(second.app, "delete", { assetId });
      expect(finalizeFailed.statusCode).toBe(404);
      expect(mocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
      expect(second.analytics.trackAssetDeleted).not.toHaveBeenCalled();
    });

    it("releases the claim when private storage is unconfigured", async () => {
      const storage = makeStorage({ isConfigured: () => false });
      const { app, analytics } = makeApp({ storage });
      mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
        ok: true,
        asset: assetRecord(),
        variants: [],
      });
      const response = await callMedia(app, "delete", { assetId });
      expect(response.statusCode).toBe(503);
      expect(mocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
      expect(analytics.trackAssetDeleted).not.toHaveBeenCalled();
    });

    it("releases the claim and returns UPSTREAM_UNAVAILABLE when object deletion throws", async () => {
      const storage = makeStorage({
        deleteObject: vi.fn().mockRejectedValue(new Error("socket closed")),
      });
      const { app, analytics } = makeApp({ storage });
      mocks.claimOwnedMediaDeletion.mockResolvedValueOnce({
        ok: true,
        asset: assetRecord(),
        variants: variants(),
      });

      const response = await callMedia(app, "delete", { assetId });
      expect(response.statusCode).toBe(503);
      expect(rpcErrorCode(response.body)).toBe("UPSTREAM_UNAVAILABLE");
      expect(mocks.releaseOwnedMediaDeletionClaim).toHaveBeenCalledTimes(1);
      expect(analytics.trackAssetDeleted).not.toHaveBeenCalled();
    });
  });

  describe("holds", () => {
    it("acquires working-copy holds with their page and releases explicit abandonment", async () => {
      const { app } = makeApp();
      const hold = {
        id: holdId,
        assetId,
        userId: ownerId,
        scopeKind: "working_copy" as const,
        scopeId: pageId,
        pageId,
        acquiredAt: now,
        releasedAt: null,
        releaseMode: null,
      };
      mocks.acquireOwnedMediaHold.mockResolvedValueOnce({ ok: true, hold });
      mocks.releaseOwnedMediaHold.mockResolvedValueOnce({ ok: true });

      const acquired = await callMedia(app, "holds/acquire", {
        assetId,
        scopeKind: "working_copy",
        scopeId: pageId,
        pageId,
      });
      expect(acquired.statusCode).toBe(200);
      expect(rpcJson(acquired.body)).toMatchObject({
        id: holdId,
        assetId,
        scopeKind: "working_copy",
        scopeId: pageId,
      });
      expect(mocks.acquireOwnedMediaHold).toHaveBeenCalledWith(
        expect.anything(),
        {
          userId: ownerId,
          assetId,
          scopeKind: "working_copy",
          scopeId: pageId,
          pageId,
          now,
        },
      );

      const released = await callMedia(app, "holds/release", {
        holdId,
        mode: "discarded",
        confirmFilename: "cover_image.png",
      });
      expect(released.statusCode).toBe(200);
      expect(rpcJson(released.body)).toStrictEqual({ released: true });
      expect(mocks.releaseOwnedMediaHold).toHaveBeenCalledWith(
        expect.anything(),
        {
          userId: ownerId,
          holdId,
          mode: "discarded",
          confirmFilename: "cover_image.png",
          now,
        },
      );
    });

    it("rejects working-copy acquisition without a pageId", async () => {
      const { app } = makeApp();
      const invalid = await callMedia(app, "holds/acquire", {
        assetId,
        scopeKind: "working_copy",
        scopeId: pageId,
      });
      expect(invalid.statusCode).toBe(400);
      expect(rpcJson(invalid.body)).toMatchObject({
        code: "BAD_REQUEST",
        status: 400,
        data: {
          issues: [
            {
              message: "working-copy holds require a pageId",
              path: ["pageId"],
            },
          ],
        },
      });
      expect(mocks.acquireOwnedMediaHold).not.toHaveBeenCalled();
    });

    it("maps acquisition failures and missing holds", async () => {
      const { app } = makeApp();
      const cases = [
        { reason: "not_found", status: 404, code: "NOT_FOUND" },
        { reason: "not_ready", status: 409, code: "CONFLICT" },
        { reason: "deletion_claimed", status: 409, code: "CONFLICT" },
        { reason: "page_not_found", status: 404, code: "NOT_FOUND" },
      ] as const;
      for (const entry of cases) {
        mocks.acquireOwnedMediaHold.mockResolvedValueOnce({
          ok: false,
          reason: entry.reason,
        });
        const response = await callMedia(app, "holds/acquire", {
          assetId,
          scopeKind: "page",
          scopeId: pageId,
        });
        expect(response.statusCode).toBe(entry.status);
        expect(rpcErrorCode(response.body)).toBe(entry.code);
      }
      mocks.releaseOwnedMediaHold.mockResolvedValueOnce({
        ok: false,
        reason: "not_found",
      });
      const missing = await callMedia(app, "holds/release", {
        holdId,
        mode: "discarded",
        confirmFilename: "cover_image.png",
      });
      expect(missing.statusCode).toBe(404);

      mocks.releaseOwnedMediaHold.mockResolvedValueOnce({
        ok: false,
        reason: "confirmation_mismatch",
      });
      const mismatch = await callMedia(app, "holds/release", {
        holdId,
        mode: "discarded",
        confirmFilename: "wrong.png",
      });
      expect(mismatch.statusCode).toBe(400);
      expect(rpcErrorCode(mismatch.body)).toBe("VALIDATION_FAILED");
    });
  });

  describe("replacePlacements", () => {
    it("maps replacement asset and placement failures from the database transaction", async () => {
      const { app } = makeApp();
      const placements = [{ pageId, blockId }];
      const cases = [
        { reason: "not_found", status: 404, code: "NOT_FOUND" },
        { reason: "asset_not_ready", status: 409, code: "CONFLICT" },
        { reason: "deletion_claimed", status: 409, code: "CONFLICT" },
        { reason: "placements_unmatched", status: 409, code: "CONFLICT" },
      ] as const;
      for (const entry of cases) {
        mocks.replaceOwnedMediaPlacements.mockResolvedValueOnce({
          ok: false,
          reason: entry.reason,
        });
        const response = await callMedia(app, "replacePlacements", {
          fromAssetId: assetId,
          toAssetId: secondAssetId,
          placements,
        });
        expect(response.statusCode).toBe(entry.status);
        expect(rpcErrorCode(response.body)).toBe(entry.code);
      }
    });

    it("rewrites only selected draft backups, updates placements, and restores backups on failure", async () => {
      const originalDoc = {
        schemaVersion: 1,
        blocks: [
          { id: blockId, type: "image", data: { assetId } },
          {
            id: "01950000-0000-7000-8000-000000000202",
            type: "image",
            data: { assetId },
          },
        ],
      };
      const originalBytes = new TextEncoder().encode(
        JSON.stringify(originalDoc),
      );
      const entries = new Map<
        string,
        { readonly bytes: Uint8Array; readonly etag: string }
      >([
        [draftKey(ownerId, pageId), { bytes: originalBytes, etag: "etag-1" }],
      ]);
      let sequence = 0;
      const savedWrites: { body: Uint8Array; ifMatch?: string }[] = [];
      const port: R2ConditionalPort = {
        putObjectConditional: vi.fn((input) => {
          const current = entries.get(input.key);
          if (input.ifMatch !== undefined && current?.etag !== input.ifMatch) {
            return Promise.resolve({ status: "precondition-failed" as const });
          }
          sequence += 1;
          const etag = `etag-${String(sequence + 1)}`;
          entries.set(input.key, { bytes: input.body, etag });
          savedWrites.push({ body: input.body, ifMatch: input.ifMatch });
          return Promise.resolve({ status: "written" as const, etag });
        }),
        getObjectConditional: vi.fn((input) => {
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
        }),
        deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
      };
      const draftStorage = createDraftBackupStorage(
        { R2_DRAFTS_BUCKET: "test-drafts" },
        port,
      );
      const { app } = makeApp({ draftBackupStorage: draftStorage });
      const target = assetRecord({ id: secondAssetId });
      mocks.getOwnedMediaAssetDetail.mockResolvedValueOnce(
        assetDetail(target, {
          placements: [{ pageId, blockId, kind: "draft" }],
        }),
      );
      mocks.replaceOwnedMediaPlacements.mockImplementationOnce(
        async (
          _db: unknown,
          input: { readonly onBeforeCommit?: () => Promise<void> },
        ) => {
          await input.onBeforeCommit?.();
          return {
            ok: true,
            replaced: 1,
            asset: target,
          };
        },
      );

      const success = await callMedia(app, "replacePlacements", {
        fromAssetId: assetId,
        toAssetId: secondAssetId,
        placements: [{ pageId, blockId }],
      });
      expect(success.statusCode, JSON.stringify(success.body)).toBe(200);
      expect(rpcJson(success.body)).toMatchObject({
        replaced: 1,
        asset: { id: secondAssetId },
      });
      const rewritten: unknown = JSON.parse(
        new TextDecoder().decode(entries.get(draftKey(ownerId, pageId))?.bytes),
      );
      expect(rewritten).toMatchObject({
        blocks: [{ data: { assetId: secondAssetId } }, { data: { assetId } }],
      });

      // DB validation failure path: R2 backup is never touched before DB checks pass.
      const retryBytes = new TextEncoder().encode(JSON.stringify(originalDoc));
      entries.set(draftKey(ownerId, pageId), {
        bytes: retryBytes,
        etag: "etag-9",
      });
      savedWrites.length = 0;
      mocks.replaceOwnedMediaPlacements.mockResolvedValueOnce({
        ok: false,
        reason: "placements_unmatched",
      });
      const rejected = await callMedia(app, "replacePlacements", {
        fromAssetId: assetId,
        toAssetId: secondAssetId,
        placements: [{ pageId, blockId }],
      });
      expect(rejected.statusCode).toBe(409);
      expect(savedWrites).toHaveLength(0);

      // Post-rewrite commit failure path: backup is restored after an error.
      mocks.replaceOwnedMediaPlacements.mockImplementationOnce(
        async (
          _db: unknown,
          input: { readonly onBeforeCommit?: () => Promise<void> },
        ) => {
          await input.onBeforeCommit?.();
          throw new Error("commit failed");
        },
      );
      const failed = await callMedia(app, "replacePlacements", {
        fromAssetId: assetId,
        toAssetId: secondAssetId,
        placements: [{ pageId, blockId }],
      });
      expect(failed.statusCode).toBe(500);
      expect(savedWrites).toHaveLength(2);
      const restored: unknown = JSON.parse(
        new TextDecoder().decode(entries.get(draftKey(ownerId, pageId))?.bytes),
      );
      expect(restored).toMatchObject({
        blocks: [{ data: { assetId } }, { data: { assetId } }],
      });
    });
  });
});
