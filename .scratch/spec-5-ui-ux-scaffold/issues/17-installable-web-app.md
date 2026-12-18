# T05.17 — Installable web app

Status: resolved
Category: enhancement
Blocked by: T05.04; T05.03 dirty-work coordinator; O-S5-02/O-S5-04
Milestone: M3
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.17
Source decisions: D204–D227, especially D214, D215, D219, D224, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Configured manifest/icons/standalone metadata, public-shell-only service worker, offline fallback, install guidance and user-approved cross-tab update flow.

No API/private HTML/data enters caches; web still works without installation; update waits for pending/failed saves and unsaved work in every affected tab.

This ticket owns T05.17 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.17, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D214, D215, D219, D224 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] No push or offline editing. Theme preference cookie is not an auth credential and no cache stores auth responses.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D214, D215, D219, D224 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] No API/private HTML/data enters caches; web still works without installation; update waits for pending/failed saves and unsaved work in every affected tab. _(Real-build Playwright cache-inventory, offline, update and two-tab dirty/pending/failed/unacknowledged/dirty-close tests pass in desktop and mobile projects; saved-unpublished non-blocking is covered by the existing dirty-work coordinator tests.)_
- [x] No push or offline editing. Theme preference cookie is not an auth credential and no cache stores auth responses. _(Service worker precaches only versioned public shell assets + offline fallback, never caches navigation/API responses, has no push or offline-edit code, and never reads auth credentials; theme preference cookie is unchanged and non-auth.)_
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished. _(English-only catalog copy; manifest language/direction come from config; PWA surfaces are real app behavior with no fabricated data or endpoints.)_
- [x] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. _(PWA notices use semantic sections/headings with catalog copy and tested accessible button names; offline fallback uses tokens, landmarks, focus-visible outline, reduced-motion rules and a 44px retry target; existing M0 axe and D223 budget e2e tests remain green. Real-device/manual evidence remains O-S5-07.)_
- [x] No open value is guessed; affected release blockers have actual resolution evidence. _(No placeholder icons or guessed values were added: `site.assets.pwaIcons` stays empty and manifest icons are omitted. O-S5-02/O-S5-04/O-S5-07 remain open release blockers, not silently accepted.)_

## Test requirements

Manifest/real service-worker cache inventory tests; fresh/install/offline/update cycles, two tabs with dirty/pending/failed/saved-unpublished work; no forced activation on missing acknowledgement.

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

2026-12-18 (agent, T05.17 close-out): Status `resolved` for the implemented M3 PWA slice on branch `feat/spec-5-installable-web-app` (base `00e0c98`, working tree uncommitted). Release acceptance of approved artwork, the storage disclosure classification and real-device proofs remains blocked by O-S5-02/O-S5-04/O-S5-07 (see 10).

1. **Delivered behavior and milestone.** M3 installable dashboard slice: a build-generated manifest and standalone/Apple metadata driven by `site.pwa`, `site.assets`, tokens and the English catalog; a public-shell-only service worker that precaches versioned built `assets/*` files (excluding source maps) plus the generated offline fallback; an offline fallback page with catalog copy and design tokens; dismissible install guidance for `beforeinstallprompt` and iOS Safari that leaves ordinary web use untouched; and a user-approved cross-tab update notice (persistent Update now/Later) backed by `PwaUpdateRuntime`. Updates download in the background without activation, wait for unresolved dirty/pending/failed work and acknowledgement from every affected open client, re-evaluate on work resolution/client close/state or visibility resync, reload only after controller change, and surface a retryable failure state. No new PWA runtime dependency was added.

2. **Source requirements covered.** Spec 5 ?5 T05.17 and N5 (download without automatic activation; persistent Update now/Later; gather clean/blocked state from open clients; dirty/pending/failed/unacknowledged clients prevent forced activation; re-evaluate when work resolves or a client closes; preserve draft recovery; `beforeunload` remains warning-only; SW allowlist is public versioned shell assets plus fallback); acceptance items for no API/private HTML/data in caches, web working without installation, update waiting for all affected tabs, offline fallback without stale private data, no push/offline editing, non-auth theme cookie and no auth response caching; required manifest/real-SW cache inventory, fresh/install/offline/update cycles, two-tab work states, and unacknowledged-client hold.

