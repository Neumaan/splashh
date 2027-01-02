# `@saas/marketing`

Public Astro site, deployed to Cloudflare Workers.

It serves the landing page, blog, feature pages, the creator profile at `/@{slug}` and the visitor report page at `/report`. The profile and report routes use `prerender = false`; everything else is static and cached at the edge.

## Status

Shell implemented (`stub: true` remains until the content tickets land). `BaseLayout.astro` owns the marketing document shell: config language/direction, D206 prepaint and focus/visibility sync, SEO/canonical/social metadata, optional approved assets, optional verified legal identity, skip link, `<main>` target, header, footer and the 404/500 pages. The header and responsive native disclosure menu share one navigation registry (`src/lib/navigation.ts`), and the footer lists only working destinations plus the configured support address. The public root stays `noindex` with no invented landing copy until T05.10 supplies approved content; blog, feature, pricing and legal pages arrive with T05.11-T05.14. Spec 7 T07.01 adds the live server-rendered public profile at `/@{slug}` with its dedicated zero-marketing-JS `ProfileLayout`, shared renderer, strict API snapshot read, cache/CSP headers and first-party page-view beacon (see below); snapshot publication/purge orchestration remains T07.02, theme JSON/presets T08.01, provider consent O-S6-02 and beacon collection T14.05. Spec 8 T08.02 adds the first-party scene timing script (`src/components/ScenePhase.astro`): rendered only when the published document declares a visitor-local scene, it flips the declared static Day fallback to the visitor's own phase from the config-owned Day-window data attributes — no dependencies, requests or visitor storage, complete built asset within the 1024 gzip-byte `limits.publicScene` budget, switching without animation and rechecking at visible boundaries, on focus and on page restoration.

## Shell

`src/layouts/BaseLayout.astro` wraps every marketing page in the shared header, skip link and footer; the public profile is the intentional exception and uses the dedicated `ProfileLayout.astro` (no marketing chrome, theme scripts or client Sentry). `src/components/DocumentHead.astro` owns the common charset/viewport/color-scheme/title/description/robots tags plus a slot for page-specific metadata; both document shells use it. The marketing layout derives `lang`/`dir` from `site.languages` (`en`/`ltr`), canonical path, Open Graph/Twitter tags, favicons and JSON-LD from `src/lib/seo.ts`; a missing `site.assets` entry or unverified `site.legalIdentity` simply omits that tag (D219, D220). `src/lib/i18n.ts` exposes `marketingTranslator` and `en-US` `marketingFormatters` via `@saas/i18n` with unprefixed routes and no language switcher while English is the only supported language (D207). `src/pages/404.astro` and `src/pages/500.astro` use the same shell. `BaseLayout.astro` validates `PUBLIC_*` via `loadMarketingEnv()` at build/SSR time and invokes `startMarketingBrowserSentry()` (`sentry.client.config.ts`), which requires `PUBLIC_SENTRY_DSN` in deployed production and dynamically loads the lightweight `safeFetch` Sentry envelope client (`src/observability/sentry-browser.ts`) so cold-load JS stays inside the 20 KiB ceiling even with Sentry active; Worker monitoring remains enabled via `@sentry/astro`, and both share `src/observability/scrub.ts`. The theme prepaint script runs synchronously before paint and `subscribeThemeSync` keeps the shared preference cookie synchronized on `cookieStore` changes, focus, visibility, `pageshow`, and `popstate` (D206); the mobile menu is a native `<details>` disclosure with Escape/outside-click handling.

`src/components/StorageNotice.astro` plus the layout's `storage-notice` slot are presentation hooks only. Spec 15 supplies the approved disclosure copy, categories and choices; nothing renders while that decision is open (D224).

## Localization fixture

`src/lib/i18n.ts` exposes the surface-owned `src/messages/en.json` catalog, `marketingTranslator` and `en-US` `marketingFormatters` through the root `@saas/i18n` API with unprefixed routes and no language switcher while English is the only supported language (D207, D208, D226). `tests/i18n-astro.test.ts` compiles the separate test-only Astro application under `tests/fixtures/i18n` with `astro build` and checks fixture-owned ICU interpolation/plurals, rich-text slots rendered as caller elements, escaped script-like values, explicit `en-US` `Intl` output, and independent English/pseudo translators rendered side by side without global mutable request-locale state while runtime `site.languages` stays English-only. The fixture copy and pseudo-locale configuration live only under `tests/fixtures/i18n` and never enter `src/pages` or the deployment. `@saas/email` remains a scaffold; its future templates consume the same Node-safe root API without React, as exercised by the core Node SSR tests in `packages/i18n/tests`.

