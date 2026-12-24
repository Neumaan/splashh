import { limits } from "@saas/config/limits";

/**
 * Short identity-only lookup cache (T07.03): the Redis entry maps
 * `code -> linkId` and never carries a target, page status or safety verdict.
 * Every hit is followed by a current Postgres read, so Publish target changes
 * and lifecycle transitions are visible immediately with a warm cache. A
 * cache failure falls back to the database and never fails the redirect.
 */
export interface ShortLinkLookupCache {
  get(code: string): Promise<string | undefined>;
  set(code: string, linkId: string): Promise<void>;
}

export interface LookupRedisPort {
  get(key: string): Promise<unknown>;
  set(
    key: string,
    value: string,
    options: { readonly ex: number },
  ): Promise<unknown>;
}

const KEY_PREFIX = "short-link-lookup:v1";

export function shortLinkLookupKey(code: string): string {
  return `${KEY_PREFIX}:${code}`;
}

export function createShortLinkLookupCache(
  redis: LookupRedisPort,
  ttlSeconds: number = limits.shortLinks.lookupCacheTtlSeconds,
): ShortLinkLookupCache {
  return {
    async get(code) {
      const value = await redis.get(shortLinkLookupKey(code));
      return typeof value === "string" && value.length > 0 ? value : undefined;
    },
    async set(code, linkId) {
      await redis.set(shortLinkLookupKey(code), linkId, { ex: ttlSeconds });
    },
  };
}
