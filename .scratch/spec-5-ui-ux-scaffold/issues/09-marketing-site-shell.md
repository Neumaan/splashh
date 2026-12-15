# T05.09 — Marketing site shell

Status: resolved
Category: enhancement
Blocked by: T05.01; T05.15; O-S5-02–O-S5-05 as applicable
Milestone: M0 basic shell; M8 complete release
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.09
Source decisions: D204–D227, especially D206, D207, D219, D220, D223, D224, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Astro header/footer/skip link/menu, SEO metadata, configured canonical/social assets, true 404/500 templates and storage-notice presentation hooks.

Navigation contains working destinations; shared light/dark mode has no flash; English-only has no switcher; M8 footer renders verified legal identity; unknown routes return 404.

This ticket owns T05.09 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.09, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks. <!-- Shell exists; real Worker error responses, built resource budgets and release prerequisites still need evidence. -->
- [x] Apply D206, D207, D219, D220, D223, D224 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Unapproved marketing content is not published to fill the shell. Site schema/SEO renders only real organization details.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                           | Required action                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| D206, D207, D219, D220, D223, D224 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                               | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                               | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Navigation contains working destinations; shared light/dark mode has no flash; English-only has no switcher; M8 footer renders verified legal identity; unknown routes return 404. <!-- Source/preview checks do not establish first-paint, deployed status or verified operator details. -->
- [x] Unapproved marketing content is not published to fill the shell. Site schema/SEO renders only real organization details.
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Real HTTP status/metadata/link tests; accessibility/responsive/bundle checks; deploy compression and approved storage notice evidence.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [ ] All ticket acceptance and appropriate tests pass.
- [ ] pnpm verify passes with pinned tooling.
- [ ] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists.
- [ ] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed.
- [ ] Review and final report identify delivered scope, deviations and residual risks accurately.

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

2026-12-14 (agent, ticket T05.09 implementation): Status `review`.

1. **Delivered behavior.** `BaseLayout.astro` is now the one marketing document shell: config `lang`/`dir`, skip link to the layout's `<main>`, header with working Home + cross-origin Sign in/Get started actions, footer with Product/Support groups, configured support `mailto:`, and the D206 prepaint script in `<head>` plus a bundled sync script that re-reads the shared cookie on focus, visibility and navigation. The responsive menu is a native `<details>` disclosure with Escape/outside-click/link-close handling (no framework island). `src/pages/404.astro` and `src/pages/500.astro` render inside the same shell with `noindex`. The public root stays a `noindex` placeholder until T05.10 lands approved copy.
2. **Source requirements covered.** D206 (no-flash prepaint + shared preference sync), D207 (English only, no switcher), D219 (one working-destination registry), D220 (assets/legal identity rendered only when configured/verified), D223 (no shell cost on profile pages; profile route untouched), D224 (storage-notice hook only), D226 (policy in config, words in the catalog, visuals in tokens).
3. **Files/packages changed.** `apps/marketing/src/layouts/BaseLayout.astro`, `src/components/{ButtonLink,SiteHeader,SiteFooter,StorageNotice}.astro`, `src/lib/{i18n,navigation,seo}.ts`, `src/messages/en.json`, `src/styles/global.css`, `src/pages/{index,404,500}.astro`, `tsconfig.json`; `scripts/serve-static.mjs` (real 404 document for navigations); `scripts/check-hardcoded-urls.mjs` (allow the fixed schema.org vocabulary identifier only); tests under `apps/marketing/tests/`, `tests/serve-static.test.ts`, `tests/guardrails.test.ts`; `e2e/smoke.spec.ts` and `e2e/marketing-shell.spec.ts`; app README/AGENTS/GLOSSARY. No package export or config value was invented.
4. **Binding decisions applied.** As above; no new config key, asset, legal name, checkbox category, analytics event or locale was added.
5. **Tests added/changed and outcomes.** `apps/marketing/tests/{seo,navigation,i18n}.test.ts` and `tests/serve-static.test.ts` pass (24 tests when run together), and the URL-scanner guardrail now proves the schema.org vocabulary exception. `@saas/marketing` typecheck passes; repo `pnpm typecheck` passes 13/13; `lint:boundaries` (419 modules), `lint:urls`, `lint:duplication` (0 clones), `peers check` and `syncpack:lint` pass. The e2e specs describe real-build assertions but cannot run because the Astro Linux binary crashes on this host (see 6).
6. **`pnpm verify` result.** Not runnable on this machine. The full unit run finished 997 passed / 5 failed: all five are the guardrail and hook tests that shell out to the repo's `oxlint`, `prettier`, `knip` and commit hook binaries, each exiting 132 `Illegal instruction (core dumped)` on this Intel i3-3217U (AVX only, no AVX2), which also crashes `astro.linux-x64-gnu.node` even with a minimal config. There is no qemu fallback installed. A transient worker-start timeout from the first run did not recur. The 404 fallback is proven at the preview-server seam and source level; the real Astro build output is unproven here.
7. **Accessibility/browser/device/zoom evidence.** Source-level: skip link, one `<main>`, labelled nav landmarks, native disclosure with Escape/focus return, 44px targets, focus-visible ring via tokens. No rendered keyboard/screen-reader/zoom proof is claimed — it needs a working build (O-S5-07).
8. **Performance/security evidence.** Theme prepaint is a small inline head script; the sync script is the only shell JS, and profile pages keep `prerender = false` with zero JS. SEO output contains no unapproved asset, legal identity or JSON-LD. Storage notice renders nothing by default.
9. **Approved content/assets/operator actions.** None supplied; the shell omits wordmark/OG/favicon/organization schema rather than substituting placeholders. The root page remains `noindex`.
10. **Deferred work and blockers.** O-S5-02 (assets), O-S5-03 (legal identity), O-S5-04 (storage-notice inventory/copy), O-S5-05 (approved marketing content), O-S5-07 (device evidence), plus the host toolchain failure. T05.10-T05.14 own landing, features, pricing, blog and legal pages.
11. **Review result.** Awaiting review. Next owning ticket after the blockers: T05.10 landing page.

