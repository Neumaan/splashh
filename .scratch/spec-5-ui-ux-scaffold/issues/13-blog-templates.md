# T05.13 — Blog templates

Status: resolved
Category: enhancement
Blocked by: T05.09; T16.01 approved real posts for publication
Milestone: M8
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.13
Source decisions: D204–D227, especially D207, D219, D223, D225, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Astro MDX collections/schema, index/pagination/post/category/related/RSS/social metadata and typography.

Drafts excluded; unknown posts 404; approved posts have correct metadata/RSS/sitemap and readable print/prose treatment.

This ticket owns T05.13 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.13, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks. <!-- Template slice implemented and tested; publishing production /blog, /rss.xml, and navigation waits on T16.01/O-S5-05. -->
- [x] Apply D207, D219, D223, D225 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Spec 16 owns authors/categories/topics/schedule/content; no sample post in production to satisfy acceptance.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API. <!-- Fixture derived states and tests are recorded; the O-S5-01 visual review is still open. -->
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D207, D219, D223, D225 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] Drafts excluded; unknown posts 404; approved posts have correct metadata/RSS/sitemap and readable print/prose treatment. <!-- Template-only acceptance: proven against fixture MDX posts in a real Astro build; no production sample content. -->
- [x] Spec 16 owns authors/categories/topics/schedule/content; no sample post in production to satisfy acceptance.
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. <!-- Chromium/Firefox/WebKit reflow, axe, keyboard, forced colors, print and budgets recorded; headless WebKit keeps two pages visible/focused so one sibling-tab focus test is skipped there (Chromium/Firefox cover it), and real WebKit Tab order skips links (focused-path checks run there). Actual browser zoom, manual and device evidence remain open (O-S5-07). -->
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Schema/build/RSS/draft-exclusion tests and responsive/accessibility/performance checks; samples in test fixtures only.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [ ] All ticket acceptance and appropriate tests pass.
- [x] pnpm verify passes with pinned tooling.
- [ ] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists.
- [ ] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed.
- [x] Review and final report identify delivered scope, deviations and residual risks accurately.

## Final report format

1. Delivered behavior and milestone.
2. Source requirements covered.
3. Files/packages changed.
4. Binding decisions applied.
5. Tests added/changed and outcomes.
6. pnpm verify result and exact failure if any.
7. Accessibility/browser/device/zoom evidence.
8. Performance/storage/security evidence as applicable.
9. Approved content/assets/operator actions.
10. Deferred work, release blockers and deviations.
11. Review result and next owning ticket; append under Comments.

## Out of scope

Other tickets' feature behavior and the exclusions in Spec 5 §10. Do not implement an API, locale, theme inheritance, placeholder content or optional tracking merely to unblock this UI slice.

## Comments

2026-12-14: Created from the owner-confirmed Spec 5 interview. No implementation is claimed complete.

2026-12-17 (agent, T05.13 template-only implementation slice): Status `resolved` for the independently testable blog templates, integrated with the T05.14/T05.15 work in `feat/spec-5-legal-information-templates`; M8 publication of `/blog`, `/rss.xml`, and navigation remains blocked on `T16.01`, `O-S5-05` approved real posts/copy/assets, `O-S5-01`, `O-S5-02`, `O-S5-03` where applicable, `O-S5-07`, and a CI run (the local full `pnpm verify` now passes with pinned tooling).

