import { limits } from "@saas/config/limits";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { ownedBy } from "./owned-by";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type ThemeSnapshotRecord = typeof schema.themeSnapshots.$inferSelect;

export type ThemeSnapshotAsset = {
  readonly assetId: string;
  /** Whether the referenced asset is ready to apply right now (T08.01). */
  readonly ready: boolean;
};

export interface ThemeSnapshotListItem {
  readonly snapshot: ThemeSnapshotRecord;
  readonly assets: readonly ThemeSnapshotAsset[];
}

/** An asset a snapshot cannot reference: missing, not ready or claimed. */
export type ThemeAssetFailure = {
  readonly ok: false;
  readonly reason:
    "asset_not_found" | "asset_not_ready" | "asset_deletion_claimed";
  readonly assetId: string;
};

export type ThemeAssetCheckOutcome = ThemeAssetFailure | { readonly ok: true };

export type SaveThemeSnapshotOutcome =
  | {
      readonly ok: true;
      readonly snapshot: ThemeSnapshotRecord;
    }
  | {
      readonly ok: false;
      readonly reason: "name_taken" | "quota_exceeded";
    }
  | ThemeAssetFailure;

export type ReplaceThemeSnapshotOutcome =
  | {
      readonly ok: true;
      readonly snapshot: ThemeSnapshotRecord;
    }
  | {
      readonly ok: false;
      readonly reason: "not_found" | "name_taken";
    }
  | ThemeAssetFailure;

export type DeleteThemeSnapshotOutcome =
  { readonly ok: true } | { readonly ok: false; readonly reason: "not_found" };

async function lockOwner(tx: DbTransaction, userId: string): Promise<void> {
  await tx
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .for("update");
}

async function countOwnedThemeSnapshots(
  tx: DbTransaction,
  userId: string,
): Promise<number> {
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.themeSnapshots)
    .where(ownedBy(schema.themeSnapshots, userId));
  return row?.count ?? 0;
}

/**
 * Locks each referenced asset row and rechecks ownership, readiness and
 * deletion claims (D238/D239): a snapshot may only reference ready, unclaimed
 * assets the creator owns. Taking the same locks as deletion claims means
 * acquisition and deletion serialize cleanly.
 */
async function lockReferencedAssets(
  tx: DbTransaction,
  userId: string,
  assetIds: readonly string[],
): Promise<ThemeAssetCheckOutcome> {
  for (const assetId of assetIds) {
    const [asset] = await tx
      .select({
        id: schema.mediaAssets.id,
        status: schema.mediaAssets.status,
        deletionClaimedAt: schema.mediaAssets.deletionClaimedAt,
      })
      .from(schema.mediaAssets)
      .where(
        and(
          eq(schema.mediaAssets.id, assetId),
          ownedBy(schema.mediaAssets, userId),
        ),
      )
      .for("update")
      .limit(1);
    if (asset === undefined) {
      return { ok: false, reason: "asset_not_found", assetId };
    }
    if (asset.status !== "ready") {
      return { ok: false, reason: "asset_not_ready", assetId };
    }
    if (asset.deletionClaimedAt !== null) {
      return { ok: false, reason: "asset_deletion_claimed", assetId };
    }
  }
  return { ok: true };
}

/**
 * Acquires the snapshot's asset references before releasing the ones the
 * previous version held, inside the transaction that already holds every
 * asset row lock, so an old reference is never released while its
 * replacement is missing (T08.01 acquire-before-release).
 */
async function syncThemeAssetReferences(
  tx: DbTransaction,
  userId: string,
  themeSnapshotId: string,
  assetIds: readonly string[],
  now: Date,
): Promise<void> {
  const existing = await tx
    .select({ assetId: schema.themeAssetReferences.assetId })
    .from(schema.themeAssetReferences)
    .where(
      and(
        eq(schema.themeAssetReferences.themeSnapshotId, themeSnapshotId),
        ownedBy(schema.themeAssetReferences, userId),
      ),
    );
  const previous = new Set(existing.map((row) => row.assetId));
  const next = new Set(assetIds);
  for (const assetId of next) {
    if (!previous.has(assetId)) {
      await tx.insert(schema.themeAssetReferences).values({
        userId,
        assetId,
        themeSnapshotId,
        createdAt: now,
      });
    }
  }
  for (const assetId of previous) {
    if (!next.has(assetId)) {
      await tx
        .delete(schema.themeAssetReferences)
        .where(
          and(
            eq(schema.themeAssetReferences.themeSnapshotId, themeSnapshotId),
            eq(schema.themeAssetReferences.assetId, assetId),
            ownedBy(schema.themeAssetReferences, userId),
          ),
        );
    }
  }
}

