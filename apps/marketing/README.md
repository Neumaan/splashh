# `@saas/marketing`

Public Astro site, deployed to Cloudflare Workers.

It serves the landing page, blog, feature pages, and the creator profile at `/{slug}`. The profile is the only route with `prerender = false`; everything else is static and cached at the edge.

## Status

Shell implemented (`stub: true` remains until the content tickets land). `BaseLayout.astro` owns the document shell: config language/direction, D206 prepaint and focus/visibility sync, SEO/canonical/social metadata, optional approved assets, optional verified legal identity, skip link, `<main>` target, header, footer and the 404/500 pages. The header and responsive native disclosure menu share one navigation registry (`src/lib/navigation.ts`), and the footer lists only working destinations plus the configured support address. The public root stays `noindex` with no invented landing copy until T05.10 supplies approved content; blog, feature, pricing and legal pages arrive with T05.11-T05.14.

## Shell

`src/layouts/BaseLayout.astro` wraps every marketing page in the shared header, skip link and footer. `src/components/DocumentHead.astro` owns the common charset/viewport/color-scheme/title/description/robots tags plus a slot for page-specific metadata; both document shells use it. The marketing layout derives `lang`/`dir` from `site.languages` (`en`/`ltr`), canonical path, Open Graph/Twitter tags, favicons and JSON-LD from `src/lib/seo.ts`; a missing `site.assets` entry or unverified `site.legalIdentity` simply omits that tag (D219, D220). `src/lib/i18n.ts` exposes `marketingTranslator` and `en-US` `marketingFormatters` via `@saas/i18n` with unprefixed routes and no language switcher while English is the only supported language (D207). `src/pages/404.astro` and `src/pages/500.astro` use the same shell. `BaseLayout.astro` validates `PUBLIC_*` via `loadMarketingEnv()` at build/SSR time and invokes `startMarketingBrowserSentry()` (`sentry.client.config.ts`), which requires `PUBLIC_SENTRY_DSN` in deployed production and dynamically loads the lightweight `safeFetch` Sentry envelope client (`src/observability/sentry-browser.ts`) so cold-load JS stays inside the 20 KiB ceiling even with Sentry active; Worker monitoring remains enabled via `@sentry/astro`, and both share `src/observability/scrub.ts`. The theme prepaint script runs synchronously before paint and `subscribeThemeSync` keeps the shared preference cookie synchronized on `cookieStore` changes, focus, visibility, `pageshow`, and `popstate` (D206); the mobile menu is a native `<details>` disclosure with Escape/outside-click handling.

`src/components/StorageNotice.astro` plus the layout's `storage-notice` slot are presentation hooks only. Spec 15 supplies the approved disclosure copy, categories and choices; nothing renders while that decision is open (D224).

## Features templates

`src/lib/features.ts`, `src/components/FeaturesOverview.astro`, `src/components/FeatureDetail.astro` and `src/components/FeatureCtaBand.astro` provide the shared T05.11 overview and feature-detail presentation templates inside `BaseLayout.astro`. They define the five phase-one areas (`pages`, `newsletter`, `quizzes`, `booking`, `analytics`), validate caller-supplied catalog entries (non-empty copy, explicit positive image dimensions when present, and valid cross-links without self-references), and emit zero additional client JavaScript. Structural template headings and breadcrumb/action patterns live in `src/messages/en.json` under `features.*`, while all product claims, positioning, and imagery stay caller-supplied. Production `/features` routes, `packages/config/routes.ts`, and `src/lib/navigation.ts` stay untouched until `T16.01` (`O-S5-05`), `O-S5-02`, and the owning feature capabilities ship.

`pnpm exec playwright test --config playwright.features.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/features` (inheriting production CSS, integrations, and `@astrojs/sitemap`) and checks the overview, all five detail pages, sitemap inclusion, sized visuals, null-image / explicit-`noindex` handling, keyboard targets, light/dark reflow with doubled computed text, axe, and cold-load budgets without adding routes to `src/pages`.

## Pricing template