## Language, locale and timezone (T05.16)

- Both document shells (`src/layouts/BaseLayout.astro`, `src/layouts/UtilityLayout.astro`) bind `<html lang={site.languages.default} dir={site.languages.direction}>` from `@saas/config/site` (`en`/`ltr`). All marketing and utility routes stay unprefixed, and `buildMarketingSeo()` emits no `hreflang` alternate URLs while English is the only supported language (D207).
- The header, responsive menu, footer, navigation registry and neutral utility shell contain no language switcher; no multilingual or RTL promise ships. English remains the default and fallback; pseudo-locales and second-language/RTL catalogs stay in test-only fixtures under `tests/` and never mutate runtime `site.languages` or enter `src/pages`.
- `marketingTranslator`, `marketingFormatters`, footer numbering and legal/pricing date output use explicit `en-US` `Intl` formatting with `UTC` or caller-supplied IANA zones, matching server/client formatter behavior from `@saas/i18n`; no host-default locale or localized database preference field is used.

## Features templates

`src/lib/features.ts`, `src/components/FeaturesOverview.astro`, `src/components/FeatureDetail.astro` and `src/components/FeatureCtaBand.astro` provide the shared T05.11 overview and feature-detail presentation templates inside `BaseLayout.astro`. They define the five phase-one areas (`pages`, `newsletter`, `quizzes`, `booking`, `analytics`), validate caller-supplied catalog entries (non-empty copy, explicit positive image dimensions when present, and valid cross-links without self-references), and emit zero additional client JavaScript. Structural template headings and breadcrumb/action patterns live in `src/messages/en.json` under `features.*`, while all product claims, positioning, and imagery stay caller-supplied. Production `/features` routes, `packages/config/routes.ts`, and `src/lib/navigation.ts` stay untouched until `T16.01` (`O-S5-05`), `O-S5-02`, and the owning feature capabilities ship.

`pnpm exec playwright test --config playwright.features.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/features` (inheriting production CSS, integrations, and `@astrojs/sitemap`) and checks the overview, all five detail pages, sitemap inclusion, sized visuals, null-image / explicit-`noindex` handling, keyboard targets, light/dark reflow with doubled computed text, axe, and cold-load budgets without adding routes to `src/pages`.

## Pricing template

`src/lib/pricing.ts` and `src/components/PricingPage.astro` provide the config-driven T05.12 single-plan pricing presentation template inside `BaseLayout.astro`. `buildPricingViewModel` reads `plans.pro` from `@saas/config/plans` (or a caller-supplied `Plan` configuration for tests), formats monthly and yearly prices, monthly-equivalent yearly pricing, and quotas in `en-US` via `marketingFormatters`, and renders message-layer tax, adaptive-currency, interval, and no-trial labels from `src/messages/en.json` (`pricing.*`) alongside caller-supplied signup CTA and billing FAQ items (no free plan, trial, comparison table, or frontend exchange-rate converter). Production `/pricing` routes, `packages/config/routes.ts`, and `src/lib/navigation.ts` stay untouched until `T13.01` and `O-S5-05` (`T16.01`/`T15.06`) resolve.

`pnpm exec playwright test --config playwright.pricing.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/pricing` (inheriting production CSS, integrations, and `@astrojs/sitemap`) and checks default `plans.pro` rendering, an alternate sample-config route, sitemap inclusion, signup CTA links, keyboard target sizing, light/dark reflow with doubled computed text, axe WCAG 2.2 AA, and cold-load budgets without adding routes to `src/pages`.

## Blog templates

`src/content.config.ts` defines the production Astro `blog` MDX collection with the shared Zod schema in `src/lib/blog-schema.ts` (title, description, `publishedAt`, optional `updatedAt`/`category`/`author`/`cover`, `draft` default `false`, `topics` default `[]`, trimmed non-empty length limits, positive integer cover dimensions). Production `src/content/blog/` stays empty: no sample post or asset ships to satisfy acceptance. Spec 16 owns authors, categories, topics, scheduling, and content; publishing `/blog`, `/rss.xml`, or navigation links waits on `T16.01` (`O-S5-05`) and approved content/assets/review.

