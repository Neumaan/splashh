import {
  cleanupExpiredUnconfirmedMedia,
  finalizeOwnedMediaDeletion,
  listMediaAssetStorageKeys,
  listOwnerMediaStorageKeys,
  releaseOwnedMediaDeletionClaim,
  type MediaStorageKeys,
  type PlatformDb,
} from "@saas/db";
import { AppError } from "@saas/errors";

import type { MediaStorage } from "../storage/r2-media";

/**
 * Media cleanup jobs (T06.11, D239): unconfirmed upload objects older than 24h
 * are removed on the maintenance cron, and every stored object of a deleted
 * account is removed before the rows cascade away.
 */

function keysOf(entry: MediaStorageKeys): readonly string[] {
  return [
    entry.uploadKey,
    ...(entry.originalKey === null ? [] : [entry.originalKey]),
    ...entry.variantKeys,
  ];
}

function configuredForDelete(
  storage: MediaStorage | undefined,
  keys: readonly string[],
): MediaStorage | undefined {
  if (keys.length === 0) {
    return undefined;
  }
  if (storage?.isConfigured() !== true) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Media storage is unconfigured");
  }
  return storage;
}

async function deleteKeys(
  storage: MediaStorage | undefined,
  keys: readonly string[],
): Promise<void> {
  const active = configuredForDelete(storage, keys);
  if (active === undefined) {
    return;
  }
  for (const key of keys) {
    const removed = await active.deleteObject(key);
    if (removed.status !== "deleted") {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Stored media object delete failed",
      );
    }
  }
}

async function purgeExpiredAsset(
  db: PlatformDb,
  storage: MediaStorage | undefined,
  asset: { readonly id: string; readonly userId: string },
  now: Date,
): Promise<void> {
  try {
    const keys = await listMediaAssetStorageKeys(db, {
      userId: asset.userId,
      assetId: asset.id,
    });
    await deleteKeys(storage, keys === undefined ? [] : keysOf(keys));
    await finalizeOwnedMediaDeletion(db, {
      userId: asset.userId,
      assetId: asset.id,
    });
  } catch (error) {
    await releaseOwnedMediaDeletionClaim(db, {
      userId: asset.userId,
      assetId: asset.id,
      now,
    });
    throw error;
  }
}

export function createMediaCleanup(
  db: PlatformDb,
  storage: MediaStorage | undefined,
): {
  purgeUnconfirmedMedia(now: Date): Promise<number>;
  purgeCreatorMedia(userId: string): Promise<void>;
} {
  return {
    async purgeUnconfirmedMedia(now) {
      const expired = await cleanupExpiredUnconfirmedMedia(db, { now });
      let firstError: unknown;
      let purged = 0;
      for (const asset of expired) {
        try {
          await purgeExpiredAsset(db, storage, asset, now);
          purged += 1;
        } catch (error) {
          // purgeExpiredAsset releases this asset's claim; keep processing the
          // rest so one bad object cannot strand the whole claimed batch.
          firstError ??= error;
        }
      }
      if (firstError !== undefined) {
        throw firstError;
      }
      return purged;
    },
    async purgeCreatorMedia(userId) {
      const entries = await listOwnerMediaStorageKeys(db, userId);
      for (const entry of entries) {
        await deleteKeys(storage, keysOf(entry));
      }
    },
  };
}
