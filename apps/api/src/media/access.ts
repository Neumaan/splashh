import type { PlatformDb } from "@saas/db";
import {
  findLiveMediaAsset,
  hasLiveMediaReference,
  type MediaAssetRecord,
} from "@saas/db";

import type { CachePurgerPort, PurgeResult } from "../cache/purge";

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
export type LiveMediaCachePurger = CachePurgerPort;

export interface ReleaseLiveReferencesResult {
  readonly removedLiveAssets: readonly string[];
  readonly purged: "media" | "slug" | "none";
  readonly purge: PurgeResult | null;
}

/** Emits the shared warning when a purge was not confirmed as sent. */
export function warnIncompletePurge(
  logger: { warn(value: unknown): void } | undefined,
  input: {
    readonly event: string;
    readonly purge: PurgeResult | null;
    readonly pageId?: string | undefined;
  },
): void {
  if (input.purge?.status === "sent") {
    return;
  }
  logger?.warn({
    event: input.event,
    ...(input.pageId === undefined ? {} : { pageId: input.pageId }),
    purge: input.purge ?? {
      status: "disabled",
      reason: "cache.purge.not_configured",
    },
  });
}

async function purgePageSlugs(
  purger: LiveMediaCachePurger,
  pageSlugs: readonly string[],
): Promise<PurgeResult> {
  let purge: PurgeResult = { status: "sent" };
  for (const slug of pageSlugs) {
    let result: PurgeResult;
    try {
      result = await purger.purgeSlug(slug);
    } catch {
      result = { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
    }
    if (result.status !== "sent" && purge.status === "sent") {
      purge = result;
    }
  }
  return purge;
}

/**
 * Purges affected page URLs and every media cache key whose last live
 * reference disappeared. Draft/version/hold protected bytes are untouched.
 * Disabled or failed purge outcomes are returned, never reported as success.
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
  if (removedLiveAssets.length > 0) {
    let purge: PurgeResult;
    if (purger?.purgeMediaAssets === undefined) {
      purge = {
        status: "disabled",
        reason: "cache.media_purge.not_configured",
      };
    } else {
      try {
        purge = await purger.purgeMediaAssets(
          removedLiveAssets,
          input.pageSlugs,
        );
      } catch {
        purge = { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
      }
      if (purge.status === "sent") {
        return { removedLiveAssets, purged: "media", purge };
      }
    }
    // The media purge also carries the page URLs, but when it is unavailable
    // or failed still attempt the page URL through the slug path. The returned
    // result stays disabled/failed so callers never mistake it for confirmed.
    if (input.pageSlugs.length > 0 && purger !== undefined) {
      await purgePageSlugs(purger, input.pageSlugs);
      return { removedLiveAssets, purged: "slug", purge };
    }
    return { removedLiveAssets, purged: "none", purge };
  }
  if (input.pageSlugs.length > 0 && purger !== undefined) {
    return {
      removedLiveAssets,
      purged: "slug",
      purge: await purgePageSlugs(purger, input.pageSlugs),
    };
  }
  return { removedLiveAssets, purged: "none", purge: null };
}
