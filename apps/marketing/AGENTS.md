# Working in `@saas/marketing`

Astro site on Cloudflare Workers: landing, blog, and the public creator profile.

## What this package owns

The public Astro site: landing page, blog, server-rendered creator profile, the shared document shell (`src/layouts/BaseLayout.astro`), SEO projection (`src/lib/seo.ts`), the marketing navigation registry (`src/lib/navigation.ts`), the English catalog (`src/messages/en.json`), the storage-notice presentation hook, the shared features overview/detail templates (`src/components/FeaturesOverview.astro`, `src/components/FeatureDetail.astro`, `src/components/FeatureCtaBand.astro`, `src/lib/features.ts`), the config-driven single-plan pricing template (`src/components/PricingPage.astro`, `src/lib/pricing.ts`), the blog content collection schema/helpers/RSS builder/components (`src/content.config.ts`, `src/lib/blog-schema.ts`, `src/lib/blog.ts`, `src/lib/blog-rss.ts`, `src/components/Blog*.astro`, `src/content/blog/`), and the neutral public utility template (`src/layouts/UtilityLayout.astro`, `src/components/UtilityState.astro`, `src/lib/utility.ts`).

## What it must never do

- **Zero JS on profile pages.** No client islands on `/{slug}`. Clicks are counted by the API.
- **No server-only imports.** `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` are forbidden here and the boundary check enforces it.
- **No Node builtins.** `fs`, `net`, `pg` do not exist in the Workers runtime.
- **One server-rendered route.** Only the profile sets `prerender = false`; everything else is static.
- **No URLs from string literals.** Site and route values come from `@saas/config`; `PUBLIC_*` variables are validated in `src/env.ts`. `astro.config.mjs` reads the same config, not an `example.com` placeholder.
- **Sentry is required in production.** The browser config (`sentry.client.config.ts`) refuses a missing `PUBLIC_SENTRY_DSN` when the production build is served from the configured host; a localhost preview of that build is not a deployment. To stay inside the 20 KiB `ordinaryMarketingJsKib` cold-load budget (D223), `BaseLayout.astro` validates `PUBLIC_*` via `loadMarketingEnv()` at build/SSR time and loads the lightweight `safeFetch` envelope sender (`src/observability/sentry-browser.ts`) only when a DSN is configured. The Worker config (`sentry.server.config.ts`) continues using `@sentry/astro` during SSR/prerender and is enforced by `provision-check`. Both sides share `src/observability/scrub.ts` because `@saas/security` is forbidden here (D153, O-S3-07).
- **No `.astro` extension in a URL**, and no way to request a source file over HTTP.
- **Blog content lives in `src/content/blog/` as MDX (D33)**, not in the database.
- **One navigation registry.** `src/lib/navigation.ts` drives the header, responsive menu and footer; never add a link whose page or approved content does not exist.
- **Metadata is config-gated.** `src/lib/seo.ts` omits asset tags and organization JSON-LD until O-S5-02/O-S5-03 resolve; never insert a placeholder image, legal name or address.
- **Copy comes from the catalog.** All shell text lives in `src/messages/en.json`; no JSX/Astro literal copy and no language switcher while English is the only language.
- **Theme goes through `@saas/ui/theme` in the marketing shell.** Do not write `data-theme` or the preference cookie directly; prepaint must stay synchronous in `<head>`.
- **One page shell.** Every marketing page uses `BaseLayout`; 404 and 500 use the same header/footer, and the layout owns the only `<main>`. The common document head tags live in `DocumentHead.astro` and are shared by both document layouts.
- **Shell controls keep their target size when focused.** Header/footer links and the focused skip link use the shared 44px target token. Preserve header wrapping and text reflow when text is enlarged; test the open mobile menu as well as desktop navigation.
- **Static preview is not Worker acceptance.** `e2e/marketing-shell.spec.ts` checks built documents, keyboard/focus, theme frames/sync, reflow, axe and cold resource budgets. The preview server cannot prove Cloudflare's error pipeline, deployed compression, actual zoom, manual/device results or verified operator details. Keep those acceptance items open until their evidence exists.
- **Utility pages stay neutral.** `UtilityLayout.astro` is the separate shell for standalone transactional pages: no creator theme/branding, no marketing header/nav, zero client JS, small catalog-backed footer attribution, and legal/report links only from approved slots (D218). The consuming flow must supply `noindex` explicitly. Keep Sentry client initialization in `BaseLayout` (`startMarketingBrowserSentry`) and global release/client injection disabled so utilities remain script-free; Worker monitoring stays enabled.
- **Render the template in tests.** `tests/fixtures/utility` is a separate Astro application inheriting production integrations, not a product route. `e2e/utility.spec.ts` tests the compiled output through shared Chromium/Firefox/WebKit projects in both Playwright configs. Always rebuild this checkout; never reuse another running fixture server. Fixture links must have real test-only destinations and keyboard activation coverage. Keep legal/report secondary links underlined. Never move these fixture pages into `src/pages` or claim fixture results prove a consuming flow, actual zoom, manual accessibility or device acceptance.
- **Storage notice is a hook, not a policy.** Render it only with Spec 15-approved copy and actions; do not invent consent categories or tracking.
- **Keep unapproved feature claims out of production.** `FeaturesOverview.astro` and `FeatureDetail.astro` accept caller-supplied content and sized imagery (`width`/`height`/`alt`, or `null` when absent). Test the compiled templates through `tests/fixtures/features` (`e2e/features.spec.ts`); never publish `/features` in `src/pages` or add feature links to `src/lib/navigation.ts` until `T16.01` (`O-S5-05`), `O-S5-02`, and owning capabilities resolve.
- **Keep unapproved pricing FAQ/claims out of production.** `PricingPage.astro` and `buildPricingViewModel` (`src/lib/pricing.ts`) project the single Pro plan from `@saas/config/plans` in `en-US` with message-layer tax, adaptive-currency, interval, and no-trial labels without guessing exchange rates, inventing a frontend currency converter, or adding a comparison table/free plan. Test the compiled template through `tests/fixtures/pricing` (`e2e/pricing.spec.ts`); never publish `/pricing` in `src/pages` or add pricing links to `src/lib/navigation.ts` until `T13.01` and approved billing FAQ/copy (`O-S5-05`) resolve.
- **Keep production blog content empty and routes unpublished.** `src/content.config.ts` and `src/lib/blog-schema.ts` define the shared MDX schema; Spec 16 owns authors/categories/topics/schedule/content. Never add sample posts, cover assets, `/blog` pages, `/rss.xml`, or navigation links to production until `T16.01` (`O-S5-05`) and approved content/assets/review land. Exercise the real templates, RSS, sitemap, 404, and budgets only through the test-only `tests/fixtures/blog` application (`e2e/blog.spec.ts`, `tests/blog.test.ts`).
- **Keep blog templates policy-free and script-free.** `src/lib/blog.ts` helpers take explicit `pageSize`, `now`, `wordsPerMinute`, hrefs, and route-independent inputs; `buildBlogRssFeed` takes caller-supplied absolute links and language and never reads the clock. `Blog*.astro` components add zero client JavaScript, take structural copy from `blog.*` in `src/messages/en.json`, keep 44px targets and token focus styles, and accept caller-supplied reading time, MDX headings (rendered as a table of contents), and approved share links; absent inputs stay absent rather than inventing a word rate, share service, or link. Article Open Graph tags, per-post cover/social image, and the RSS alternate link are optional typed inputs; omit absent fields instead of inventing values, and keep existing SEO behavior intact. Preserve `.blog-prose` measure/no-italic/print rules.

## Before finishing

```bash
pnpm --filter @saas/marketing build
pnpm typecheck
pnpm lint
pnpm lint:boundaries
```
