# Working in `@saas/config`

## What this package owns

Every product decision that can change: site metadata, plans, routes, limits, defaults, PWA policy and the social network destination policy.

The page-document content bounds (D233), Pages management bounds (D234) and editor recovery/backup bounds (`limits.editor`, D231–D232) live in `limits.ts`; the `/pages/:pageId/edit` app route lives in `routes.ts` (T06.03). Spec 7 T07.01 adds `routes.api.publicPage`/`publicPageViews`, the five-minute verified-public cache limits (`limits.cache`), command/arrival normalization filters and the public beacon ceiling (`limits.publicBeacon`) beside `public-cache.ts`; shared security headers and CSP live in `headers.ts` so marketing and the API emit one policy without crossing the `@saas/security` boundary.

## What it must never do

- **Nothing hardcoded elsewhere.** If a URL, quota, plan name or domain can change, it belongs here.
- **Stay a leaf.** No imports from other workspace packages; `.dependency-cruiser.cjs` fails the build if one appears.
- **No Node APIs.** This package is bundled into a Workers build.
- **No secrets.** Values here are public or non-sensitive by definition; secrets come from the environment.
- **Wait for the PRD.** Do not invent plans, limits, page fields or link fields. `limits.media` and the `/media` route values come from D228/D234/D238/D239; keep new media bounds here rather than as literals in apps or packages.
- **No invented brand or legal values.** `site.assets` and `site.legalIdentity` stay null/unverified until O-S5-02 and O-S5-03 are resolved; consumers omit the surface instead of rendering a placeholder.
- **Keep PWA policy here.** Paths, scope, start URL, display mode, cache/update/lock names and token mappings live in `site.pwa`; approved icon references live in `site.assets.pwaIcons` and stay empty until O-S5-02. No app hardcodes them, and no placeholder icon, color or copy is added here.
- **Name things once.** When a term is settled, add it to `GLOSSARY.md`.
- **Curated Link visuals stay here.** `link-visuals.ts` is the single `linkIconKeys` allow-list; components and renderers map every key to `@saas/ui/icons`, never invent a second icon list.
- **Schedule input bounds stay here.** `limits.schedule` holds the D237 schedule input and creator-zone identifier caps; the contract and editor read them instead of writing literals.
- **Provider-embed policy stays here.** `provider-embeds.ts` is the single D236 allow-list of approved HTTPS share hosts, canonical origins, official embed origins and derived frame origins; the parser, handoff, CSP consumers and public-host activation read it instead of hardcoding provider hosts or iframe URLs (T06.07).
- **Public cache permission stays here.** `public-cache.ts` owns the deploy-versioned profile cache key, short deploy-id normalization (`normalizeDeployId`: full hex commit IDs shortened to `limits.cache.deployIdLength`, missing values fall back to `limits.cache.deployIdFallback`), source/campaign query normalization (`src`, `fbclid`, `igsh`, `utm_*`), the five-minute verified-public permission policy (including inherited `Age`, renewal only after a fresh successful verification, and edge TTL bounded by the next visibility transition) and its `Cache-Control`/CDN/surrogate header decisions. Hosts consume it; never duplicate the ceiling, deploy-id normalization or header strings in an app. Deployed Cloudflare HIT/MISS and `cf-cache-status` evidence belongs to Spec 7 release proof, not this package.
- **Shared header/CSP policy stays here.** `headers.ts` is the one implementation of `securityHeaders` and `contentSecurityPolicy`; `@saas/security` re-exports it and hosts with a narrower boundary import it directly. Keep `script-src 'self'` (no inline script allowance), emit `frame-src` only for exact approved origins, and never add a wildcard or default frame allowance.
