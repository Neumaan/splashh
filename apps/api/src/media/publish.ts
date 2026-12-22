import { findOwnedMediaAsset, type PlatformDb } from "@saas/db";
import { AppError } from "@saas/errors";

import { collectImageAssetIds } from "./placements";

/**
 * Publish readiness seam (T06.11, D228/D238): every image placement in a
 * publish snapshot must reference an owned, ready asset before Publish may
 * succeed. Spec 8 calls this from its publish validation with the document's
 * image block asset IDs; unready or failed assets block Publish.
 */

export interface PublishMediaReadiness {
  readonly ok: boolean;
  readonly unreadyAssetIds: readonly string[];
}

export async function checkPublishMediaReadiness(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly assetIds: readonly string[];
  },
): Promise<PublishMediaReadiness> {
  const unique = [...new Set(input.assetIds)];
  const unready: string[] = [];
  for (const assetId of unique) {
    const asset = await findOwnedMediaAsset(db, {
      assetId,
      userId: input.userId,
    });
    if (asset === undefined || asset.status !== "ready") {
      unready.push(assetId);
    }
  }
  return { ok: unready.length === 0, unreadyAssetIds: unready };
}

export async function assertPublishMediaReady(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly assetIds: readonly string[];
  },
): Promise<void> {
  const readiness = await checkPublishMediaReadiness(db, input);
  if (!readiness.ok) {
    throw new AppError(
      "VALIDATION_FAILED",
      `Publish requires ready images (${String(readiness.unreadyAssetIds.length)} unresolved)`,
    );
  }
}

/** Minimal structural document reader for Spec 8 handoff. */
export { collectImageAssetIds };