`src/lib/blog.ts` holds the pure template contract: `toBlogPost` projection, publication filtering (`draft` excluded and `publishedAt <= now` with injectable `now`), deterministic newest-first sorting (slug tie-break), pagination with caller-supplied explicit `pageSize` (no invented default) plus a caller-href pagination link model, Unicode-aware category grouping with deterministic collision-free slugs, related-post selection (shared category weight 2, each shared topic weight 1; excludes self/drafts/future; newest then slug tie-break), `en-US` UTC long date formatting through `marketingFormatters`, table-of-contents projection from rendered MDX headings, and reading-time estimation from an MDX body with a caller-supplied `wordsPerMinute` (no hardcoded production rate). Helpers own no production route literals. `src/lib/blog-rss.ts` builds XML-escaped RSS 2.0 from caller-supplied absolute item/site/self URLs and language: atom self link, RFC 822 `pubDate`, escaped descriptions, optional categories, and deterministic order; it rejects empty required fields, relative/non-HTTP links, and invalid dates, and never reads the clock.

`src/components/BlogIndex.astro`, `BlogCategory.astro`, `BlogPost.astro`, `BlogPostCard.astro`, `BlogPostGrid.astro`, `BlogPagination.astro`, `BlogCategories.astro`, and `BlogRelatedPosts.astro` provide the presentation templates inside `BaseLayout.astro` with zero new client JavaScript. Structural copy (headings, labels, breadcrumbs, pagination, RSS, related, table of contents, share heading, reading time, empty states) lives in `src/messages/en.json` under `blog.*`; titles, descriptions, dates, categories, topics, authors, bodies, heading data, reading time, and approved share links stay caller/MDX-supplied. Links use the shared 44px target minimum and token focus styles. `src/lib/seo.ts` and `BaseLayout.astro` add optional article Open Graph metadata (`article:published_time`, `article:modified_time` when present, `article:section`, `article:tag`, `article:author`) and a typed RSS `<link rel="alternate" type="application/rss+xml">` head link without changing existing SEO output; a consuming post page passes an approved cover as the per-post social image (`image={post.cover}`) or omits it. `src/styles/global.css` constrains `.blog-prose` to 65ch, removes italics, keeps text at token sizes (never below 12px), and adds print styles that hide printable blog chrome, force black text on white backgrounds (including syntax-highlighted code), and underline links with their destination while reusing the scoped `data-print-surface` shell-hiding rules.

`pnpm exec playwright test --config playwright.blog.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/blog` (own `astro.config.mjs`, `content.config.ts` importing the production schema, fixture MDX samples, fixture cover SVG, and fixture pages for `/blog/`, `/blog/page/[page]/`, `/blog/[slug]/`, `/blog/category/[category]/`, `/rss.xml`, and a real `/404`) and checks index pagination and links, categories, post metadata including cover social image, readable prose plus table of contents/reading time/share links and print treatment, draft/future/unknown 404s with sitemap/RSS exclusion, category pages, related posts, keyboard/focus/44px targets, forced colors/reduced motion, 320/360/768/1280 reflow with doubled computed text, axe WCAG 2.2 AA, and cold-load budgets without adding production routes. `tests/blog.test.ts` covers schema validation, filtering, ordering, pagination, categories, related selection, date formatting, table of contents, reading time, RSS, metadata projection, and the empty production content boundary.

## Legal and contact templates