/**
 * Saves a new private named theme snapshot (CUS-01): names are unique per
 * creator (the caller offers explicit Replace or Save-as-new on
 * `name_taken`), the per-creator quota is enforced under the owner row
 * lock, and every referenced asset is rechecked ready before the snapshot
 * row is written.
 */
export function createThemeSnapshot(
  db: Db,
  input: {
    readonly userId: string;
    readonly name: string;
    readonly theme: unknown;
    readonly assetIds: readonly string[];
    readonly now: Date;
  },
): Promise<SaveThemeSnapshotOutcome> {
  return db.transaction(async (tx) => {
    await lockOwner(tx, input.userId);
    const snapshotCount = await countOwnedThemeSnapshots(tx, input.userId);
    if (snapshotCount >= THEME_SNAPSHOT_CEILING) {
      return { ok: false, reason: "quota_exceeded" as const };
    }
    const [taken] = await tx
      .select({ id: schema.themeSnapshots.id })
      .from(schema.themeSnapshots)
      .where(
        and(
          eq(schema.themeSnapshots.userId, input.userId),
          eq(schema.themeSnapshots.name, input.name),
        ),
      )
      .limit(1);
    if (taken !== undefined) {
      return { ok: false, reason: "name_taken" as const };
    }
    const assetCheck = await lockReferencedAssets(
      tx,
      input.userId,
      input.assetIds,
    );
    if (!assetCheck.ok) {
      return assetCheck;
    }
    const [snapshot] = await tx
      .insert(schema.themeSnapshots)
      .values({
        userId: input.userId,
        name: input.name,
        theme: input.theme,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning();
    if (snapshot === undefined) {
      return { ok: false, reason: "name_taken" as const };
    }
    await syncThemeAssetReferences(
      tx,
      input.userId,
      snapshot.id,
      input.assetIds,
      input.now,
    );
    return { ok: true as const, snapshot };
  });
}

/**
 * Replaces one owned snapshot under its existing row lock: the name stays
 * unique per creator and referenced assets are rechecked before the new
 * references replace the old ones.
 */
export function replaceThemeSnapshot(
  db: Db,
  input: {
    readonly userId: string;
    readonly themeSnapshotId: string;
    readonly name: string;
    readonly theme: unknown;
    readonly assetIds: readonly string[];
    readonly now: Date;
  },
): Promise<ReplaceThemeSnapshotOutcome> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.themeSnapshots.id })
      .from(schema.themeSnapshots)
      .where(
        and(
          eq(schema.themeSnapshots.id, input.themeSnapshotId),
          ownedBy(schema.themeSnapshots, input.userId),
        ),
      )
      .for("update")
      .limit(1);
    if (existing === undefined) {
      return { ok: false, reason: "not_found" as const };
    }
    const nameTaken = await nameClaimedByOtherSnapshot(
      tx,
      input.userId,
      input.name,
      input.themeSnapshotId,
    );
    if (nameTaken) {
      return { ok: false, reason: "name_taken" as const };
    }
    const assetCheck = await lockReferencedAssets(
      tx,
      input.userId,
      input.assetIds,
    );
    if (!assetCheck.ok) {
      return assetCheck;
    }
    return updateOwnedThemeSnapshot(tx, input);
  });
}