`src/lib/pricing.ts` and `src/components/PricingPage.astro` provide the config-driven T05.12 single-plan pricing presentation template inside `BaseLayout.astro`. `buildPricingViewModel` reads `plans.pro` from `@saas/config/plans` (or a caller-supplied `Plan` configuration for tests), formats monthly and yearly prices, monthly-equivalent yearly pricing, and quotas in `en-US` via `marketingFormatters`, and renders message-layer tax, adaptive-currency, interval, and no-trial labels from `src/messages/en.json` (`pricing.*`) alongside caller-supplied signup CTA and billing FAQ items (no free plan, trial, comparison table, or frontend exchange-rate converter). Production `/pricing` routes, `packages/config/routes.ts`, and `src/lib/navigation.ts` stay untouched until `T13.01` and `O-S5-05` (`T16.01`/`T15.06`) resolve.

`pnpm exec playwright test --config playwright.pricing.config.ts` from the repository root builds a separate test-only Astro application under `tests/fixtures/pricing` (inheriting production CSS, integrations, and `@astrojs/sitemap`) and checks default `plans.pro` rendering, an alternate sample-config route, sitemap inclusion, signup CTA links, keyboard target sizing, light/dark reflow with doubled computed text, axe WCAG 2.2 AA, and cold-load budgets without adding routes to `src/pages`.

## Legal and contact templates

`src/lib/legal.ts`, `src/components/LegalDocument.astro`, `src/components/ContactPage.astro`, `src/components/SupportContact.astro` and `src/components/LegalSectionList.astro` provide the T05.14 long-text legal and contact presentation slice inside `BaseLayout.astro`. The legal vocabulary covers Terms, Privacy, Content, Cookie and Refund (`LEGAL_DOCUMENT_KINDS`); validation rejects blank copy, malformed or impossible effective dates, unsafe section ids, duplicate section ids/hrefs and unsafe link schemes (`javascript:`, `data:`, `vbscript:`). `buildLegalDocumentViewModel` formats the effective date as `en-US` UTC (for example `December 1, 2026`) plus catalog structural labels (`legal.*`), renders an in-page table of contents, related-document links and section anchors, and uses `<time datetime>` for the effective date. `buildContactViewModel` exposes caller-supplied contact sections plus the configured `site.supportEmail` `mailto:` link (`contact.supportHeading`). `resolveVerifiedLegalIdentity` (shared with `SiteFooter.astro` with no behavior change) renders a legal name and postal address only when both the verified flag and trimmed fields are complete; production keeps `site.legalIdentity` unverified and omits the address. Print styles in `src/styles/global.css` hide the shell header, footer and skip link via the `data-site-header`, `data-site-footer` and `data-skip-link` attributes and render black-on-white content in both themes. The templates emit zero client JavaScript, use token-backed styling and keep a `65ch` reading measure. Production `/terms`, `/privacy`, `/content`, `/cookie`, `/refund` and `/contact` routes, `packages/config/routes.ts` and `src/lib/navigation.ts` stay untouched until `T15.06` (`O-S5-05`) approves legal/contact copy and version policy and `O-S5-03` verifies the operator identity.

`pnpm exec playwright test --config playwright.legal.config.ts --project=legal-chromium --project=legal-firefox` from the repository root builds a separate test-only Astro application under `tests/fixtures/legal` (inheriting production CSS, integrations and `@astrojs/sitemap`) and checks all five document routes, the Contact route, an explicit-`noindex` verified-identity route, test-only fixture copy, sitemap inclusion/exclusion, table-of-contents anchors, related links, support email, print media, keyboard/focus and 44px targets under forced colors, light/dark reflow at 320/360/768/1280 with doubled computed text, axe WCAG 2.2 AA and cold-load budgets without adding routes to `src/pages`.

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
- Zero JavaScript on profile pages. A click is counted by the API on `/l/{nanoid}`, not by a beacon.

## Deploy

`wrangler.jsonc` declares the Worker, the `ASSETS` binding and the custom domain. The domain is `example.com` until the real one is known.

## Entry points

| Export path       | File                    |
| ----------------- | ----------------------- |
| `@saas/marketing` | `src/pages/index.astro` |

## Config keys

`PUBLIC_SITE_URL`, `PUBLIC_API_URL`, `PUBLIC_SENTRY_DSN`, `PUBLIC_SENTRY_RELEASE` - validated in `src/env.ts` before the Worker boots. Only PUBLIC_ variables reach the bundle. Product URLs come from `@saas/config`, not from literals in components. The browser refuses to start Sentry in production on the configured host without a DSN; a localhost preview of the same build stays optional. The Worker DSN is enforced by provisioning because that config also runs during prerender (D153).
