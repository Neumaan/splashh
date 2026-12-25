import type { APIContext, MiddlewareNext } from "astro";

import { loadMarketingEnv } from "./env";
import {
  handleProfileCacheRequest,
  resolveEdgeCache,
  stripProfileInternalHeaders,
} from "./lib/profile-cache";
import { publicProfileSlugFromPathname } from "./lib/profile";

/**
 * Public-profile edge cache middleware (Spec 7, T07.01, D134, ADR 0006).
 * Only `/@{slug}` GET requests enter the explicit Cache API path; every other
 * static or SSR request passes straight through. Non-GET profile responses
 * (for example HEAD) still strip internal cache metadata and cookie/Vary
 * headers so metadata only ever travels between the route and this layer.
 */
export async function onRequest(
  context: Pick<APIContext, "request">,
  next: MiddlewareNext,
): Promise<Response> {
  const url = new URL(context.request.url);
  const slug = publicProfileSlugFromPathname(url.pathname);
  if (slug === undefined) {
    return next();
  }
  if (context.request.method !== "GET") {
    const response = await next();
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: stripProfileInternalHeaders(response.headers),
    });
  }
  const env = loadMarketingEnv();
  return handleProfileCacheRequest({
    apiOrigin: env.PUBLIC_API_URL,
    deployId: env.PUBLIC_DEPLOY_ID,
    slug,
    search: url.search,
    now: () => Date.now(),
    cache: resolveEdgeCache(),
    render: () => next(),
  });
}
