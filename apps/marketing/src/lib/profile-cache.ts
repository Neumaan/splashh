import {
  publicPagePermission,
  publicProfileCacheKey,
} from "@saas/config/public-cache";
import { site } from "@saas/config/site";

import {
  PROFILE_TRANSITION_AT_HEADER,
  PROFILE_VERIFIED_AT_HEADER,
  parseInheritedAgeSeconds,
  parseProfileVerificationMetadata,
  profileResponseHeaders,
  type ProfileCacheMetadata,
} from "./profile";

/**
 * Explicit Cloudflare edge cache layer for the public profile (Spec 7, D134,
 * ADR 0006). A Worker response is not cached merely by sending cache headers:
 * the Worker stores and reads the canonical deploy-versioned URL through the
 * Cache API itself, using the same key URL that `purgeProfile` sends to
 * Cloudflare's purge-by-URL API.
 *
 * Every cached copy carries the verification instant and next visibility
 * transition as internal metadata headers. A hit is served only while the
 * five-minute verified-public permission is still valid and the visibility
 * transition has not passed; otherwise the entry is deleted and the route
 * re-renders after a fresh public-status read. Internal metadata never reaches
 * a visitor.
 */

export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
  delete(request: Request): Promise<boolean>;
}

function isEdgeCache(value: unknown): value is EdgeCache {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    typeof Reflect.get(value, "match") === "function" &&
    typeof Reflect.get(value, "put") === "function" &&
    typeof Reflect.get(value, "delete") === "function"
  );
}

/** Cloudflare exposes the default cache as `caches.default`. */
export function resolveEdgeCache(): EdgeCache | undefined {
  const storage: unknown = Reflect.get(globalThis, "caches");
  if (typeof storage !== "object" || storage === null) {
    return undefined;
  }
  const candidate: unknown = Reflect.get(storage, "default");
  return isEdgeCache(candidate) ? candidate : undefined;
}

export interface ProfileCacheRequestInput {
  readonly apiOrigin: string;
  readonly deployId: string;
  readonly slug: string;
  readonly search: string;
  readonly now: () => number;
  readonly cache?: EdgeCache | undefined;
  readonly render: () => Promise<Response>;
}

const HTTP_OK = 200;
const PROFILE_CONTENT_TYPE = "text/html; charset=utf-8";

function cacheRequestFor(key: string): Request {
  return new Request(key, { method: "GET" });
}

export function stripProfileInternalHeaders(headers: Headers): Headers {
  const next = new Headers(headers);
  next.delete(PROFILE_VERIFIED_AT_HEADER);
  next.delete(PROFILE_TRANSITION_AT_HEADER);
  next.delete("set-cookie");
  next.delete("vary");
  return next;
}

function storedHeaders(
  source: Headers,
  metadata: ProfileCacheMetadata,
  edgeTtlSeconds: number,
): Headers {
  const headers = new Headers();
  headers.set(
    "content-type",
    source.get("content-type") ?? PROFILE_CONTENT_TYPE,
  );
  headers.set(PROFILE_VERIFIED_AT_HEADER, String(metadata.verifiedAtMs));
  if (metadata.nextVisibilityTransitionMs !== null) {
    headers.set(
      PROFILE_TRANSITION_AT_HEADER,
      String(metadata.nextVisibilityTransitionMs),
    );
  }
  // The explicit Cache API entry expires at the bounded edge TTL; the
  // permission metadata is re-checked on every hit regardless of cache TTL.
  headers.set("cache-control", `public, max-age=${String(edgeTtlSeconds)}`);
  return headers;
}

interface CachedEvaluation {
  readonly headers: Readonly<Record<string, string>>;
}

function evaluateCached(
  cached: Response,
  apiOrigin: string,
  nowMs: number,
): CachedEvaluation | undefined {
  const metadata = parseProfileVerificationMetadata(cached.headers, nowMs);
  if (metadata === undefined) {
    return undefined;
  }
  if (
    metadata.nextVisibilityTransitionMs !== null &&
    nowMs >= metadata.nextVisibilityTransitionMs
  ) {
    // Scheduled visibility changed since this HTML was rendered.
    return undefined;
  }
  const inheritedAgeSeconds = parseInheritedAgeSeconds(
    cached.headers.get("age"),
  );
  if (inheritedAgeSeconds === undefined) {
    return undefined;
  }
  const decision = publicPagePermission({
    verifiedAtMs: metadata.verifiedAtMs,
    nowMs,
    inheritedAgeSeconds,
    nextVisibilityTransitionMs: metadata.nextVisibilityTransitionMs,
  });
  if (!decision.allowed) {
    return undefined;
  }
  const headers = profileResponseHeaders({
    apiOrigin,
    nowMs,
    verifiedAtMs: metadata.verifiedAtMs,
    inheritedAgeSeconds,
    nextVisibilityTransitionMs: metadata.nextVisibilityTransitionMs,
  });
  return { headers };
}

