# Working in `@saas/config`

## What this package owns

Every product decision that can change: site metadata, plans, routes, limits, defaults, PWA policy and the social network destination policy.

The page-document content bounds (D233), Pages management bounds (D234) and editor recovery/backup bounds (`limits.editor`, D231–D232) live in `limits.ts`; the `/pages/:pageId/edit` app route lives in `routes.ts` (T06.03).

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
- **Publish-pipeline bounds stay here.** `limits.publish` owns the 60-second automatic publication attempt budget, the five-minute public HTML permission bound, the 6-hour destination recheck interval and the 24-hour destination evidence expiry; `apps/api` and later public-route code read these values instead of writing literals (T07.02).
- **Public cache permission stays here.** `public-cache.ts` owns the deploy-versioned profile cache key, short deploy-id normalization (`normalizeDeployId`: full hex commit IDs shortened to `limits.cache.deployIdLength`, missing values fall back to `limits.cache.deployIdFallback`), source/campaign query normalization (`src`, `fbclid`, `igsh`, `utm_*`), the five-minute verified-public permission policy (including inherited `Age`, renewal only after a fresh successful verification, and edge TTL bounded by the next visibility transition) and its `Cache-Control`/CDN/surrogate header decisions (T07.01, D134).
- **Shared header/CSP policy stays here.** `headers.ts` is the one implementation of `securityHeaders` and `contentSecurityPolicy`; `@saas/security` re-exports it and hosts with a narrower boundary import it directly. Keep `script-src 'self'` (no inline script allowance), emit `frame-src` only for exact approved origins, and never add a wildcard or default frame allowance (T07.01).
- **Short-link policy stays here.** `short-links.ts` owns the normalized source categories, attribution tokens, referrer hosts, in-app user-agent tokens and bot user-agent tokens; `limits.shortLinks` owns the code length, lookup cache TTL, allocation attempts, safety recheck/verdict windows and signal cap. The redirect path reads them instead of writing literals (T07.03, T14.04).
- **Link-preview bounds stay here.** `limits.linkPreview` owns the one-hour metadata and robots permission caches, the manual refresh allowance (1 per minute per creator/destination, 30 per creator per rolling hour), the separate automatic rolling-hour ceiling (60 per creator), and the shared guarded-fetch deadline, 2 MiB response cap and 3-hop limit. Preview titles reuse `limits.text.linkTitle`; no app or package writes these as literals (T07.04).
- **Link-safety thresholds stay here.** `limits.safety` owns recheck/supplemental crons, degradation windows, primary list freshness ceilings, appeal note/decision/reason bounds and batch sizes; `site.endpoints.webRisk` owns the Web Risk API default base URL (T07.05).
- **QR export policy stays here.** `qr.ts` is the single source for SVG/PNG formats, the SVG namespace, the PNG size presets (256, 512 default, 1024), M error correction, the four-module quiet-zone floor, black/white colors and the `src=qr` attribution values; `limits.qr` owns payload/output/filename bounds and the render-cache ceiling/TTL. API generation and dashboard choices read them instead of writing literals (T07.07).
- **Public cache-key normalization stays here.** `public-cache.ts` owns the normalized source/campaign parameters (`src`, `fbclid`, `igsh`, `utm_*`), deploy-versioned profile cache key, five-minute verified-public permission and headers; purge and HTML cache paths share it so tagged and untagged requests share HTML while visitor attribution stays in the request URL (T07.01, T07.07).
