import { findOwnedMediaAsset, type PlatformDb } from "@saas/db";

import type {
  AssetReadinessResolver,
  ReferencedAssetReadiness,
} from "../pages/asset-readiness";

/**
 * Real referenced-asset readiness resolver for publish review (T06.11, T06.12,
 * D228, D238): every referenced image must be owned by the creator and `ready`.
 * Unknown or unowned ids fail closed and never entitle a document to publish.
 */
export function createMediaAssetReadinessResolver(
  db: PlatformDb,
): AssetReadinessResolver {
  return {
    async resolveReferencedAssets(
      ownerId: string,
      assetIds: readonly string[],
    ): Promise<ReadonlyMap<string, ReferencedAssetReadiness>> {
      const statuses = new Map<string, ReferencedAssetReadiness>();
      for (const assetId of new Set(assetIds)) {
        const asset = await findOwnedMediaAsset(db, {
          assetId,
          userId: ownerId,
        });
        let verdict: ReferencedAssetReadiness;
        if (asset === undefined) {
          verdict = "unowned";
        } else if (asset.status === "ready") {
          verdict = "ready";
        } else {
          verdict = "unready";
        }
        statuses.set(assetId, verdict);
      }
      return statuses;
    },
  };
}