function responseWithHeaders(
  body: BodyInit | null,
  response: Response,
  headers: Headers,
): Response {
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function safeMatch(
  cache: EdgeCache,
  request: Request,
): Promise<Response | undefined> {
  try {
    return await cache.match(request);
  } catch {
    return undefined;
  }
}

async function safePut(
  cache: EdgeCache,
  request: Request,
  response: Response,
): Promise<boolean> {
  try {
    await cache.put(request, response);
    return true;
  } catch {
    // A cache failure must never prevent serving the fresh response.
    return false;
  }
}

async function safeDelete(
  cache: EdgeCache,
  request: Request,
): Promise<boolean> {
  try {
    return await cache.delete(request);
  } catch {
    // Best-effort invalidation; the next request still re-verifies.
    return false;
  }
}

function headersFromRecord(
  record: Readonly<Record<string, string>>,
  contentType: string | null,
): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(record)) {
    headers.set(name, value);
  }
  if (contentType !== null) {
    headers.set("content-type", contentType);
  }
  return headers;
}

async function matchCachedProfile(
  cache: EdgeCache | undefined,
  request: Request,
  apiOrigin: string,
  nowMs: number,
): Promise<Response | undefined> {
  if (cache === undefined) {
    return undefined;
  }
  const cached = await safeMatch(cache, request);
  if (cached === undefined) {
    return undefined;
  }
  const evaluated = evaluateCached(cached, apiOrigin, nowMs);
  if (evaluated === undefined) {
    await safeDelete(cache, request);
    return undefined;
  }
  const headers = headersFromRecord(
    evaluated.headers,
    cached.headers.get("content-type"),
  );
  return new Response(await cached.arrayBuffer(), {
    status: HTTP_OK,
    headers,
  });
}

async function deleteCachedProfile(
  cache: EdgeCache | undefined,
  request: Request,
): Promise<void> {
  if (cache !== undefined) {
    await safeDelete(cache, request);
  }
}

/**
 * Handles one profile request through the explicit edge cache. On a valid hit
 * the stored HTML is served with permission headers recalculated for the
 * current instant. On miss/expiry/transition/bad metadata the entry is
 * deleted, the route renders from a fresh API read, and only an allowed fresh
 * response is stored. Failures (404/503/no metadata) are never stored.
 */
export async function handleProfileCacheRequest(
  input: ProfileCacheRequestInput,
): Promise<Response> {
  const key = publicProfileCacheKey(
    site.urls.marketing,
    input.slug,
    input.deployId,
    input.search,
  );
  const cacheRequest = cacheRequestFor(key);
  const cache = input.cache;

  const hit = await matchCachedProfile(
    cache,
    cacheRequest,
    input.apiOrigin,
    input.now(),
  );
  if (hit !== undefined) {
    return hit;
  }

  const response = await input.render();
  const renderNowMs = input.now();
  const metadata = parseProfileVerificationMetadata(
    response.headers,
    renderNowMs,
  );
  const headers = stripProfileInternalHeaders(response.headers);
  const body = await response.arrayBuffer();

  if (response.status !== HTTP_OK || metadata === undefined) {
    await deleteCachedProfile(cache, cacheRequest);
    return responseWithHeaders(body, response, headers);
  }

  const decision = publicPagePermission({
    verifiedAtMs: metadata.verifiedAtMs,
    nowMs: renderNowMs,
    nextVisibilityTransitionMs: metadata.nextVisibilityTransitionMs,
  });
  if (!decision.allowed || decision.edgeTtlSeconds <= 0) {
    await deleteCachedProfile(cache, cacheRequest);
    return responseWithHeaders(body, response, headers);
  }

  if (cache !== undefined) {
    const toStore = new Response(body, {
      status: HTTP_OK,
      headers: storedHeaders(
        response.headers,
        metadata,
        decision.edgeTtlSeconds,
      ),
    });
    await safePut(cache, cacheRequest, toStore);
  }
  return responseWithHeaders(body, response, headers);
}