1. **Delivered behavior and milestone.** Astro MDX blog collection/schema, pure publication/ordering/pagination/category/related/TOC/reading-time helpers, escaped RSS 2.0 builder, presentation templates for index, category, post, cards, pagination, categories and related posts, article/social metadata and RSS alternate support, and readable prose/print typography (T05.13, milestone M8). Production `src/content/blog/` contains only `.gitkeep`; no `/blog` pages, `/rss.xml`, navigation links, route config, sitemap entries, or sample production content or assets were added. All sample MDX posts, cover art, pages, 404, RSS and sitemap are confined to `apps/marketing/tests/fixtures/blog`, built as a separate test-only Astro application against the production schema, templates, CSS and sitemap integration.
2. **Source requirements covered.** MDX schema fields title, description, date (`publishedAt`, optional `updatedAt`), author, category, topics, cover image (`src`, `alt`, `width`, `height`), and `draft` flag; index with pagination links/status; post template with title, description, dates, author, reading time, table of contents, cover and caller-supplied approved share links; category pages and grouping; related posts; RSS 2.0 with atom self link, escaped fields, language and RFC 822 dates; per-post social metadata via an approved caller/fixture `cover` passed to `BaseLayout` as the Open Graph/Twitter image (absent when no cover/default asset exists); prose typography constrained under 70ch (65ch), no italics, text not below 12px, underlined links, 44px targets and print treatment that hides chrome/related/pagination/breadcrumbs/categories/TOC/share and prints black-on-white including code blocks; drafts and future posts excluded from builds/RSS/sitemap; unknown and hidden posts return real 404 pages; published fixture entries appear in the sitemap. No production default page size, reading rate, language, route literal, share service, or content was guessed.
3. **Files/packages changed.** `apps/marketing/src/content.config.ts`, `apps/marketing/src/content/blog/.gitkeep`, `apps/marketing/src/lib/{blog-schema,blog,blog-rss,seo}.ts`, `apps/marketing/src/components/Blog{Index,Category,Post,PostCard,PostGrid,Pagination,Categories,RelatedPosts}.astro`, `apps/marketing/src/components/Site{Header,Footer}.astro` (`data-site-header`/`data-site-footer` shell markers), `apps/marketing/src/components/SkipLink.astro` (`data-skip-link`), `apps/marketing/src/layouts/BaseLayout.astro`, `apps/marketing/src/messages/en.json` (`blog.*`), `apps/marketing/src/styles/global.css` (`.blog-prose` and print rules), `apps/marketing/tests/blog.test.ts`, `apps/marketing/tests/fixtures/blog/**`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`, `e2e/blog.spec.ts`, `e2e/support/blog-server.ts`, `playwright.blog.config.ts`, `playwright.config.ts`, `scripts/serve-static.mjs` (`.xml` content type), `knip.jsonc`, `apps/web/tests/bundle-budget.test.ts`, `e2e/{marketing-shell,utility,legal}.spec.ts`, `e2e/support/legal-server.ts`, and this issue.
4. **Binding decisions applied.** D33 (MDX files under `src/content/blog`, not database), D207 and D226 (English catalog and `en-US` formatting through `@saas/i18n`/`marketingFormatters`, structural words in `messages/en.json`, values in config/caller inputs, visuals in tokens), D219 (no publication or production routes/content/navigation without approved content and review), D223 (cold-load JS/CSS/font budgets enforced in Playwright), D225 (fixture evidence explicitly not release evidence), D221/accessibility rules (landmarks, keyboard/focus, 44px targets, reflow, forced colors, reduced motion), and D227 canvas rulings. Inherited pins remain: Node 26, pnpm 12.8.1, strict TypeScript, package-root imports, source-only internal packages, no internal mocks/spies or fake endpoints.
5. **Tests added/changed and outcomes (Node `v26.15.0`, pnpm `12.8.1`).**
   - Vitest `apps/marketing/tests/blog.test.ts`: **54/54 tests pass** covering schema validation (lengths, empty fields, defaults, cover dimensions, date coercion), draft/future filtering with injected clock, deterministic ordering, pagination and pagination links, category Unicode slugs and collision suffixes, related-post scoring/dedupe/exclusions, date formatting, TOC projection, reading time, XML escaping/RSS validation/ordering, SEO article projection, and the empty production content boundary. Focused marketing suite `blog/seo/features/pricing/i18n` tests: **5 files, 101/101 pass**.
   - Blog Playwright suite (unified `pnpm test:e2e` projects `blog-chromium`/`blog-firefox`/`blog-webkit`): **39/39 pass**, covering index/pagination/categories/RSS link, article Open Graph/RSS metadata and absent optional fields, TOC/reading time/share links, prose constraints and print output, draft/future/unknown 404s with sitemap/RSS exclusion, category navigation, related posts, keyboard focus/activation, 44px targets (with documented 0.5px browser sub-pixel rounding tolerance), forced colors/reduced motion, light/dark reflow at 320/360/768/1280 with doubled computed text, axe WCAG 2.2 AA, and cold-load budgets.
   - `pnpm --filter @saas/marketing typecheck`: pass. `pnpm build`: pass (13 packages; marketing production build emits **3 static pages** `index`, `404`, `500`, with the expected empty blog glob warning and no production blog routes; fixture build supplies the blog sample pages only in tests).
6. **`pnpm verify` result and exact failures resolved.** With pinned tooling (`v26.15.0` / `12.8.1`), the final local `pnpm verify` **passes all thirteen checks**: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (13/13), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries` (503 modules, 1454 dependencies, no violations), `lint:duplication` (0 clones), `knip` (clean except five non-failing configuration hints), `pnpm test` (**1208 passed** across 108 files), `pnpm build` (13/13 tasks, production marketing emits 3 static pages), and `pnpm test:e2e` (**316 passed, 9 skipped**; the 8 existing project/device skips plus the documented headless-WebKit cross-tab skip). Earlier baseline failures were fixed in `8e13e2e` (`knip.jsonc` config for pre-existing unscoped exports and `apps/web/tests/bundle-budget.test.ts` invoking Vite through `process.execPath` on Windows); after merging T05.14/T05.15, `b8c8649` gave the legal fixture server its own port (`4327`) and adjusted skips/Tab assumptions for headless WebKit. A remote CI run has not been observed.
7. **Accessibility/browser/device/zoom evidence.** Automated Chromium, Firefox and WebKit checks cover keyboard activation and visible solid focus outlines on blog/category/breadcrumb/prose links, minimum 44px link targets, forced colors and reduced motion, light/dark reflow at 320/360/768/1280 with doubled computed text, zero axe `wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa`/`wcag22aa` violations on `/blog/` and `/blog/calm-creator-page/`, readable prose measure/typography, and print hiding/black-on-white output. Headless WebKit follows Safari's default Tab order (skips links) so the shell/utility skip-link tests use direct focus there while Chromium/Firefox prove the Tab-first path; headless WebKit also keeps both pages visible/focused so the sibling-tab resync test is skipped there and covered by Chromium/Firefox. Actual 400% browser zoom, real 200% text resizing, screen-reader passes, physical device checks and real Safari keyboard/tab evidence (`O-S5-07`) remain open, as does the dark/derived-state visual review (`O-S5-01`).
8. **Performance/storage/security evidence.** Blog templates add zero new client JavaScript; cold-load checks for `/blog/` and `/blog/calm-creator-page/` stay within `limits.budgets` (`ordinaryMarketingJsKib` 20 KiB, `initialCssKib` 50 KiB, `initialFontsKib` 200 KiB) in Chromium, Firefox and WebKit. RSS/XML output is escaped, feed/links/dates are validated, no clock is read by the RSS builder, no user-supplied HTML is injected, and no storage, network calls or secrets were added. Deployed Cloudflare compression and p75 field LCP remain unmeasured.
9. **Approved content/assets/operator actions.** None supplied. The fixture MDX posts, cover SVG, messages and reading rate/share links exist only under `tests/fixtures/blog` and never enter production. Production `src/content/blog/` is empty; approved authors, categories, topics, schedule and posts remain with Spec 16 (`T16.01`, `O-S5-05`), and approved imagery remains `O-S5-02`.
10. **Deferred work, release blockers and deviations.** Publishing production `/blog`, `/rss.xml`, sitemap entries and navigation waits on `T16.01` approved real posts/content, `O-S5-05` approved copy, `O-S5-01` visual review, `O-S5-02` approved assets where used, `O-S5-07` manual/zoom/device/real-Safari evidence, and a CI run of `pnpm verify` (local full `pnpm verify` passes). Per-post social image is supplied from an approved caller/fixture cover and is omitted when no cover/default asset exists; no separate generated social-image asset was invented. Reading time, TOC headings, share links, page size, words-per-minute, language and all route paths remain explicit caller/fixture inputs; production values/routes are intentionally not guessed by this template slice.
11. **Review result and next owning ticket.** Standards and Spec review findings were addressed before commit: extracted `BlogPostGrid.astro` to remove the index/category duplication clone, removed unused blog exports flagged by knip, split an oversized e2e helper for `max-lines-per-function`, kept production routes/nav/content untouched, and documented the Firefox 44px sub-pixel rounding tolerance. Commits `f044450`, `0b886bb`, `8e13e2e`, merge `34e51a1`, and `b8c8649` on `feat/spec-5-blog-templates` contain the slice, baseline gate fixes and the integrated T05.14/T05.15 merge; the branch is merged into `feat/spec-5-legal-information-templates`. Next owning ticket for the remaining release work: `T16.01` approved content and publication decisions; production blog publication remains with `T16.01`/`O-S5-05`.
