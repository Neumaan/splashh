import type { PlatformDb } from "@saas/db";
import {
  clearPageLiveMediaPlacements,
  findLiveMediaAsset,
  hasLiveMediaReference,
  listPageLiveMediaAssetIds,
  type MediaAssetRecord,
} from "@saas/db";

import {
  cacheKey,
  mediaCacheKey,
  purgeUrls,
  type PostPort,
  type PurgeEnv,
  type PurgeResult,
} from "../cache/purge";

/**
 * Live media authorization seam (T06.11, D228/D238): the check runs before
 * any cached bytes are eligible, a missing live reference is a no-store 404,
 * and a successful live response revalidates in the browser so revocation and
 * purge take effect immediately. Spec 7 mounts the public route over this seam.
 */

export const LIVE_MEDIA_CACHE_CONTROL = "public, max-age=0, must-revalidate";
export const REVOKED_MEDIA_CACHE_CONTROL = "no-store";

export interface LiveMediaAccessResult {
  readonly status: "ok" | "not-found";
  readonly cacheControl: string;
  readonly asset?: MediaAssetRecord;
}

export async function authorizeLiveMediaAccess(
  db: PlatformDb,
  input: { readonly userId: string; readonly assetId: string },
): Promise<LiveMediaAccessResult> {
  const asset = await findLiveMediaAsset(db, input);
  if (asset === undefined) {
    return {
      status: "not-found",
      cacheControl: REVOKED_MEDIA_CACHE_CONTROL,
    };
  }
  return {
    status: "ok",
    cacheControl: LIVE_MEDIA_CACHE_CONTROL,
    asset,
  };
}

export interface ReleaseLiveReferencesResult {
  readonly removedLiveAssets: readonly string[];
  readonly purge: PurgeResult | null;
}

/**
 * Removes one page's live media references. Only assets whose last live
 * reference disappeared are purged, together with the affected page URLs;
 * draft/version/hold protected bytes are untouched.
 */
export async function releaseLiveMediaReferences(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly pageSlugs: readonly string[];
    readonly deployId: string;
    readonly env: PurgeEnv;
    readonly fetcher?: PostPort | undefined;
  },
): Promise<ReleaseLiveReferencesResult> {
  const assetIds = await listPageLiveMediaAssetIds(db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  await clearPageLiveMediaPlacements(db, {
    userId: input.userId,
    pageId: input.pageId,
  });
  const removedLiveAssets: string[] = [];
  for (const assetId of assetIds) {
    const stillReferenced = await hasLiveMediaReference(db, {
      userId: input.userId,
      assetId,
    });
    if (!stillReferenced) {
      removedLiveAssets.push(assetId);
    }
  }
  if (removedLiveAssets.length === 0) {
    return { removedLiveAssets, purge: null };
  }
  const files = [
    ...new Set([
      ...removedLiveAssets.map((assetId) =>
        mediaCacheKey(assetId, input.deployId),
      ),
      ...input.pageSlugs.map((slug) => cacheKey(slug, input.deployId)),
    ]),
  ];
  const purge = await purgeUrls(files, input.env, input.fetcher);
  return { removedLiveAssets, purge };
}
