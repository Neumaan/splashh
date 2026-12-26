import { publicProfileCacheKey } from "@saas/config/public-cache";
import { site } from "@saas/config/site";
import { routes } from "@saas/config/routes";
import { safeFetch } from "@saas/errors";

export type PurgeResult =
  | { status: "sent" }
  | { status: "disabled"; reason: string }
  | { status: "failed"; code: string };

/** The result-aware purge seam shared by publication, unpublish and media. */
export interface CachePurgerPort {
  purgeSlug(slug: string): Promise<PurgeResult>;
  purgeMediaAssets?(
    assetIds: readonly string[],
    pageSlugs: readonly string[],
  ): Promise<PurgeResult>;
}

/** The narrow outbound port the helper needs; `safeFetch.post` satisfies it. */
export interface PostPort {
  post(
    url: string,
    options: {
      headers: Record<string, string>;
      json: { files: string[] };
    },
  ): Promise<unknown>;
}

export interface PurgeEnv {
  CLOUDFLARE_API_BASE_URL?: string | undefined;
  CLOUDFLARE_API_TOKEN?: string | undefined;
  CLOUDFLARE_ZONE_ID?: string | undefined;
}

/**
 * D18a/T07.01/T07.07: the deploy id is part of the key so an old template
 * cannot serve it, and source/campaign tags (`src=qr` included) are normalized
 * out so tagged and untagged arrivals share one HTML cache entry and one purge.
 */
export function cacheKey(slug: string, deployId: string, search = ""): string {
  return publicProfileCacheKey(site.urls.marketing, slug, deployId, search);
}

/** Live media cache key (T06.11): revalidated against authorization on use. */
export function mediaCacheKey(assetId: string, deployId: string): string {
  return `${site.urls.marketing}${routes.public.media(assetId)}?v=${deployId}`;
}

/**
 * Purge explicit cache URLs through Cloudflare's API (D134). Media/page purges
 * pass the media key with every affected page URL; no Worker cache delete.
 */
export async function purgeUrls(
  files: readonly string[],
  env: PurgeEnv,
  fetcher: PostPort = safeFetch,
): Promise<PurgeResult> {
  const {
    CLOUDFLARE_API_BASE_URL: base,
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ZONE_ID: zone,
  } = env;
  if (base === undefined || token === undefined || zone === undefined) {
    return { status: "disabled", reason: "cache.purge.skipped" };
  }
  if (files.length === 0) {
    return { status: "sent" };
  }
  try {
    await fetcher.post(`${base}/zones/${zone}/purge_cache`, {
      headers: { authorization: `Bearer ${token}` },
      json: { files: [...files] },
    });
    return { status: "sent" };
  } catch {
    return { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
  }
}

/**
 * Purge by URL through Cloudflare's API (D134). No Worker cache delete is used.
 * A missing base URL, token or zone disables the helper instead of throwing.
 */
export async function purgeProfile(
  slug: string,
  deployId: string,
  env: PurgeEnv,
  fetcher: PostPort = safeFetch,
): Promise<PurgeResult> {
  return purgeUrls([cacheKey(slug, deployId)], env, fetcher);
}
