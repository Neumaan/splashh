import { describe, expect, it, vi } from "vitest";

import {
  restoreDraftBackups,
  rewriteDraftBackupsForReplacement,
  rewriteImageBlocks,
} from "../../src/media/draft-replacement";
import type { AuthenticatedSession, RpcDeps } from "../../src/rpc/context";
import {
  createDraftBackupStorage,
  draftKey,
  type DraftBackupStorage,
} from "../../src/storage/r2-drafts";
import type { R2ConditionalPort } from "../../src/storage/r2-client";

/**
 * Draft replacement rewrite behavior (T06.11, D238):
 * - Only the selected image blocks still pointing at the source asset change;
 *   every other block and placement field stays untouched.
 * - Conditional writes use the read etag, so a concurrent draft edit conflicts
 *   rather than being overwritten.
 * - A failure on a later page restores the earlier page's original bytes.
 * - Missing/absent/unconfigured backups are skipped; a failed read throws.
 */

const OWNER_ID = "01950000-0000-7000-8000-000000000001";
const PAGE_1 = "01950000-0000-7000-8000-000000000011";
const PAGE_2 = "01950000-0000-7000-8000-000000000012";
const BLOCK_1 = "01950000-0000-7000-8000-000000000101";
const BLOCK_2 = "01950000-0000-7000-8000-000000000102";
const BLOCK_3 = "01950000-0000-7000-8000-000000000103";
const FROM_ASSET = "01950000-0000-7000-8000-000000000201";
const TO_ASSET = "01950000-0000-7000-8000-000000000202";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeDocument(document: unknown): Uint8Array {
  return encoder.encode(JSON.stringify(document));
}

function decodeDocument(bytes: Uint8Array): unknown {
  return JSON.parse(decoder.decode(bytes)) as unknown;
}

interface DraftStoreDoubles {
  readonly storage: DraftBackupStorage;
  readonly put: ReturnType<typeof vi.fn>;
  readonly get: ReturnType<typeof vi.fn>;
  readonly writes: { body: Uint8Array }[];
}

function makeDraftStore(
  entries: Readonly<Record<string, { bytes: Uint8Array; etag: string }>>,
): DraftStoreDoubles {
  const store = new Map(Object.entries(entries));
  const writes: { body: Uint8Array }[] = [];
  let sequence = 0;
  const put = vi.fn(
    (input: {
      key: string;
      body: Uint8Array;
      ifMatch?: string | undefined;
    }) => {
      const current = store.get(input.key);
      if (input.ifMatch !== undefined && current?.etag !== input.ifMatch) {
        return Promise.resolve({ status: "precondition-failed" as const });
      }
      sequence += 1;
      const etag = `etag-${String(sequence)}`;
      store.set(input.key, { bytes: input.body, etag });
      writes.push({ body: input.body });
      return Promise.resolve({ status: "written" as const, etag });
    },
  );
  const get = vi.fn((input: { key: string }) => {
    const current = store.get(input.key);
    return Promise.resolve(
      current === undefined
        ? { status: "absent" as const }
        : {
            status: "present" as const,
            bytes: current.bytes,
            etag: current.etag,
          },
    );
  });
  const port: R2ConditionalPort = {
    putObjectConditional: put,
    getObjectConditional: get,
    deleteObject: vi.fn().mockResolvedValue({ status: "deleted" }),
  };
  return {
    storage: createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      port,
    ),
    put,
    get,
    writes,
  };
}

function fakeDeps(storage: DraftBackupStorage): RpcDeps {
  // Only the draft storage and logger are read by the rewrite seam.
  return {
    version: "1.0.0",
    commit: "abc1234",
    nowMs: () => 0,
    draftBackupStorage: storage,
    logger: { info: vi.fn(), warn: vi.fn() },
  };
}

function fakeCtx(): AuthenticatedSession {
  // Only `state.id` is read by the rewrite seam.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return { state: { id: OWNER_ID } } as unknown as AuthenticatedSession;
}