3. **Files/packages changed.** `packages/config`: `lib/types.ts` (`SitePwa`, `SitePwaIcon`, `site.assets.pwaIcons`, `site.pwa`), `site.ts` (paths, scope/start URL, display mode, cache/update/lock names, manifest color token names; `pwaIcons: []`), `tests/pwa.test.ts`, `tests/types.test.ts`, `README.md`, `AGENTS.md`, `GLOSSARY.md`. `apps/web`: `pwa/artifacts.ts` and `pwa/plugin.ts` (artifact generation, head metadata, dev middleware), `vite.config.ts`, `tsconfig.json`, `src/messages/en.json` (`pwa` namespace), `src/lib/pwa-update.ts`, `src/lib/pwa.tsx`, `src/components/pwa-notices.tsx`, `src/lib/dirty-work.tsx` (`useOptionalDirtyWork`), `src/components/app-shell.tsx` (avoid nested dirty-work provider), `src/app.tsx` (providers/notices), `tests/pwa-artifacts.test.ts`, `tests/pwa-notices.test.tsx`, `tests/i18n.test.ts`, `README.md`, `AGENTS.md`, `GLOSSARY.md`. Root: `e2e/pwa.spec.ts` and `e2e/support/web-harness.ts` (MIME types and pathname response overrides for publishing an updated SW). Pre-existing unrelated working-tree changes under `.scratch/stack-reconciliation/decisions_H.md` and `.scratch/spec-6-page-builder-and-blocks/` were preserved untouched.

4. **Binding decisions applied.** D214 (no forced activation/reload with unresolved work in any tab; saved unpublished drafts safe to leave; persistent Update now/Later; existing `beforeunload` warning behavior preserved), D215 (public shell assets and offline fallback only; never API responses, private HTML/data, navigation HTML or source maps; no push/offline editing; install limitations leave the web app working), D219 (no placeholder artwork; icons omitted until O-S5-02-approved assets exist), D224 (PWA adds only the `splashh-public-shell-<buildId>` service-worker cache; no new cookie/localStorage/sessionStorage/IndexedDB or embed storage; install guidance is in-memory; theme preference cookie remains non-auth), D225 (real-build Playwright evidence; manual/device proofs not claimed), D226 (all PWA policy/paths/names in `site.pwa`, visuals in tokens, copy in catalog), D227 (no Spec 6/8 product behavior invented).

5. **Tests added/changed and outcomes.** Added `packages/config/tests/pwa.test.ts`, `apps/web/tests/pwa-artifacts.test.ts`, `apps/web/tests/pwa-notices.test.tsx`, `e2e/pwa.spec.ts`; updated `packages/config/tests/types.test.ts`, `apps/web/tests/i18n.test.ts` and `e2e/support/web-harness.ts`. Focused Vitest (9 files: config pwa/types/invariants/product-name; web pwa-artifacts/pwa-notices/i18n/dirty-work/app-shell): **93/93 tests pass**. Full `pnpm test`: **107 files / 1121 tests pass**. Full `pnpm test:e2e` against the real build: **198 passed, 9 skipped, 3 failed**; all PWA tests passed in both `desktop` (7/7) and `mobile` (6 passed, iOS-guidance desktop-only skip) ? manifest/head metadata, exact public-shell cache inventory with no `/api/`, `/`, `/index.html` or `.map` entries, fresh service worker control, offline fallback with no private data, update download + Later dismissal without activation, approved apply + old-cache removal, two-tab dirty/pending/failed blocking then re-evaluation, unacknowledged-client hold (no activation until ready), dirty-client close re-evaluation, and iOS guidance. Existing `apps/web/tests/dirty-work.test.tsx` continues to prove saved-unpublished drafts are non-blocking and do not attach `beforeunload`. Full PWA build succeeds and emits `dist/manifest.webmanifest`, `dist/sw.js` and `dist/offline.html`.

