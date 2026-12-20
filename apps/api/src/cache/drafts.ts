import type { PageDocumentV1Draft } from "@saas/api-contract";

/**
 * Asynchronous Upstash draft-cache refresh seam (D231, T06.03). Private R2
 * remains authoritative; the cache is only a fallback and never establishes a
 * revision. A cache failure is logged and never fails the confirmed R2 save.
 */

export interface DraftCacheRefreshInput {
  readonly ownerId: string;
  readonly pageId: string;
  readonly etag: string;
  readonly document: PageDocumentV1Draft;
}

export interface DraftCache {
  refresh(input: DraftCacheRefreshInput): Promise<void>;
}

export interface DraftCacheRedisPort {
  set(
    key: string,
    value: string,
    options: { readonly ex: number },
  ): Promise<unknown>;
}

export interface DraftCacheLogger {
  warn(value: unknown): void;
}

const CACHE_PREFIX = "draft-cache";
const CACHE_VERSION = "v1";
const SECONDS_PER_MINUTE = 60;
const CACHE_TTL_MINUTES = 60;
const CACHE_TTL_SECONDS = CACHE_TTL_MINUTES * SECONDS_PER_MINUTE;

/** The owner/page namespaced draft-cache key. */
export function draftCacheKey(ownerId: string, pageId: string): string {
  return `${CACHE_PREFIX}:${CACHE_VERSION}:${ownerId}:${pageId}`;
}

/**
 * Builds the async refresh hook over the shared Upstash client. Errors are
 * logged by the caller's logger and swallowed so R2 stays authoritative.
 */
export function createDraftCache(redis: DraftCacheRedisPort): DraftCache {
  return {
    async refresh(input) {
      const payload = JSON.stringify({
        etag: input.etag,
        document: input.document,
      });
      await redis.set(draftCacheKey(input.ownerId, input.pageId), payload, {
        ex: CACHE_TTL_SECONDS,
      });
    },
  };
}

/** Schedules one cache refresh without delaying the confirmed save response. */
export function scheduleDraftCacheRefresh(
  cache: DraftCache | undefined,
  input: DraftCacheRefreshInput,
  logger?: DraftCacheLogger,
): void {
  if (cache === undefined) {
    return;
  }
  cache.refresh(input).catch((error: unknown) => {
    logger?.warn({
      event: "pages.draft_cache_refresh_failed",
      pageId: input.pageId,
      error: error instanceof Error ? error.message : "unknown",
    });
  });
}