`src/lib/legal.ts`, `src/components/LegalDocument.astro`, `src/components/LegalDocumentView.astro`, `src/components/ContactPage.astro`, `src/components/SupportContact.astro`, `src/components/LegalSectionList.astro` and `src/components/TextLink.astro` provide the T05.14 long-text legal and contact presentation slice inside `BaseLayout.astro`. The legal vocabulary covers Terms, Privacy, Content, Cookie and Refund (`LEGAL_DOCUMENT_KINDS`); validation rejects blank or over-length copy (reusing config-owned `limits.text.*` and `limits.ops.errorMaxChars` ceilings), malformed or impossible effective dates, unsafe section ids, duplicate section ids/hrefs and unsafe link schemes (`javascript:`, `data:`, `vbscript:` after stripping C0 control characters, DEL and whitespace) through shared `BadRequestError`/`AppError`. `buildLegalDocumentViewModel` formats the effective date as `en-US` UTC (for example `December 1, 2026`) plus catalog structural labels (`legal.*`), and generated section/heading ids are prefixed (`legal-section-*`, `legal-heading-*`) so caller ids cannot collide with layout or fixed heading ids; the view renders an in-page table of contents, related-document links and section anchors, and uses `<time datetime>` for the effective date. `buildContactViewModel` exposes caller-supplied contact sections plus the configured `site.supportEmail` `mailto:` link (`contact.supportHeading`). Production templates read operator identity from `@saas/config/site` only via `resolveVerifiedLegalIdentity` (shared with `SiteFooter.astro` with no behavior change), which renders a legal name and postal address only when both the verified flag and trimmed fields are complete; production keeps `site.legalIdentity` unverified and omits the address. `LegalDocument.astro` is the production wrapper around the presentational `LegalDocumentView.astro`; the isolated fixture verified route renders the view with test-only identity. Scoped print styles in `src/styles/global.css` apply only to `body`/`html` containing a `data-print-surface` article, hide the shell header, footer and skip link via the `data-site-header`, `data-site-footer` and `data-skip-link` attributes, and use the fixed `--color-print-bg`/`--color-print-ink` tokens from `@saas/ui/tokens.css` so legal/contact pages print black-on-white in both themes while unrelated marketing pages stay unchanged. The templates emit zero client JavaScript, use shared `TextLink.astro` for 44px token-backed links and keep a `65ch` reading measure. Production `/terms`, `/privacy`, `/content`, `/cookie`, `/refund` and `/contact` routes, `packages/config/routes.ts` and `src/lib/navigation.ts` stay untouched until `T15.06` (`O-S5-05`) approves legal/contact copy and version policy and `O-S5-03` verifies the operator identity.

`pnpm exec playwright test --config playwright.legal.config.ts --project=legal-chromium --project=legal-firefox` from the repository root builds a separate test-only Astro application under `tests/fixtures/legal` (inheriting production CSS, integrations and `@astrojs/sitemap`) and checks all five document routes, the Contact route, an explicit-`noindex` verified-identity route, test-only fixture copy, sitemap inclusion/exclusion, prefixed table-of-contents anchors, related links, support email, print media, keyboard/focus and 44px targets under forced colors, light/dark reflow at 320/360/768/1280 with doubled computed text and axe WCAG 2.2 AA across every implemented fixture route, and cold-load budgets without adding routes to `src/pages`.

## Public profile (T07.01, D134, D223)

`src/pages/@[slug].astro` (`export const prerender = false`) is one of the two
SSR routes (with the T07.06 `/report` page). It loads typed env (`loadMarketingEnv()`), reads the strict public
snapshot from `GET ${PUBLIC_API_URL}/api/public/pages?slug=...` through
`safeFetch` (`src/lib/profile.ts`), validates it with
`publicPageSnapshotSchema` including slug match, and renders the shared
`PageRenderer` server-side through `@astrojs/react` with no hydration. Missing,
unpublished or malformed snapshots return strict `404`; upstream failures return
`503`; both carry `Cache-Control: no-store` and the security/CSP baseline, and
no old HTML is served after failed verification. Success responses use
`@saas/config/headers` + `@saas/config/public-cache`: `script-src 'self'` with
no inline scripts or `frame-src` until O-S6-02, `Cache-Control: max-age=0,
must-revalidate`, no `Set-Cookie` and no unnecessary `Vary`, inherited `Age`
charged against `limits.cache.verifiedPublicCeilingSeconds` (300s), and
CDN/surrogate TTL bounded by that ceiling, the configured edge TTL and the next
block visibility transition.

`src/middleware.ts` and `src/lib/profile-cache.ts` add the explicit Cloudflare
Cache API layer (ADR 0006: a Worker response is not cached merely by sending
headers). Only `/@{slug}` GET requests enter it. It stores only allowed 200 HTML
under the canonical deploy-versioned key from `publicProfileCacheKey` (using the
build-time `PUBLIC_DEPLOY_ID`) matching the API's purge-by-URL key. Each copy
carries internal verification/transition metadata; hits are re-evaluated against
the five-minute verified-public permission and visibility transition (accounting
for inherited cached `Age`, fail-closed) and expired/corrupt copies are deleted
and re-rendered from a fresh API read. 404/503 refusals are never stored;
internal metadata, `Set-Cookie` and `Vary` are stripped before a response reaches
visitors. Local tests inject an in-memory cache; deployed Cloudflare
HIT/MISS/`cf-cache-status` and purge-by-URL evidence remain open.

