import type { PlatformDb } from "@saas/db";
import {
  findLiveMediaAsset,
  hasLiveMediaReference,
  type MediaAssetRecord,
} from "@saas/db";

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

/** Cache purger seam shared with the pages RPC and the production adapter. */
export interface LiveMediaCachePurger {
  purgeSlug(slug: string): Promise<void>;
  purgeMediaAssets?(
    assetIds: readonly string[],
    pageSlugs: readonly string[],
  ): Promise<void>;
}

export interface ReleaseLiveReferencesResult {
  readonly removedLiveAssets: readonly string[];
  readonly purged: "media" | "slug" | "none";
}

/**
 * Purges affected page URLs and every media cache key whose last live
 * reference disappeared. Draft/version/hold protected bytes are untouched.
 */
export async function purgeLostLiveMediaReferences(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly assetIds: readonly string[];
    readonly pageSlugs: readonly string[];
    readonly cachePurger?: LiveMediaCachePurger | undefined;
  },
): Promise<ReleaseLiveReferencesResult> {
  const removedLiveAssets: string[] = [];
  for (const assetId of input.assetIds) {
    const stillReferenced = await hasLiveMediaReference(db, {
      userId: input.userId,
      assetId,
    });
    if (!stillReferenced) {
      removedLiveAssets.push(assetId);
    }
  }
  const purger = input.cachePurger;
  if (removedLiveAssets.length > 0 && purger?.purgeMediaAssets !== undefined) {
    await purger.purgeMediaAssets(removedLiveAssets, input.pageSlugs);
    return { removedLiveAssets, purged: "media" };
  }
  if (input.pageSlugs.length > 0 && purger !== undefined) {
    for (const slug of input.pageSlugs) {
      await purger.purgeSlug(slug);
    }
    return { removedLiveAssets, purged: "slug" };
  }
  return { removedLiveAssets, purged: "none" };
}
