# Cache runbook

Rule owner: Spec 7 (D134). This spec ships the public profile cache policy and
purge helper; T07.02 wires them into the publish/unpublish workflow and
deployed Cloudflare evidence remains open.

## Key

`https://splashh.me/@{slug}?v=<deployId>` where the host comes from
`site.urls.marketing`, the `@` prefix from `routes.public.creator`, and the
deploy id is the short commit SHA (D18a, D95, D134). The marketing deploy
workflow injects the 7-character `${GITHUB_SHA::7}` as `PUBLIC_DEPLOY_ID`;
the API normalizes `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT` through
`normalizeDeployId` in `@saas/config/public-cache` so purge URLs and cache keys
match. `publicProfileCacheKey` builds the key and normalizes source/campaign
parameters (`src`, `fbclid`, `igsh`, `utm_*`, configured in
`limits.cache.normalizedQueryParameters`/`normalizedQueryPrefixes`) out of the
key while retaining any other query parameters deterministically sorted. Tagged
and untagged arrivals therefore share one cache entry and one URL purge; arrival
attribution stays in the visitor URL for the beacon request, never in the cache
key. The beacon itself reads only `src` with `utm_source` as fallback and clips
to `limits.publicBeacon.maxSourceChars`; fuller attribution collection and
normalization remain T14.05.

## Explicit edge cache layer

ADR 0006 notes a Worker response is not cached merely by sending headers. The
marketing Worker implements the cache explicitly in `src/middleware.ts` and
`src/lib/profile-cache.ts` through the Cloudflare Cache API (`caches.default`);
only `/@{slug}` GETs enter it. A fresh allowed 200 response is stored under the
canonical deploy-versioned URL above, with internal verification/transition
metadata headers and `cache-control: public, max-age=<edgeTtl>`. The metadata,
`Set-Cookie` and `Vary` never reach visitors. 404/503 refusals are never stored.

On a hit, the middleware re-evaluates the stored verification instant, the next
visibility transition and any inherited cached `Age` against the five-minute
permission before serving. The stored `Age` is charged in addition to elapsed
time from `verifiedAtMs` (fail-closed: when Cloudflare supplies its own `Age`
this may force an earlier re-verification, never a longer-lived copy). A
missing/malformed/expired/transition-passed entry is deleted locally and the
route re-renders after a fresh API verification. Purge-by-URL from Fastify
remains the global invalidation path; `caches.default.delete()` here only clears
one local entry. Local proof uses the injectable `EdgeCache` seam in
`apps/marketing/tests/profile-cache.test.ts`; deployed HIT/MISS/`cf-cache-status`
and purge-by-URL behavior still require real-deploy verification.

## Five-minute verified-public permission

A public profile HTML response may be served for at most
`limits.cache.verifiedPublicCeilingSeconds` (300 seconds) from its last
successful public-status verification (D134). `@saas/config/public-cache`
implements the pure permission decision and marketing applies it on every SSR
profile response:

- **t0:** a fresh successful verification yields `Cache-Control: max-age=0,
must-revalidate` for browsers and edge/surrogate headers
  (`CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Surrogate-Control`)
  bounded by the remaining verified seconds, `limits.cache.edgeTtlSeconds`, and
  the next block visibility transition (`nextVisibilityTransition`, D237).
- **t0+4m:** there are two separate paths. A cached HIT that still has
  permission remaining (elapsed time plus inherited `Age` under 300 seconds)
  is served with recalculated headers and the remaining edge TTL, without an
  API call. A fresh renewal is allowed only after a fresh successful
  public-status verification (`renewPublicPagePermission` with
  `verificationSucceeded: true`). Copying cached HTML never resets
  `verifiedAtMs`, and inherited response `Age` counts against the same 300-second
  ceiling (a response with `Age: 240` at t0 may be cached at most 60 more
  seconds). An inherited `Age` plus elapsed time at or beyond 300 seconds is
  denied.
- **t0+5m:** permission is expired. The API/public read must re-confirm public
  status before any HTML is served; a failed verification yields the denied
  decision (`Cache-Control: no-store`, edge/surrogate `max-age=0`) and old HTML
  must not be served. Marketing's strict 404/503 branches emit the same
  non-storable headers.
- **Headers:** no `Set-Cookie` and no unnecessary `Vary` on profile responses.
  The CSP stays `script-src 'self'` with no inline allowance and no `frame-src`
  until O-S6-02 approves provider consent; `frame-src` then lists only exact
  `providerEmbedFrameOrigins`.
- **Local proof:** `packages/config/tests/public-cache.test.ts` covers t0,
  t0+4m, t0+5m, inherited `Age`, visibility-transition bounds and renewal
  success/failure; `apps/marketing/tests/profile.test.tsx` covers the emitted
  header sets and CSP. Deployed t0/t0+4m/t0+5m cache renewal, shared tagged and
  untagged entries, and HIT/MISS/`cf-cache-status` evidence remain open release
  evidence and must not be claimed from local unit tests.

## Purge

Purge: `POST ${CLOUDFLARE_API_BASE_URL}/zones/{zone}/purge_cache` with
`{ files: [url] }` through `safeFetch`, using `CLOUDFLARE_API_TOKEN`. Missing
base URL, token or zone returns a typed disabled result; a Worker
`caches.default.delete()` is never used because it only clears one datacentre.
`apps/api/src/cache/purge.ts` exposes `purgeProfile` and the lifecycle seam
`purgePublicPageLifecycle` with `PUBLIC_PAGE_INVALIDATION_EVENTS` — `publish`,
`unpublish`, `suspension`, `lock` and `deletion` — each purging the normalized
deploy-versioned URL immediately and returning `sent`/`disabled`/`failed` so the
T07.02 workflow can surface failures.

The Cloudflare Free purge method is a deployment prerequisite. If it is
unavailable, record O-S3-02 and use the documented short-TTL fallback rather
than inventing a paid feature. The HIT → MISS → HIT proof belongs to Spec 7.