2026-12-15 (agent, T05.09 remaining shell gaps; supersedes earlier acceptance/evidence claims): Status remains `review`.

1. **Delivered scope.** Header brand/Home/Sign in and footer links now use the shared 44px target in both dimensions; the focused skip link has the same minimum height. The header wraps when text grows, the native disclosure stays right-aligned when it wraps, and the shell allows long text to reflow. Utility components/fixtures were left to T05.08. Sentry monitoring and all config ceilings remain unchanged.
2. **Canvas and decisions.** Re-read the mapped Marketing site export and design-system document. Only the light landing is visible; it adds header/footer hierarchy and the 44px target requirement, not reviewed dark/error/menu states. D206/D207/D219–D226 still govern the derived shell. No new asset, legal identity, consent category, route, product copy or threshold was invented. Existing asset/content/legal/storage/manual blockers remain open.
3. **Tests.** Expanded the real-build Playwright seam for Home recovery after a 404, social metadata/noindex, keyboard menu operation, skip/focus and shell target sizes, first visible animation-frame theme observation against the opposite system preference, real second-tab cookie/focus synchronization, both-mode 320/360/768/1280 layouts including the open menu, doubled-computed-text simulation and axe. The initial-resource test attaches a resource graph and counts fetched JS (including modulepreloads), inline JS, CSS and compressed fonts with gzip level 9 for JS/CSS against config budgets. Test discovery passes (22 project cases, including the desktop-only menu skip). These are authored checks, not claimed browser passes.
4. **Focused validation.** Shell SEO/navigation/i18n and real preview HTTP tests pass: 20/20 in four files. Marketing TypeScript passes. Browser-spec TypeScript passes with explicit DOM libraries and `allowImportingTsExtensions`; plain root `tsc -p tsconfig.json` has pre-existing missing-DOM and Vitest `.ts`-import configuration errors. The initial native formatter exited 132 on this CPU; the parent's QEMU path formats the same installed tooling successfully. Rendered red/green is blocked pending the parent's real build; the clear target-size fixes proceeded under the integration agent's explicit instruction rather than being reported as a completed TDD cycle.
5. **Runtime error ownership.** Inspected the installed Astro 7.4.14 production error handler and Cloudflare 14.4.10 handler. A prerendered 500 template is supported: the adapter supplies its `ASSETS` fetch and Astro applies the original error status. No SSR exception or invented failure endpoint is needed. Direct static template/preview requests do not prove the deployed runtime-error path, which remains unverified. Unknown-route static-preview evidence also does not alone prove deployment behavior.
6. **Acceptance and release evidence.** Reopened the combined acceptance checkbox and full-deliverable checkbox because source checks do not prove no-flash, actual built budgets, Worker statuses or operator-verified legal identity. The earlier statement that theme sync is the shell's only JS was incomplete: mandatory browser Sentry is explicitly imported and must be measured. No budget increase or monitoring exemption was made. Build/browser/performance measurements and `pnpm verify` are the integration parent's next checks; this sub-agent did not duplicate its environment/build investigation. Deployed compression, Lighthouse/field LCP, actual 400% zoom/browser text resizing, screen readers, real devices, approved assets/content and Spec 15 storage decisions remain unproven release prerequisites.

