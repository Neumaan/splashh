import { site } from "@saas/config/site";
import { routes } from "@saas/config/routes";
import { safeFetch } from "@saas/errors";

export type PurgeResult =
  | { status: "sent" }
  | { status: "disabled"; reason: string }
  | { status: "failed"; code: string };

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

/** D18a: the deploy id is part of the key so an old template cannot serve it. */
export function cacheKey(slug: string, deployId: string): string {
  return `${site.urls.marketing}${routes.public.creator(slug)}?v=${deployId}`;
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
  const {
    CLOUDFLARE_API_BASE_URL: base,
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ZONE_ID: zone,
  } = env;
  if (base === undefined || token === undefined || zone === undefined) {
    return { status: "disabled", reason: "cache.purge.skipped" };
  }
  try {
    await fetcher.post(`${base}/zones/${zone}/purge_cache`, {
      headers: { authorization: `Bearer ${token}` },
      json: { files: [cacheKey(slug, deployId)] },
    });
    return { status: "sent" };
  } catch {
    return { status: "failed", code: "UPSTREAM_UNAVAILABLE" };
  }
}
