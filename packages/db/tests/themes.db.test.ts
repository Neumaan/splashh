/**
 * Real Postgres 18 contract for the private theme snapshot model (T08.01,
 * CUS-01): owner-scoped create/replace/list/get/delete, the 50-per-creator
 * quota and 80-character name bound, name uniqueness per creator with
 * explicit Replace semantics, snapshot asset references that acquire before
 * they release, apply-time availability rechecks, and deletion blocked while
 * a snapshot references an asset.
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { limits } from "@saas/config/limits";
import {
  claimOwnedMediaDeletion,
  createThemeSnapshot,
  deleteThemeSnapshot,
  getThemeSnapshot,
  listThemeSnapshots,
  replaceThemeSnapshot,
  schema,
} from "../index";
import { authSchema } from "../auth-schema";
import { testPool, truncatePublicTables } from "../../../tests/setup/db-url";

const pool = testPool();
const db = drizzle(pool, { casing: "snake_case", schema });

const NOW = new Date("2026-12-28T10:00:00.000Z");
const THEME_DOCUMENT = {
  mode: "fixed-light",
  light: { palette: { page: "#fbeee4" } },
  dark: { palette: { page: "#221410" } },
};

async function insertUser(email: string): Promise<string> {
  const [row] = await db
    .insert(authSchema.user)
    .values({ email, name: "Asha" })
    .returning({ id: authSchema.user.id });
  if (row === undefined) {
    throw new Error("Expected inserted user");
  }
  return row.id;
}

async function insertReadyAsset(
  userId: string,
  filename: string,
): Promise<string> {
  const [asset] = await db
    .insert(schema.mediaAssets)
    .values({
      userId,
      filename,
      kind: "image",
      status: "ready",
      contentType: "image/webp",
      byteLength: 1024,
      uploadKey: `uploads/${userId}/${filename}`,
      confirmedAt: NOW,
      readyAt: NOW,
    })
    .returning({ id: schema.mediaAssets.id });
  if (asset === undefined) {
    throw new Error("Expected inserted asset");
  }
  return asset.id;
}

beforeEach(async () => {
  await truncatePublicTables(pool);
});
afterEach(async () => {
  await truncatePublicTables(pool);
});

describe("theme snapshots - private named copies (T08.01)", () => {
  it("creates, lists and reads one snapshot per creator", async () => {
    const userId = await insertUser("asha@example.com");
    const created = await createThemeSnapshot(db, {
      userId,
      name: "Studio warm",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(created.ok).toBe(true);

    const list = await listThemeSnapshots(db, { userId });
    expect(list).toHaveLength(1);
    expect(list[0]?.snapshot.name).toBe("Studio warm");
    expect(list[0]?.snapshot.theme).toStrictEqual(THEME_DOCUMENT);
    expect(list[0]?.assets).toStrictEqual([]);

    const read = await getThemeSnapshot(db, {
      userId,
      themeSnapshotId: list[0]?.snapshot.id ?? "",
    });
    expect(read?.snapshot.name).toBe("Studio warm");
  });

  it("keeps names unique per creator but shared across creators", async () => {
    const asha = await insertUser("asha@example.com");
    const ben = await insertUser("ben@example.com");
    const first = await createThemeSnapshot(db, {
      userId: asha,
      name: "Shared name",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(first.ok).toBe(true);
    const taken = await createThemeSnapshot(db, {
      userId: asha,
      name: "Shared name",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(taken).toStrictEqual({ ok: false, reason: "name_taken" });
    const otherCreator = await createThemeSnapshot(db, {
      userId: ben,
      name: "Shared name",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(otherCreator.ok).toBe(true);
  });

  it("enforces the 50-per-creator quota", async () => {
    const userId = await insertUser("asha@example.com");
    const max = limits.themes.perCreator;
    for (let index = 0; index < max; index += 1) {
      const created = await createThemeSnapshot(db, {
        userId,
        name: `Theme ${index + 1}`,
        theme: THEME_DOCUMENT,
        assetIds: [],
        now: NOW,
      });
      expect(created.ok, `snapshot ${index + 1}`).toBe(true);
    }
    const over = await createThemeSnapshot(db, {
      userId,
      name: "Theme 51",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(over).toStrictEqual({ ok: false, reason: "quota_exceeded" });
  });

  it("enforces the 80-character name bound at the database", async () => {
    const userId = await insertUser("asha@example.com");
    await expect(
      db.insert(schema.themeSnapshots).values({
        userId,
        name: "x".repeat(limits.themes.nameMaxChars + 1),
        theme: THEME_DOCUMENT,
      }),
    ).rejects.toThrow();
  });

  it("replaces an owned snapshot, keeping one row and freeing the old name", async () => {
    const asha = await insertUser("asha@example.com");
    const created = await createThemeSnapshot(db, {
      userId: asha,
      name: "Draft look",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    if (!created.ok) {
      throw new Error("Expected create to succeed");
    }
    const replaced = await replaceThemeSnapshot(db, {
      userId: asha,
      themeSnapshotId: created.snapshot.id,
      name: "Published look",
      theme: { ...THEME_DOCUMENT, mode: "fixed-dark" },
      assetIds: [],
      now: NOW,
    });
    expect(replaced.ok).toBe(true);
    const list = await listThemeSnapshots(db, { userId: asha });
    expect(list).toHaveLength(1);
    expect(list[0]?.snapshot.name).toBe("Published look");
    expect(list[0]?.snapshot.theme).toStrictEqual({
      ...THEME_DOCUMENT,
      mode: "fixed-dark",
    });
    const reused = await createThemeSnapshot(db, {
      userId: asha,
      name: "Draft look",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    expect(reused.ok).toBe(true);
  });

  it("refuses to touch another creator's snapshot", async () => {
    const asha = await insertUser("asha@example.com");
    const ben = await insertUser("ben@example.com");
    const created = await createThemeSnapshot(db, {
      userId: asha,
      name: "Asha only",
      theme: THEME_DOCUMENT,
      assetIds: [],
      now: NOW,
    });
    if (!created.ok) {
      throw new Error("Expected create to succeed");
    }
    expect(
      await replaceThemeSnapshot(db, {
        userId: ben,
        themeSnapshotId: created.snapshot.id,
        name: "Hijack",
        theme: THEME_DOCUMENT,
        assetIds: [],
        now: NOW,
      }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
    expect(
      await deleteThemeSnapshot(db, {
        userId: ben,
        themeSnapshotId: created.snapshot.id,
      }),
    ).toStrictEqual({ ok: false, reason: "not_found" });
    expect(
      await getThemeSnapshot(db, {
        userId: ben,
        themeSnapshotId: created.snapshot.id,
      }),
    ).toBeUndefined();
    expect(await listThemeSnapshots(db, { userId: ben })).toStrictEqual([]);
  });

  it("deleting a snapshot releases its own references only", async () => {
    const asha = await insertUser("asha@example.com");
    const assetId = await insertReadyAsset(asha, "backdrop.webp");
    const created = await createThemeSnapshot(db, {
      userId: asha,
      name: "With backdrop",
      theme: THEME_DOCUMENT,
      assetIds: [assetId],
      now: NOW,
    });
    if (!created.ok) {
      throw new Error("Expected create to succeed");
    }
    const references = await db
      .select({ assetId: schema.themeAssetReferences.assetId })
      .from(schema.themeAssetReferences);
    expect(references).toStrictEqual([{ assetId }]);

    const deleted = await deleteThemeSnapshot(db, {
      userId: asha,
      themeSnapshotId: created.snapshot.id,
    });
    expect(deleted).toStrictEqual({ ok: true });
    const remaining = await db
      .select({ assetId: schema.themeAssetReferences.assetId })
      .from(schema.themeAssetReferences);
    expect(remaining).toStrictEqual([]);
  });
});

describe("theme snapshots - asset reference semantics (T08.01)", () => {
  it("acquires new references before releasing old ones on replace", async () => {
    const userId = await insertUser("asha@example.com");
    const firstAsset = await insertReadyAsset(userId, "first.webp");
    const secondAsset = await insertReadyAsset(userId, "second.webp");
    const created = await createThemeSnapshot(db, {
      userId,
      name: "Switching",
      theme: THEME_DOCUMENT,
      assetIds: [firstAsset],
      now: NOW,
    });
    if (!created.ok) {
      throw new Error("Expected create to succeed");
    }
    const replaced = await replaceThemeSnapshot(db, {
      userId: userId,
      themeSnapshotId: created.snapshot.id,
      name: "Switching",
      theme: THEME_DOCUMENT,
      assetIds: [secondAsset],
      now: NOW,
    });
    expect(replaced.ok).toBe(true);
    const references = await db
      .select({ assetId: schema.themeAssetReferences.assetId })
      .from(schema.themeAssetReferences);
    expect(references).toStrictEqual([{ assetId: secondAsset }]);
  });

  it("refuses an unready, foreign or deletion-claimed asset", async () => {
    const asha = await insertUser("asha@example.com");
    const ben = await insertUser("ben@example.com");
    const benAsset = await insertReadyAsset(ben, "ben.webp");
    expect(
      await createThemeSnapshot(db, {
        userId: asha,
        name: "Foreign asset",
        theme: THEME_DOCUMENT,
        assetIds: [benAsset],
        now: NOW,
      }),
    ).toStrictEqual({
      ok: false,
      reason: "asset_not_found",
      assetId: benAsset,
    });

    const [processing] = await db
      .insert(schema.mediaAssets)
      .values({
        userId: asha,
        filename: "processing.webp",
        kind: "image",
        status: "processing",
        contentType: "image/webp",
        byteLength: 512,
        uploadKey: "uploads/processing",
      })
      .returning({ id: schema.mediaAssets.id });
    if (processing === undefined) {
      throw new Error("Expected processing asset");
    }
    expect(
      await createThemeSnapshot(db, {
        userId: asha,
        name: "Unready asset",
        theme: THEME_DOCUMENT,
        assetIds: [processing.id],
        now: NOW,
      }),
    ).toStrictEqual({
      ok: false,
      reason: "asset_not_ready",
      assetId: processing.id,
    });

    const claimedAsset = await insertReadyAsset(asha, "claimed.webp");
    const claim = await claimOwnedMediaDeletion(db, {
      userId: asha,
      assetId: claimedAsset,
      now: NOW,
    });
    expect(claim.ok).toBe(true);
    expect(
      await createThemeSnapshot(db, {
        userId: asha,
        name: "Claimed asset",
        theme: THEME_DOCUMENT,
        assetIds: [claimedAsset],
        now: NOW,
      }),
    ).toStrictEqual({
      ok: false,
      reason: "asset_deletion_claimed",
      assetId: claimedAsset,
    });
  });

  it("blocks asset deletion while a snapshot references it", async () => {
    const userId = await insertUser("asha@example.com");
    const assetId = await insertReadyAsset(userId, "backdrop.webp");
    const created = await createThemeSnapshot(db, {
      userId,
      name: "Referencing",
      theme: THEME_DOCUMENT,
      assetIds: [assetId],
      now: NOW,
    });
    expect(created.ok).toBe(true);
    expect(
      await claimOwnedMediaDeletion(db, { userId, assetId, now: NOW }),
    ).toStrictEqual({ ok: false, reason: "referenced" });
  });

  it("reports apply-time availability from current asset status", async () => {
    const userId = await insertUser("asha@example.com");
    const assetId = await insertReadyAsset(userId, "backdrop.webp");
    const created = await createThemeSnapshot(db, {
      userId,
      name: "Availability",
      theme: THEME_DOCUMENT,
      assetIds: [assetId],
      now: NOW,
    });
    expect(created.ok).toBe(true);
    let list = await listThemeSnapshots(db, { userId });
    expect(list[0]?.assets).toStrictEqual([{ assetId, ready: true }]);

    await db
      .update(schema.mediaAssets)
      .set({ status: "processing" })
      .where(eq(schema.mediaAssets.id, assetId));
    list = await listThemeSnapshots(db, { userId });
    expect(list[0]?.assets).toStrictEqual([{ assetId, ready: false }]);
  });

  it("cascades snapshot deletion with the owner's account rows", async () => {
    const userId = await insertUser("asha@example.com");
    const assetId = await insertReadyAsset(userId, "backdrop.webp");
    const created = await createThemeSnapshot(db, {
      userId,
      name: "Cascade",
      theme: THEME_DOCUMENT,
      assetIds: [assetId],
      now: NOW,
    });
    expect(created.ok).toBe(true);
    await db.delete(authSchema.user).where(eq(authSchema.user.id, userId));
    const remaining = await db
      .select({ id: schema.themeSnapshots.id })
      .from(schema.themeSnapshots);
    expect(remaining).toStrictEqual([]);
    const references = await db
      .select({ id: schema.themeAssetReferences.id })
      .from(schema.themeAssetReferences);
    expect(references).toStrictEqual([]);
  });
});