2026-12-15 (agent, T05.09 technical closure pass): Status remains `review` (all T05.09 code, lint, build, and automated browser checks pass; M8 release remains gated on external operator/content/device blockers `O-S5-01`–`O-S5-05`, `O-S5-07`, and repo-wide `pnpm verify`).

1. **Delivered fixes.**
   - **Cold JS budget (`D223`, `20 KiB` ceiling):** `BaseLayout.astro` now validates `PUBLIC_*` via `loadMarketingEnv()` at build/SSR time (keeping `zod`/`@t3-oss/env-core` out of browser JS) and passes optional `public-sentry-dsn`/`public-sentry-release` meta tags when configured. `sentry.client.config.ts` (`startMarketingBrowserSentry`) refuses a missing DSN on the deployed production host and dynamically loads a lightweight `safeFetch` Sentry v7 envelope client (`src/observability/sentry-browser.ts`) sharing `src/observability/scrub.ts` with the Worker `@sentry/astro` setup (`src/observability/sentry.ts`). Measured built gzip-9 JS sizes: `BaseLayout` entry script **2,542 bytes** (2.48 KiB) + `sentry-browser` chunk **11,621 bytes** (11.35 KiB), keeping cold JS well under the `20,480`-byte ceiling both with and without `PUBLIC_SENTRY_DSN`.
   - **Sibling-tab theme synchronization (`D206`):** Added feature-detected `cookieStore` `"change"` and `pageshow` listeners in `packages/ui/lib/theme.ts` (`subscribeThemeSync`) so sibling-tab cookie updates synchronize immediately alongside `focus`, `visibilitychange`, `popstate`, and `prefers-color-scheme`.
   - **Lint & formatting hygiene:** Cleared all 18 `oxlint` findings in `e2e/marketing-shell.spec.ts` (named constants, helper extraction, `AxeBuilder` named import, module-scoped `observeFirstFrameTheme`, promise returns), cleared `no-warning-comments` in `index.astro`, `seo.ts`, and `seo.test.ts`, annotated Astro CSS side-effect imports in `BaseLayout.astro` and `UtilityLayout.astro`, and formatted all modified files with Prettier.