6. **`pnpm verify` result and exact failure if any.** Not green as one invocation on this host: steps 1?9 pass (`format:check`, `syncpack:lint`, `peers check`, `typecheck` 13/13 packages, `lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`), then `knip` exits 1 on pre-existing repo-wide unused/duplicate exports (none in the new PWA modules after removing the two internal-only exports). Remaining `knip` findings include `apps/marketing/src/lib/utility.ts`, `apps/marketing/src/lib/pricing.ts`, `apps/web/src/components/app-shell.tsx` (`DocumentTitle`, `buildSidebarGroups`, `buildAccountItems`, `useShellLinkRenderer`), `apps/web/src/components/auth-guard.tsx`, `apps/web/src/lib/client.ts`, `apps/web/src/lib/error-map.ts`, `apps/web/src/lib/i18n.ts`, `apps/web/src/components/feedback.tsx`, `apps/web/src/components/forms.tsx`, `apps/web/src/lib/dirty-work.tsx` (`DirtyWorkSnapshot`), `packages/config/lib/types.ts` (`SiteImageAsset`), `packages/i18n/lib/catalog.ts`, `packages/ui/lib/overlays.tsx` and duplicate page default/named exports. Remaining steps were run individually: `pnpm test` passed (107 files / 1121 tests); `pnpm build` passed for api/web/marketing; `pnpm test:e2e` failed only on 3 unrelated WebKit tests in `e2e/marketing-shell.spec.ts` (skip-link focus, sibling-tab theme cookie resync) and `e2e/utility.spec.ts` (skip-link focus) ? `marketing-webkit` 2 failures and `utility-webkit` 1 failure; all Chromium/Firefox marketing, utility, features, pricing, auth, a11y, smoke and PWA tests passed. No red assertion was retried to green.

7. **Accessibility/browser/device/zoom evidence.** Automated tests verify PWA notices render semantic `section`/`heading`/`aria-live`/`aria-describedby` structures with catalog copy and accessible Update now/Later/Install/Later button names via Testing Library `userEvent` keyboard activation; the offline fallback uses `main`/`h1`, a 44px retry control, focus-visible outline, design tokens including dark/prefers-color-scheme and shared reduced-motion rules; iOS guidance renders without an install button and remains dismissible. Existing M0 axe light/dark, reflow, forced-colors and reduced-motion Playwright checks remained green in the full Chromium/Firefox/WebKit runs. **Not claimed:** a dedicated axe scan of the transient PWA notices/offline fallback, actual browser-zoom sessions, NVDA/VoiceOver screen-reader walkthroughs, real browser install prompts, real iOS Add to Home Screen, or real-device offline behavior ? these remain O-S5-07 manual/device evidence.

8. **Performance/storage/security evidence.** PWA build artifacts are small (`manifest.webmanifest` 0.27 kB, `sw.js` 2.56 kB, `offline.html` 9.20 kB / 2.86 kB gzip) and the existing D223 cold-route budget Playwright checks stayed green in the full e2e run. Storage inventory for this ticket: one Cache Storage entry named `splashh-public-shell-<buildId>` containing exactly the built versioned `assets/*` files (source maps excluded) and the config offline fallback path; install creates it, activate deletes stale caches with the configured prefix, and tests inspect actual browser caches and prove no `/api/`, `/index.html`, `/`, `.map` or private route data is cached. The service worker only intercepts same-origin GET navigations (network with offline fallback, never caching HTML) and allowlisted precache paths; it never touches cookies, API responses, private data or push. No new cookies/localStorage/sessionStorage/IndexedDB exist for PWA; the theme preference cookie remains the existing non-auth preference. Browser storage inventory/Spec 15 disclosure approval is still O-S5-04.

9. **Approved content/assets/operator actions.** No artwork or content was invented: `site.assets.pwaIcons` is empty, the generated manifest omits `icons`, and `favicon`/`appleTouchIcon` links are omitted while null. Operator actions needed before release: approve wordmark/symbol/exported PWA icons (O-S5-02), approve the storage inventory/disclosure classification (O-S5-04), and record real-device/manual install, offline and update evidence (O-S5-07).

10. **Deferred work, release blockers and deviations.** Release acceptance remains blocked on **O-S5-02** (approved PWA icons/manifest artwork), **O-S5-04** (actual storage inventory and Spec 15 classification/copy for the service-worker cache and theme cookie) and **O-S5-07** (real-device/manual install/offline/update evidence and browser matrix). Deferred by D215: push notifications, offline editing, and any background sync. Deviation/risk: the custom Vite plugin generates artifacts without a PWA dependency; browsers without Web Locks fall back to tracking the local client only (supported latest Chrome/Edge/Firefox/Safari expose Web Locks); repo-wide `knip` and 3 pre-existing WebKit failures above are outside this ticket and block a single-invocation green `pnpm verify` on this host.

11. **Review result and next owning ticket.** Implementation matches Spec 5 ?5 T05.17/D214/D215 for the implemented slice, with all PWA automated behavior checked through real-build Playwright and unit tests; residual release work is the open O-S5 asset/storage/manual-evidence gates above. No further unblocked Spec 5 ticket is required for this slice; T05.18/O-S5-07 continue release-evidence ownership for later milestones.