`src/layouts/ProfileLayout.astro` is the dedicated document shell: `DocumentHead`,
skip link and `<main>` only, no marketing header/footer, theme prepaint/sync,
client Sentry or `BaseLayout` scripts. `src/lib/profile-registry.tsx` reuses the
renderer's default block renderers and replaces Video/Music with fail-closed
`EmbedActivationView` (`data-consent="denied"`, no iframe, canonical provider
link) driven by `src/lib/embed-activation.ts`; production consent stays denied
until O-S6-02. `src/lib/profile.ts` maps catalog labels (`profile.*` plus shared
`embed.*`, including the T08.04 carousel labels: the region name, Previous/Next
and the position template whose `{position}`/`{count}` tokens the renderer
substitutes) and implements the header policy; the theme prop is the allowlisted
CSS-variable seam pending T08.01; T07.02 owns writing snapshots and purge
orchestration.

`src/components/ProfileBeacon.astro` is a processed external first-party script
(`astro.config.mjs` sets `assetsInlineLimit: 0`) with no runtime dependencies,
cookies, storage or third-party code; the complete built asset including
wrappers stays within `limits.publicBeacon.maxScriptGzipBytes` (1024 gzip
bytes, D223). It sends one `{ slug, source }` request to
`POST /api/public/page-views` only when an eligible public document first
becomes visible: foreground load/reload once, background waits, unused
prerenders/speculation/prefetch zero, an activated prerender counts once when
it becomes visible, returning to an already-counted document adds zero
(including BFCache restores), and rendering never waits for analytics. Arrival attribution preserves `src` (fallback
`utm_source`); collector/dedup/visitor keys/timezone buckets remain T14.05.
Never add inline scripts or marketing shell scripts to the profile.

`tests/profile.test.tsx` covers helpers, headers/CSP, escaping, theme seam,
fail-closed embeds, split layout and source contracts. `tests/fixtures/profile`
is a separate test-only Astro application compiling the production layout,
registry, beacon and activation at `/@asha`; `tests/profile-astro.test.ts`
checks built HTML/JS/CSS (escaped output, external scripts, beacon gzip budget, the visitor-local scene page at `/@sunset` with its static Day fallback, both phase rules and the scene script gzip budget,
CSS order). `e2e/profile.spec.ts` runs through the fixture projects and observes
real browser provider network and beacon requests for
foreground/background/reload/prerender/BFCache/non-blocking behavior and
responsive layout. These local tests do not prove deployed Cloudflare
HIT/MISS/`cf-cache-status`, real-device or in-app-browser behavior, or provider
consent (O-S6-02). `tests/profile-cache.test.ts` covers the explicit cache
layer's HIT/MISS, source-normalized shared entries, t0/t0+4m/t0+5m permission,
visibility transitions and malformed metadata; a local Worker run with a stub
API is not deployed evidence. T07.02 and T08.01 remain open dependencies.

## Self-hosted public fonts (T08.03, CUS-03)

Published profiles load the curated font families self-hosted: `@saas/ui/fonts.css`
(imported through `src/styles/global.css` into `ProfileLayout`) registers the
delivered families with `@font-face` unicode-range rules, so a cold load fetches
only the same-origin latin subsets the rendered text resolves to — never a
third-party font host. The library (six confirmed families), delivery flags,
measured subset bytes and licence paths are owned by `@saas/config/fonts`
(`curatedFontFamilies`, `curatedFontFaces`, `curatedFontLicenceRecords`); today
only the two platform faces (Bricolage Grotesque, DM Sans) ship, and the other
four families stay blocked until the written D54 licence exception is recorded
(O-S8-06). Every shipped family's OFL-1.1 record is served at its config-declared
path from `public/licenses/fonts/<family>/OFL.txt`.
`tests/profile-astro.test.ts` builds the profile fixture and measures the
emitted subset files against the registry values D223's
`limits.budgets.initialFontsKib` ceiling counts; `e2e/profile.spec.ts`
re-measures the real browser cold load and asserts same-origin latin-only font
requests, plus a mixed-script Devanagari fixture page (`/@deva`) proving
Devanagari content renders and wraps through the fallback stack.