describe("rewriteImageBlocks", () => {
  it("rewrites only selected draft image blocks that point at the source asset", () => {
    const document = {
      schemaVersion: 1,
      blocks: [
        {
          id: BLOCK_1,
          type: "image",
          data: { assetId: FROM_ASSET, alt: "Hero", role: "meaningful" },
        },
        {
          id: BLOCK_2,
          type: "image",
          data: { assetId: FROM_ASSET, alt: "Keep", role: "meaningful" },
        },
        {
          id: BLOCK_3,
          type: "section",
          children: [
            {
              id: "01950000-0000-7000-8000-000000000104",
              type: "image",
              data: { assetId: FROM_ASSET, alt: "Nested" },
            },
            {
              id: "01950000-0000-7000-8000-000000000105",
              type: "image",
              data: { assetId: "01950000-0000-7000-8000-000000000299" },
            },
          ],
        },
      ],
    };

    const matched = rewriteImageBlocks(
      document,
      new Set([BLOCK_1]),
      FROM_ASSET,
      TO_ASSET,
    );

    expect(matched).toBe(1);
    expect(document.blocks[0]).toMatchObject({
      data: { assetId: TO_ASSET, alt: "Hero" },
    });
    expect(document.blocks[1]).toMatchObject({
      data: { assetId: FROM_ASSET },
    });
    expect(document.blocks[2]).toMatchObject({
      children: [
        { data: { assetId: FROM_ASSET } },
        { data: { assetId: "01950000-0000-7000-8000-000000000299" } },
      ],
    });
  });

  it("returns 0 for non-objects and documents without blocks", () => {
    expect(
      rewriteImageBlocks(null, new Set([BLOCK_1]), FROM_ASSET, TO_ASSET),
    ).toBe(0);
    expect(
      rewriteImageBlocks({}, new Set([BLOCK_1]), FROM_ASSET, TO_ASSET),
    ).toBe(0);
  });
});

