import { describe, expect, it, vi } from "vitest";

import {
  createDraftBackupStorage,
  draftBackupStorageFromEnv,
  draftKey,
} from "../../src/storage/r2-drafts";

/**
 * Behaviours under test — private-R2 draft backup semantics (D231, T06.04):
 *
 * - Unconfigured R2 reports `not-configured` explicitly, never a silent save.
 * - The first save guards with `If-None-Match: "*"`; a save with a base etag
 *   guards with `If-Match`.
 * - A refused precondition (HTTP 412) is a `conflict`.
 * - An ambiguous transport result is verified by an exact-bytes read-back:
 *   matching bytes confirm the revision (`verified: true`), anything else is
 *   `ambiguous`.
 * - A read is present, absent, read-failed or not-configured; a failed read
 *   never looks like an absent draft.
 * - A delete removes the owner-and-page key, or reports not-configured and
 *   failed outcomes explicitly (T06.02 permanent page deletion).
 */

const OWNER = "owner-1";
const PAGE = "page-1";
const BODY = new TextEncoder().encode(
  '{"schemaVersion":1,"profile":{"displayName":"Asha"}}',
);

describe("draftKey", () => {
  it("namespaces one JSON object per owner and page", () => {
    expect(draftKey(OWNER, PAGE)).toBe("drafts/owner-1/page-1.json");
  });
});

describe("saveDraftBackup — configuration", () => {
  it("reports not-configured when the drafts bucket is absent", async () => {
    const storage = createDraftBackupStorage({});
    await expect(
      storage.saveDraftBackup({ ownerId: OWNER, pageId: PAGE, body: BODY }),
    ).resolves.toStrictEqual({ ok: false, reason: "not-configured" });
    await expect(
      storage.readDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "not-configured" });
  });

  it("reports not-configured when credentials are missing", async () => {
    const storage = draftBackupStorageFromEnv({
      R2_DRAFTS_BUCKET: "splashh-drafts",
    });
    await expect(
      storage.saveDraftBackup({ ownerId: OWNER, pageId: PAGE, body: BODY }),
    ).resolves.toStrictEqual({ ok: false, reason: "not-configured" });
  });
});