## Visitor reports (T07.06)

`src/components/ReportControl.astro` renders the catalog-backed “Report this page” link in the `ProfileLayout` footer slot outside the creator-rendered surface, so creator custom CSS cannot hide or remove it. It links to `routes.marketing.report(slug)` (`/report?slug=...`). `src/pages/report.astro` (`prerender = false`) resolves the request through `resolveReportPage` in `src/lib/report.ts`: it loads the strict public profile snapshot and the server-minted challenge from `GET /api/public/reports/token` (via `safeFetch`), renders `ReportPage.astro` only when both exist, and returns strict `no-store` 404/503 states otherwise (missing page vs unavailable intake stay distinct). `ReportPage.astro` is static SSR markup inside the neutral `UtilityLayout` with zero client JavaScript: a native `POST` form to `routes.api.publicReports()` carrying slug, revision id, submission token, timing token, honeypot, target (whole page/block/individual link from the rendered document), configured categories, 2000-character-capped optional details, optional email and follow-up guidance; the approved prohibited-content policy copy comes from `src/messages/en.json` under `report.*`. The middleware caches only `/@{slug}`; `/report` always sets `no-store`, the shared security headers and a CSP whose `form-action` permits the configured API origin. `tests/report.test.ts` covers the catalog helpers and snapshot-then-challenge resolution; `tests/fixtures/report` + `tests/report-astro.test.ts` compile the production component and verify the zero-script native form fields, configured categories/limits, explicit no-form states and report footer control; `tests/profile-astro.test.ts` asserts the footer control renders outside the creator surface. Deployed provider/browser report flow evidence remains open with T14.01-T14.04.

## Provider embed activation (T06.07)

`src/components/EmbedActivation.astro`, `src/lib/embed.ts` and the `embed.*` keys in `src/messages/en.json` provide the D20/D236 public-host seam for one validated `EmbedBlockHandoff` from `@saas/api-contract` (`embedBlockHandoff`/`embedBlockHandoffSchema`). The component renders server HTML only: a `role="group"` region with an accessible provider-specific title, a local placeholder panel, an activation button and the persistent canonical provider link. The feature-local vanilla script adds the official iframe only after a visitor click, only when the host supplied `data-consent="granted"`, and only after re-checking HTTPS and an exact `frameOrigin` in `@saas/config/provider-embeds`' `providerEmbedFrameOrigins`; it never uses a host player SDK or React hydration and requests no provider asset before activation.

`consentGranted` defaults to `false` (fail closed). Spec 15 has not approved the applicable provider-disclosure/consent categories, copy or pre-activation mechanism (`O-S6-02`), so no production route grants consent and the component renders the local placeholder plus the canonical provider link with zero provider network activity. The scoped CSP helper (`contentSecurityPolicy` with optional exact `frameSources`) emits `frame-src` only for the exact `providerEmbedFrameOrigins`; the fixture demonstrates the same policy in a meta tag. `tests/embed.test.ts` checks the catalog-to-provider mapping. `pnpm exec playwright test --config playwright.embed.config.ts` builds the separate test-only application under `tests/fixtures/embed` and, with `e2e/embed.spec.ts`, observes real browser network activity in Chromium/Firefox/WebKit: the denied fixture keeps zero provider requests before and after activation and keeps the provider link visible; the test-only granted fixture activates the official iframe only after keyboard/click action; the standalone preview entry renders embed blocks inert with zero provider requests. The fixture's granted state is test-only, not a production consent policy, and fixture results do not prove a consuming public route (Spec 7 owns that integration).

## Utility template

`src/layouts/UtilityLayout.astro` and `src/components/UtilityState.astro` provide the phase-one neutral template for standalone transactional pages (sharing `DocumentHead.astro` with the marketing shell) (signup, confirmation, quiz, booking, unsubscribe, download). It is deliberately separate from the marketing shell: no header/nav, no theme prepaint/sync script, no creator theme or branding, and **zero client JavaScript**. Light/dark follows the platform tokens' `prefers-color-scheme` rules, so it needs no prepaint script to avoid a flash. Result states are `success`, `expired`, `used`, `error` and `rateLimited`, each mapped to catalog copy and a token-backed tone in `src/lib/utility.ts`. The public card uses the existing 28px radius, 26px title and 48px pill-action tokens. Its only product branding is the small catalog-backed “Made with” attribution below the card. Consuming flows must supply an explicit `noindex` boolean; the template chooses no indexing policy. Legal and report destinations are optional props until T05.14/T07.06 supply approved routes; they stay absent rather than pointing at a guessed URL (D218, D219, D220, D221). The consuming flows in Specs 9–12 add their page, action copy and real flow tests; the template alone does not close them.

