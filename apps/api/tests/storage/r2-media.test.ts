import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createMediaStorage,
  mediaOriginalKey,
  mediaUploadKey,
  mediaVariantKey,
  type MediaObjectPort,
} from "../../src/storage/r2-media";

/**
 * Private R2 media adapter behavior (T06.11, D228/D238/D239):
 * - Keys are owner- and asset-scoped under `media/{owner}/{asset}/...`.
 * - Missing R2_MEDIA_BUCKET returns explicit `not-configured` for every call.
 * - Configured adapter delegates signing and object I/O to the object port
 *   using configured TTLs and reports failures explicitly.
 */

function makeFakePort(overrides?: Partial<MediaObjectPort>): MediaObjectPort {
  return {
    signPut: vi.fn().mockResolvedValue("https://r2.test/put"),
    signGet: vi.fn().mockResolvedValue("https://r2.test/get"),
    getBytes: vi.fn().mockResolvedValue({
      status: "present",
      bytes: new Uint8Array([1, 2, 3]),
    }),
    putBytes: vi.fn().mockResolvedValue({ status: "stored" }),
    deleteBytes: vi.fn().mockResolvedValue({ status: "deleted" }),
    ...overrides,
  };
}

describe("media key builders", () => {
  it("scopes upload, original and variant keys to owner and asset", () => {
    expect(mediaUploadKey("owner-1", "asset-1")).toBe(
      "media/owner-1/asset-1/upload",
    );
    expect(mediaOriginalKey("owner-1", "asset-1")).toBe(
      "media/owner-1/asset-1/original",
    );
    expect(mediaVariantKey("owner-1", "asset-1", 640)).toBe(
      "media/owner-1/asset-1/w-640.webp",
    );
  });
});

describe("createMediaStorage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-01T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports not-configured for all operations when R2_MEDIA_BUCKET is absent", async () => {
    const storage = createMediaStorage({});
    expect(storage.isConfigured()).toBe(false);
    await expect(
      storage.createUploadAccess({
        ownerId: "owner-1",
        assetId: "asset-1",
        contentType: "image/png",
      }),
    ).resolves.toStrictEqual({ status: "not-configured" });
    await expect(storage.readObject("k")).resolves.toStrictEqual({
      status: "not-configured",
    });
    await expect(
      storage.putObject({
        key: "k",
        bytes: new Uint8Array([1]),
        contentType: "image/webp",
      }),
    ).resolves.toStrictEqual({ status: "not-configured" });
    await expect(storage.deleteObject("k")).resolves.toStrictEqual({
      status: "not-configured",
    });
    await expect(
      storage.createPreviewAccess({ key: "k" }),
    ).resolves.toStrictEqual({ status: "not-configured" });
  });

  it("signs upload and preview URLs with the configured bucket and 300s TTL", async () => {
    const port = makeFakePort();
    const storage = createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }, port);
    expect(storage.isConfigured()).toBe(true);

    const upload = await storage.createUploadAccess({
      ownerId: "owner-1",
      assetId: "asset-1",
      contentType: "image/webp",
    });
    expect(upload).toStrictEqual({
      status: "ok",
      value: {
        uploadKey: "media/owner-1/asset-1/upload",
        uploadUrl: "https://r2.test/put",
        uploadHeaders: { "content-type": "image/webp" },
        expiresAt: new Date("2026-04-01T12:05:00.000Z"),
      },
    });
    expect(port.signPut).toHaveBeenCalledWith({
      bucket: "media-priv",
      key: "media/owner-1/asset-1/upload",
      contentType: "image/webp",
      expiresInSeconds: 300,
    });

    const preview = await storage.createPreviewAccess({
      key: "media/owner-1/asset-1/w-640.webp",
    });
    expect(preview).toStrictEqual({
      status: "ok",
      value: {
        url: "https://r2.test/get",
        expiresAt: new Date("2026-04-01T12:05:00.000Z"),
      },
    });
  });

  it("returns failed when signing throws", async () => {
    const port = makeFakePort({
      signPut: vi.fn().mockRejectedValue(new Error("boom")),
      signGet: vi.fn().mockRejectedValue(new Error("boom")),
    });
    const storage = createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }, port);
    await expect(
      storage.createUploadAccess({
        ownerId: "owner-1",
        assetId: "asset-1",
        contentType: "image/png",
      }),
    ).resolves.toStrictEqual({ status: "failed" });
    await expect(
      storage.createPreviewAccess({ key: "k" }),
    ).resolves.toStrictEqual({ status: "failed" });
  });

  it("delegates private object reads, writes and deletes to the configured bucket", async () => {
    const port = makeFakePort();
    const storage = createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }, port);
    const bytes = new Uint8Array([9, 8, 7]);

    await expect(
      storage.readObject("media/o/a/original"),
    ).resolves.toStrictEqual({
      status: "present",
      bytes: new Uint8Array([1, 2, 3]),
    });
    expect(port.getBytes).toHaveBeenCalledWith({
      bucket: "media-priv",
      key: "media/o/a/original",
    });

    await expect(
      storage.putObject({
        key: "media/o/a/w-320.webp",
        bytes,
        contentType: "image/webp",
      }),
    ).resolves.toStrictEqual({ status: "stored" });
    expect(port.putBytes).toHaveBeenCalledWith({
      bucket: "media-priv",
      key: "media/o/a/w-320.webp",
      bytes,
      contentType: "image/webp",
    });

    await expect(
      storage.deleteObject("media/o/a/upload"),
    ).resolves.toStrictEqual({ status: "deleted" });
    expect(port.deleteBytes).toHaveBeenCalledWith({
      bucket: "media-priv",
      key: "media/o/a/upload",
    });
  });

  it("passes through absent and failed object outcomes without masking them", async () => {
    const port = makeFakePort({
      getBytes: vi.fn().mockResolvedValue({ status: "absent" }),
      putBytes: vi.fn().mockResolvedValue({ status: "failed" }),
      deleteBytes: vi.fn().mockResolvedValue({ status: "failed" }),
    });
    const storage = createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }, port);
    await expect(storage.readObject("missing")).resolves.toStrictEqual({
      status: "absent",
    });
    await expect(
      storage.putObject({
        key: "k",
        bytes: new Uint8Array([1]),
        contentType: "image/webp",
      }),
    ).resolves.toStrictEqual({ status: "failed" });
    await expect(storage.deleteObject("k")).resolves.toStrictEqual({
      status: "failed",
    });
  });

  it("maps thrown object-port errors to explicit failed outcomes", async () => {
    const port = makeFakePort({
      getBytes: vi.fn().mockRejectedValue(new Error("network down")),
      putBytes: vi.fn().mockRejectedValue(new Error("network down")),
      deleteBytes: vi.fn().mockRejectedValue(new Error("network down")),
    });
    const storage = createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }, port);
    await expect(storage.readObject("k")).resolves.toStrictEqual({
      status: "failed",
    });
    await expect(
      storage.putObject({
        key: "k",
        bytes: new Uint8Array([1]),
        contentType: "image/webp",
      }),
    ).resolves.toStrictEqual({ status: "failed" });
    await expect(storage.deleteObject("k")).resolves.toStrictEqual({
      status: "failed",
    });
  });

  it("requires credentials unless a port is injected", () => {
    expect(
      createMediaStorage({ R2_MEDIA_BUCKET: "media-priv" }).isConfigured(),
    ).toBe(false);
    expect(
      createMediaStorage(
        { R2_MEDIA_BUCKET: "media-priv" },
        makeFakePort(),
      ).isConfigured(),
    ).toBe(true);
  });
});