describe("rewriteDraftBackupsForReplacement", () => {
  it("rewrites matching pages with conditional writes and returns saved backups", async () => {
    const document = {
      schemaVersion: 1,
      blocks: [
        {
          id: BLOCK_1,
          type: "image",
          data: { assetId: FROM_ASSET, alt: "Cover" },
        },
      ],
    };
    const originalBytes = encodeDocument(document);
    const { storage, put, writes } = makeDraftStore({
      [draftKey(OWNER_ID, PAGE_1)]: { bytes: originalBytes, etag: "etag-old" },
    });

    const saved = await rewriteDraftBackupsForReplacement(
      fakeDeps(storage),
      fakeCtx(),
      {
        fromAssetId: FROM_ASSET,
        toAssetId: TO_ASSET,
        placements: [
          { pageId: PAGE_1, blockId: BLOCK_1 },
          { pageId: PAGE_1, blockId: BLOCK_1 },
        ],
      },
    );

    expect(saved).toHaveLength(1);
    expect(saved[0]?.pageId).toBe(PAGE_1);
    expect(saved[0]?.originalBytes).toBe(originalBytes);
    expect(saved[0]?.newEtag).toBe("etag-1");
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]?.[0]).toMatchObject({
      bucket: "test-drafts",
      key: draftKey(OWNER_ID, PAGE_1),
      ifMatch: "etag-old",
    });
    const [write] = writes;
    if (write === undefined) {
      throw new Error("expected a rewritten draft write");
    }
    expect(decodeDocument(write.body)).toStrictEqual({
      schemaVersion: 1,
      blocks: [
        {
          id: BLOCK_1,
          type: "image",
          data: { assetId: TO_ASSET, alt: "Cover" },
        },
      ],
    });
  });

  it("skips absent backups and pages whose selected blocks do not match", async () => {
    const { storage, put } = makeDraftStore({});
    const saved = await rewriteDraftBackupsForReplacement(
      fakeDeps(storage),
      fakeCtx(),
      {
        fromAssetId: FROM_ASSET,
        toAssetId: TO_ASSET,
        placements: [{ pageId: PAGE_1, blockId: BLOCK_1 }],
      },
    );
    expect(saved).toStrictEqual([]);
    expect(put).not.toHaveBeenCalled();
  });

  it("returns early when no draft backup storage is configured", async () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const deps = { version: "1", commit: "c", nowMs: () => 0 } as RpcDeps;
    await expect(
      rewriteDraftBackupsForReplacement(deps, fakeCtx(), {
        fromAssetId: FROM_ASSET,
        toAssetId: TO_ASSET,
        placements: [{ pageId: PAGE_1, blockId: BLOCK_1 }],
      }),
    ).resolves.toStrictEqual([]);
  });

  it("restores earlier pages when a later page conflicts", async () => {
    const pageOneBytes = encodeDocument({
      blocks: [
        {
          id: BLOCK_1,
          type: "image",
          data: { assetId: FROM_ASSET, alt: "One" },
        },
      ],
    });
    const pageTwoBytes = encodeDocument({
      blocks: [
        {
          id: BLOCK_2,
          type: "image",
          data: { assetId: FROM_ASSET, alt: "Two" },
        },
      ],
    });
    const store = new Map<string, { bytes: Uint8Array; etag: string }>([
      [draftKey(OWNER_ID, PAGE_1), { bytes: pageOneBytes, etag: "etag-p1" }],
      [draftKey(OWNER_ID, PAGE_2), { bytes: pageTwoBytes, etag: "etag-p2" }],
    ]);
    const calls: string[] = [];
    const port: R2ConditionalPort = {
      putObjectConditional: (input) => {
        calls.push(input.key);
        if (input.key === draftKey(OWNER_ID, PAGE_2)) {
          return Promise.resolve({ status: "precondition-failed" });
        }
        return Promise.resolve({ status: "written", etag: "etag-new" });
      },
      getObjectConditional: (input) => {
        const current = store.get(input.key);
        return Promise.resolve(
          current === undefined
            ? { status: "absent" }
            : { status: "present", ...current },
        );
      },
      deleteObject: () => Promise.resolve({ status: "deleted" }),
    };
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      port,
    );

    await expect(
      rewriteDraftBackupsForReplacement(fakeDeps(storage), fakeCtx(), {
        fromAssetId: FROM_ASSET,
        toAssetId: TO_ASSET,
        placements: [
          { pageId: PAGE_1, blockId: BLOCK_1 },
          { pageId: PAGE_2, blockId: BLOCK_2 },
        ],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(calls).toStrictEqual([
      draftKey(OWNER_ID, PAGE_1),
      draftKey(OWNER_ID, PAGE_2),
      draftKey(OWNER_ID, PAGE_1),
    ]);
  });

  it("maps an unreadable backup to UPSTREAM_UNAVAILABLE", async () => {
    const port: R2ConditionalPort = {
      putObjectConditional: vi.fn(),
      getObjectConditional: vi
        .fn()
        .mockResolvedValue({ status: "transport-failed" }),
      deleteObject: vi.fn(),
    };
    const storage = createDraftBackupStorage(
      { R2_DRAFTS_BUCKET: "test-drafts" },
      port,
    );
    await expect(
      rewriteDraftBackupsForReplacement(fakeDeps(storage), fakeCtx(), {
        fromAssetId: FROM_ASSET,
        toAssetId: TO_ASSET,
        placements: [{ pageId: PAGE_1, blockId: BLOCK_1 }],
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  });
});

describe("restoreDraftBackups", () => {
  it("restores original bytes with the new etag and warns when restore fails", async () => {
    const original = encodeDocument({ blocks: [] });
    const storage: DraftBackupStorage = {
      saveDraftBackup: vi.fn().mockResolvedValue({
        ok: false,
        reason: "conflict",
      }),
      readDraftBackup: vi.fn(),
      deleteDraftBackup: vi.fn(),
    };
    const warn = vi.fn();
    const deps: RpcDeps = {
      version: "1.0.0",
      commit: "abc1234",
      nowMs: () => 0,
      draftBackupStorage: storage,
      logger: { info: vi.fn(), warn },
    };
    await restoreDraftBackups(deps, fakeCtx(), [
      { pageId: PAGE_1, originalBytes: original, newEtag: "etag-new" },
    ]);
    expect(storage.saveDraftBackup).toHaveBeenCalledWith({
      ownerId: OWNER_ID,
      pageId: PAGE_1,
      body: original,
      baseEtag: "etag-new",
    });
    expect(warn).toHaveBeenCalledWith({
      event: "media.replacement_backup_restore_failed",
      pageId: PAGE_1,
    });
  });
});