/** Writes the replaced snapshot row and syncs its asset references. */
async function updateOwnedThemeSnapshot(
  tx: DbTransaction,
  input: {
    readonly userId: string;
    readonly themeSnapshotId: string;
    readonly name: string;
    readonly theme: unknown;
    readonly assetIds: readonly string[];
    readonly now: Date;
  },
): Promise<ReplaceThemeSnapshotOutcome> {
  const [snapshot] = await tx
    .update(schema.themeSnapshots)
    .set({ name: input.name, theme: input.theme, updatedAt: input.now })
    .where(
      and(
        eq(schema.themeSnapshots.id, input.themeSnapshotId),
        ownedBy(schema.themeSnapshots, input.userId),
      ),
    )
    .returning();
  if (snapshot === undefined) {
    return { ok: false, reason: "not_found" as const };
  }
  await syncThemeAssetReferences(
    tx,
    input.userId,
    snapshot.id,
    input.assetIds,
    input.now,
  );
  return { ok: true as const, snapshot };
}

/** True when another snapshot of the same creator already holds the name. */
async function nameClaimedByOtherSnapshot(
  tx: DbTransaction,
  userId: string,
  name: string,
  ownSnapshotId: string,
): Promise<boolean> {
  const [taken] = await tx
    .select({ id: schema.themeSnapshots.id })
    .from(schema.themeSnapshots)
    .where(
      and(
        eq(schema.themeSnapshots.userId, userId),
        eq(schema.themeSnapshots.name, name),
      ),
    )
    .limit(1);
  return taken !== undefined && taken.id !== ownSnapshotId;
}

/** The configured per-creator theme snapshot ceiling (CUS-01). */
const THEME_SNAPSHOT_CEILING = limits.themes.perCreator;

/**
 * Deletes one owned snapshot; the cascade releases the snapshot's own asset
 * references while references held by pages that copied the theme stay
 * untouched (T08.01).
 */
export async function deleteThemeSnapshot(
  db: Db,
  input: {
    readonly userId: string;
    readonly themeSnapshotId: string;
  },
): Promise<DeleteThemeSnapshotOutcome> {
  const deleted = await db
    .delete(schema.themeSnapshots)
    .where(
      and(
        eq(schema.themeSnapshots.id, input.themeSnapshotId),
        ownedBy(schema.themeSnapshots, input.userId),
      ),
    )
    .returning({ id: schema.themeSnapshots.id });
  return deleted.length > 0 ? { ok: true } : { ok: false, reason: "not_found" };
}

/**
 * Lists the creator's private snapshots with current asset readiness, so
 * applying rechecks availability at read time (T08.01).
 */
export async function listThemeSnapshots(
  db: Db,
  input: { readonly userId: string },
): Promise<readonly ThemeSnapshotListItem[]> {
  const snapshots = await db
    .select()
    .from(schema.themeSnapshots)
    .where(ownedBy(schema.themeSnapshots, input.userId));
  if (snapshots.length === 0) {
    return [];
  }
  const references = await db
    .select({
      themeSnapshotId: schema.themeAssetReferences.themeSnapshotId,
      assetId: schema.themeAssetReferences.assetId,
      status: schema.mediaAssets.status,
    })
    .from(schema.themeAssetReferences)
    .innerJoin(
      schema.mediaAssets,
      eq(schema.themeAssetReferences.assetId, schema.mediaAssets.id),
    )
    .where(ownedBy(schema.themeAssetReferences, input.userId));
  return snapshots.map((snapshot) => ({
    snapshot,
    assets: references
      .filter((row) => row.themeSnapshotId === snapshot.id)
      .map((row) => ({ assetId: row.assetId, ready: row.status === "ready" })),
  }));
}

/**
 * Reads one owned snapshot with current asset readiness for an apply-time
 * availability recheck.
 */
export async function getThemeSnapshot(
  db: Db,
  input: {
    readonly userId: string;
    readonly themeSnapshotId: string;
  },
): Promise<ThemeSnapshotListItem | undefined> {
  const [snapshot] = await db
    .select()
    .from(schema.themeSnapshots)
    .where(
      and(
        eq(schema.themeSnapshots.id, input.themeSnapshotId),
        ownedBy(schema.themeSnapshots, input.userId),
      ),
    )
    .limit(1);
  if (snapshot === undefined) {
    return undefined;
  }
  const items = await listThemeSnapshots(db, { userId: input.userId });
  return items.find((item) => item.snapshot.id === snapshot.id);
}