describe("saveDraftBackup — conditional writes (D231)", () => {
  it("guards the first save with If-None-Match and returns the etag", async () => {
    const putObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "written", etag: "etag-1" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional,
        getObjectConditional: vi.fn(),
        deleteObject: vi.fn(),
      },
    );

    const result = await storage.saveDraftBackup({
      ownerId: OWNER,
      pageId: PAGE,
      body: BODY,
    });
    expect(result).toStrictEqual({ ok: true, etag: "etag-1", verified: false });
    expect(putObjectConditional).toHaveBeenCalledWith({
      bucket: "splashh-drafts",
      key: "drafts/owner-1/page-1.json",
      body: BODY,
      contentType: "application/json",
      ifNoneMatch: "*",
    });
  });

  it("guards later saves with If-Match on the base etag", async () => {
    const putObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "written", etag: "etag-2" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional,
        getObjectConditional: vi.fn(),
        deleteObject: vi.fn(),
      },
    );

    const result = await storage.saveDraftBackup({
      ownerId: OWNER,
      pageId: PAGE,
      body: BODY,
      baseEtag: "etag-1",
    });
    expect(result).toStrictEqual({ ok: true, etag: "etag-2", verified: false });
    expect(putObjectConditional).toHaveBeenCalledWith({
      bucket: "splashh-drafts",
      key: "drafts/owner-1/page-1.json",
      body: BODY,
      contentType: "application/json",
      ifMatch: "etag-1",
    });
  });

  it("maps a refused precondition to a conflict", async () => {
    const putObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "precondition-failed" });
    const getObjectConditional = vi.fn();
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      { putObjectConditional, getObjectConditional, deleteObject: vi.fn() },
    );

    await expect(
      storage.saveDraftBackup({
        ownerId: OWNER,
        pageId: PAGE,
        body: BODY,
        baseEtag: "etag-stale",
      }),
    ).resolves.toStrictEqual({ ok: false, reason: "conflict" });
    expect(getObjectConditional).not.toHaveBeenCalled();
  });

  it("verifies an ambiguous write by exact-bytes read-back", async () => {
    const putObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "transport-failed" });
    const getObjectConditional = vi.fn().mockResolvedValue({
      status: "present",
      bytes: BODY,
      etag: "etag-readback",
    });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      { putObjectConditional, getObjectConditional, deleteObject: vi.fn() },
    );

    const result = await storage.saveDraftBackup({
      ownerId: OWNER,
      pageId: PAGE,
      body: BODY,
    });
    expect(result).toStrictEqual({
      ok: true,
      etag: "etag-readback",
      verified: true,
    });
    expect(getObjectConditional).toHaveBeenCalledWith({
      bucket: "splashh-drafts",
      key: "drafts/owner-1/page-1.json",
    });
  });

  it("reports ambiguous when the read-back differs or fails", async () => {
    const differingRead = vi.fn().mockResolvedValue({
      status: "present",
      bytes: new Uint8Array([1, 2, 3]),
      etag: "etag-other",
    });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi
          .fn()
          .mockResolvedValue({ status: "transport-failed" }),
        getObjectConditional: differingRead,
        deleteObject: vi.fn(),
      },
    );
    await expect(
      storage.saveDraftBackup({ ownerId: OWNER, pageId: PAGE, body: BODY }),
    ).resolves.toStrictEqual({ ok: false, reason: "ambiguous" });

    const absentRead = vi.fn().mockResolvedValue({ status: "absent" });
    const storageAbsent = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi
          .fn()
          .mockResolvedValue({ status: "transport-failed" }),
        getObjectConditional: absentRead,
        deleteObject: vi.fn(),
      },
    );
    await expect(
      storageAbsent.saveDraftBackup({
        ownerId: OWNER,
        pageId: PAGE,
        body: BODY,
      }),
    ).resolves.toStrictEqual({ ok: false, reason: "ambiguous" });

    const failedRead = vi
      .fn()
      .mockResolvedValue({ status: "transport-failed" });
    const storageFailed = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi
          .fn()
          .mockResolvedValue({ status: "transport-failed" }),
        getObjectConditional: failedRead,
        deleteObject: vi.fn(),
      },
    );
    await expect(
      storageFailed.saveDraftBackup({
        ownerId: OWNER,
        pageId: PAGE,
        body: BODY,
      }),
    ).resolves.toStrictEqual({ ok: false, reason: "ambiguous" });
  });
});

describe("readDraftBackup", () => {
  it("returns bytes and etag when present", async () => {
    const getObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "present", bytes: BODY, etag: "etag-1" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi.fn(),
        getObjectConditional,
        deleteObject: vi.fn(),
      },
    );

    await expect(
      storage.readDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({
      status: "present",
      bytes: BODY,
      etag: "etag-1",
    });
  });

  it("returns absent when no backup exists", async () => {
    const getObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "absent" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi.fn(),
        getObjectConditional,
        deleteObject: vi.fn(),
      },
    );

    await expect(
      storage.readDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "absent" });
  });

  it("distinguishes a failed read from an absent draft", async () => {
    const getObjectConditional = vi
      .fn()
      .mockResolvedValue({ status: "transport-failed" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi.fn(),
        getObjectConditional,
        deleteObject: vi.fn(),
      },
    );

    await expect(
      storage.readDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "read-failed" });
  });
});

describe("deleteDraftBackup", () => {
  it("deletes the owner-and-page key from the drafts bucket", async () => {
    const deleteObject = vi.fn().mockResolvedValue({ status: "deleted" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi.fn(),
        getObjectConditional: vi.fn(),
        deleteObject,
      },
    );

    await expect(
      storage.deleteDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "deleted" });
    expect(deleteObject).toHaveBeenCalledWith({
      bucket: "splashh-drafts",
      key: "drafts/owner-1/page-1.json",
    });
  });

  it("reports not-configured when the drafts bucket is absent", async () => {
    const storage = createDraftBackupStorage({});
    await expect(
      storage.deleteDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "not-configured" });
  });

  it("reports failed when the transport fails", async () => {
    const deleteObject = vi
      .fn()
      .mockResolvedValue({ status: "transport-failed" });
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "splashh-drafts" },
      {
        putObjectConditional: vi.fn(),
        getObjectConditional: vi.fn(),
        deleteObject,
      },
    );

    await expect(
      storage.deleteDraftBackup({ ownerId: OWNER, pageId: PAGE }),
    ).resolves.toStrictEqual({ status: "failed" });
  });
});