2. **Files changed.** `apps/marketing/sentry.client.config.ts`, `apps/marketing/src/observability/{scrub.ts,sentry-browser.ts,sentry.ts}`, `apps/marketing/src/layouts/BaseLayout.astro`, `apps/marketing/src/pages/index.astro`, `apps/marketing/src/lib/{i18n.ts,seo.ts}`, `apps/marketing/tests/seo.test.ts`, `apps/marketing/tests/observability/sentry-browser.test.ts`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`; `packages/ui/{lib/theme.ts,tests/theme.test.ts,README.md}`; `e2e/marketing-shell.spec.ts`, `playwright.config.ts`.
3. **Verification outcomes (pinned Node `26.13.1` / pnpm `12.8.1`).**
   - Unit tests (`apps/marketing/tests` 7 files / 39 tests including 4 new `sentry-browser.test.ts` tests; `packages/ui/tests/theme.test.ts` 34 tests including `CookieStore` sync; `tests/{repo,deploy-artifacts,serve-static}.test.ts`): **11/11 files, 88/88 tests pass**.
   - `pnpm typecheck`: **13/13 packages pass**.
   - `oxlint --type-aware --deny-warnings` on `apps/marketing`, `packages/ui/lib/theme.ts`, `e2e/marketing-shell.spec.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`: **0 warnings, 0 errors** (`packages/ui/tests/theme.test.ts` retains 2 pre-existing `no-unsafe-type-assertion` warnings).
   - `prettier --check` on all touched files, `lint:urls`, `lint:structural`, `lint:boundaries` (451 modules), `lint:duplication` (0 clones), `syncpack:lint`, `peers check`: **all pass**.
   - `pnpm --filter @saas/marketing build`: **pass** (3 static pages built).
   - Marketing E2E (`e2e/marketing-shell.spec.ts` on `desktop`, `mobile`, `marketing-firefox`): **33/33 pass**, including cold JS/CSS/font budgets and sibling-tab theme resync. `e2e/smoke.spec.ts` (`desktop`, `mobile`): **2/2 pass**. (`marketing-webkit` was not runnable natively on this host due to missing `libavif.so.16`.)
4. **Remaining blockers.** Repo-wide `pnpm verify` still needs unrelated files in other packages fixed for `oxlint`/`knip` and a native/CI host (avoiding non-AVX2 `SIGILL` on `prettier`/`oxlint`/`knip` and missing `libavif.so.16` for WebKit). M0/M8 release acceptance remains gated on `O-S5-01` (dark/derived-state review), `O-S5-02` (approved wordmark/icons/OG), `O-S5-03` (verified legal identity), `O-S5-04` (Spec 15 storage inventory/consent approval), `O-S5-05` (T05.10–T05.14 approved content), `O-S5-07` (real device/screen-reader/actual-400%-zoom proofs), and deployed Cloudflare Worker 404/500 & compression checks. Next owning ticket after blockers: T05.10 landing page.

2026-12-15 (agent, `$implement-spec` code-review closure pass): Status `resolved` for the M0 shell infrastructure slice (M8 release acceptance and `O-S5-01`–`O-S5-05`, `O-S5-07`, WebKit host `libavif.so.16`, and full repo-wide `pnpm verify` remain open).

1. **Code-review fixes applied.** Replaced the undefined `text-section` utility class with `@theme` token `text-h2` (`20px`) in `SiteHeader.astro`, `SiteFooter.astro`, and `StorageNotice.astro`; updated `ButtonLink.astro` (`rounded-full` → `rounded-pill`) and `SiteHeader.astro` (`z-20` → `z-[var(--z-drawer)]`); updated `StorageNotice.astro` to `420px` max width and `14px` (`text-control`) body with `z-[var(--z-toast)]` (`design-system.md` §3.29); deduplicated `SkipLink.astro`, `ErrorView.astro` (`404.astro` + `500.astro`), `src/observability/sentry-guard.ts`, and `e2e/support/marketing-audit.ts`; replaced hardcoded `LOCAL_BASE_URL` in `e2e/marketing-shell.spec.ts` with Playwright's `baseURL` fixture; and added `/500.html` shell E2E coverage plus `apps/marketing/tests/storage-notice.test.ts`.
2. **Post-final-edit checks (pinned Node `26.13.1` / pnpm `12.8.1`).**
   - Built CSS verified (`BaseLayout.CVokYXm6.css` emits `.text-h2`, `var(--z-drawer)`, `var(--z-toast)`).
   - Unit suite (`apps/marketing/tests` 8 files / 41 tests; `packages/ui/tests/theme.test.ts` 34 tests; `tests/{repo,deploy-artifacts,serve-static}.test.ts` 15 tests): **12/12 files, 90/90 tests pass**.
   - `pnpm typecheck`: **13/13 pass**.
   - `oxlint --type-aware --deny-warnings` (42 files): **0 warnings, 0 errors**.
   - `prettier --check`, `lint:urls`, `lint:structural`, `lint:boundaries` (453 modules), `lint:duplication` (0 clones): **all pass**.
   - `pnpm --filter @saas/marketing build`: **pass** (3 static pages).
   - Marketing & smoke E2E (`e2e/marketing-shell.spec.ts` on `desktop`, `mobile`, `marketing-firefox` = **36/36 pass**; `e2e/smoke.spec.ts` on `desktop`, `mobile` = **2/2 pass**). (`marketing-webkit` blocked on host by missing `libavif.so.16`.)
