import {
  normalizeDeployId,
  publicProfileCacheKey,
} from "@saas/config/public-cache";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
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

/**
 * Events that immediately invalidate a public profile cache entry (Spec 7,
 * D134, T07.01): publish, unpublish, suspension, lock and deletion. T07.02
 * owns the workflow that calls this seam alongside the revision activation
 * and publication completion.
 */
export type PublicPageInvalidationEvent =
  "publish" | "unpublish" | "suspension" | "lock" | "deletion";

export const PUBLIC_PAGE_INVALIDATION_EVENTS: readonly PublicPageInvalidationEvent[] =
  ["publish", "unpublish", "suspension", "lock", "deletion"];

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
  return `${site.urls.marketing}${routes.public.media(assetId)}?v=${encodeURIComponent(normalizeDeployId(deployId))}`;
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

/**
 * Lifecycle purge seam: every event purges the deploy-versioned profile URL
 * immediately, regardless of whether publication work succeeds. Callers
 * record `failed` so T07.02's completion flow can surface the operator alert.
 */
export async function purgePublicPageLifecycle(input: {
  readonly slug: string;
  readonly deployId: string;
  readonly event: PublicPageInvalidationEvent;
  readonly env: PurgeEnv;
  readonly fetcher?: PostPort | undefined;
}): Promise<PurgeResult> {
  // Every event uses the same immediate purge; the event name is kept for
  // callers and audit logs to distinguish lifecycle transitions.
  return purgeProfile(input.slug, input.deployId, input.env, input.fetcher);
}
