# Glossary — `@saas/marketing`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                    | Meaning here                                                                                                                                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Profile page**        | A creator's public page at `/{slug}`. The only server-rendered route (`prerender = false`).                                                                                                                                                         |
| **Slug**                | The creator-chosen path segment in a profile URL. Reserved words are rejected (see `security.md`).                                                                                                                                                  |
| **Short link**          | `/{slug}/l/{nanoid}` or the configured short host. Public pages never call it at build time.                                                                                                                                                        |
| **Blog post**           | MDX file under `src/content/blog/`, published from the repo, not from the database.                                                                                                                                                                 |
| **Sitemap index**       | Build-time `/sitemap-index.xml`; the creator half is served by the API.                                                                                                                                                                             |
| **Env**                 | The `PUBLIC_` variables validated in `src/env.ts` before the Worker boots.                                                                                                                                                                          |
| **Sentry init**         | Optional locally, required in production; a missing `PUBLIC_SENTRY_DSN` throws before the Worker starts (D153).                                                                                                                                     |
| **Shell**               | The shared document chrome in `src/layouts/BaseLayout.astro`: skip link, `<main>` target, header, footer and theme scripts.                                                                                                                         |
| **Document head**       | `src/components/DocumentHead.astro`: the charset/viewport/color-scheme/title/description/robots tags shared by the marketing and neutral utility shells, with a slot for surface-specific metadata.                                                 |
| **Marketing catalog**   | The app-owned English JSON file `src/messages/en.json`; every shell and error-page string resolves from it (D207, D226).                                                                                                                            |
| **SEO projection**      | `buildMarketingSeo` in `src/lib/seo.ts`: canonical, Open Graph/Twitter tags, assets and JSON-LD derived from page input plus config, with absent approvals omitted rather than faked (D219, D220).                                                  |
| **Navigation registry** | The single list in `src/lib/navigation.ts` that drives the header, responsive menu and footer; a destination exists only when its page does (D219).                                                                                                 |
| **Storage notice**      | A presentation hook (`StorageNotice.astro` plus the `storage-notice` slot). Copy and choices wait on Spec 15 (D224).                                                                                                                                |
| **Error template**      | A prerendered 404/500 document. Astro/Cloudflare own the real runtime status and error fallback; viewing the static document alone does not prove that pipeline.                                                                                    |
| **Cold resource graph** | The initially fetched scripts, modulepreloads, stylesheets and fonts recorded by the shell browser test, plus inline scripts. Fixed gzip level 9 sizes JS/CSS; font-file bytes count against config ceilings (D223).                                |
| **Utility page**        | Neutral standalone shell + result states for transactional pages (`UtilityLayout.astro`, `UtilityState.astro`); zero client JS, no creator theme, explicit caller-owned indexing policy and only a small product attribution below the card (D218). |
| **Utility fixture**     | Separate test-only Astro application in `tests/fixtures/utility`; rebuilds production utility components/integrations for shared Chromium/Firefox/WebKit checks, with real fragment destinations, without publishing sample product pages.          |

## Boundaries

- Runs on Cloudflare Workers. No TCP sockets, no `pg`, no Node `fs`/`net`.
- Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` — enforced by `.dependency-cruiser.cjs`.
- Zero JavaScript on profile pages; interactivity belongs in `apps/web`.