`pnpm exec playwright test --config playwright.utility.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/utility` and checks the real layout/state components. Its config inherits the production integrations and CSS; only the Worker adapter is omitted for static fixture serving. These routes never enter the production `src/pages` tree or deployment output. Every run builds this checkout rather than reusing a running fixture server. The focused command and regular end-to-end gate share Chromium/Firefox/WebKit projects: five states in light/dark, axe, 320/360/768/1280 reflow, verified doubled computed text sizes (a simulation, not actual browser text resizing), optional slots, keyboard/focus and Enter activation of real fixture destinations, initial resource budgets and zero client JavaScript. Legal/report links use the public-card recipe's underlined secondary-link style. Actual 400% browser zoom, assistive-technology/device tests and visual approval remain separate release evidence.

`404.astro` is the built unknown-route document. `500.astro` remains prerendered: Astro's production error handler can retrieve it through the Cloudflare adapter's `ASSETS` binding and preserve a real runtime error's 500 status, without adding another server-rendered page. Directly requesting a static error template does not prove this pipeline; a Worker integration check on a real runtime failure is still required. No production failure route is added for testing. Both error documents stay `noindex`.

`e2e/marketing-shell.spec.ts` checks metadata, Home recovery from an unknown route, the native menu's keyboard dismissal, visible focus and 44px shell targets. It also observes the first visible animation frame with an explicit theme cookie, exercises real second-tab focus synchronization, checks 320/360/768/1280 reflow in both modes with a doubled-computed-text simulation, and runs axe. The cold-load check records fetched scripts (including modulepreloads), stylesheets and fonts plus inline scripts, using gzip level 9 for JS/CSS and compressed font-file bytes against `limits.budgets`. Mandatory browser Sentry code is included in that budget; it is not removed or exempted to pass. These tests need the real build. They do not establish deployed compression, field LCP, actual browser zoom/text resizing, operator approval or manual/device acceptance.

## Run

```bash
pnpm --filter @saas/marketing dev
pnpm --filter @saas/marketing build
```

## Boundaries

- Workers runtime: no TCP sockets, no `pg`, no Node `fs`/`net`.
- Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- Public profile pages ship no marketing JavaScript or hydration. The only allowed scripts are same-origin external first-party assets: the approved `ProfileBeacon` (complete built asset within the 1024 gzip-byte ceiling, no dependencies/cookies/storage/third-party code) and the narrow D20/D236 `embed.*` feature-local activation script (no host player SDK and no React hydration), which must stay fail-closed until approved Spec 15 consent exists. A click is counted by the API on `/l/{nanoid}`, not by the beacon; the profile beacon only acknowledges an eligible visible page view (collection remains T14.05).

## Deploy

`wrangler.jsonc` declares the Worker, the `ASSETS` binding and the custom domain. The domain is `example.com` until the real one is known.

## Entry points

| Export path       | File                    |
| ----------------- | ----------------------- |
| `@saas/marketing` | `src/pages/index.astro` |

## Config keys

`PUBLIC_SITE_URL`, `PUBLIC_API_URL`, `PUBLIC_SENTRY_DSN`, `PUBLIC_SENTRY_RELEASE`, `PUBLIC_DEPLOY_ID` - validated in `src/env.ts` before the Worker boots. Only PUBLIC_ variables reach the bundle. `PUBLIC_DEPLOY_ID` is the short commit SHA injected by the deploy workflow and must match the API's normalized deploy id used for purge URLs (defaults to `unknown` locally). Product URLs come from `@saas/config`, not from literals in components. The browser refuses to start Sentry in production on the configured host without a DSN; a localhost preview of the same build stays optional. The Worker DSN is enforced by provisioning because that config also runs during prerender (D153).

The styled public-profile fixture is emitted at `asha-styled` alongside the base, font and scene fixtures.
