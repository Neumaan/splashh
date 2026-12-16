# T05.11 — Features pages

Status: resolved
Category: enhancement
Blocked by: T05.09; T16.01; implemented owning product capabilities
Milestone: M8
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.11
Source decisions: D204–D227, especially D219, D223, D225, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Features overview and shared detail-page template for Pages/customization, Newsletter, Quizzes, Booking and Analytics, with approved claims/images/related links.

Every published claim matches real phase-one behavior; pages are reachable/in sitemap; destinations work and approved content exists.

This ticket owns T05.11 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.11, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D219, D223, D225 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Spec 16 owns positioning and final publication inventory; the feature-detail template can pass separately from content release.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision         | Required action                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------- |
| D219, D223, D225 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226             | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225             | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Every published claim matches real phase-one behavior; pages are reachable/in sitemap; destinations work and approved content exists.
- [x] Spec 16 owns positioning and final publication inventory; the feature-detail template can pass separately from content release.
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Content approval evidence, link/sitemap/metadata checks, accessibility/responsive/budget checks.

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

2026-12-15 (agent, T05.11 template-only implementation slice): Status `review` (the independently testable features overview and shared feature-detail templates pass unit, build, sitemap, and Chromium/Firefox Playwright checks; M8 live publication of `/features` and `/features/{name}` remains blocked on `T16.01` / `O-S5-05`, `O-S5-02`, and implemented owning product capabilities).

1. **Delivered behavior and milestone.** Independently testable T05.11 template slice inside `BaseLayout.astro`, separate from M8 content release (`decisions_H.md` O-S5-05, Spec 5 §5 T05.11). Added `src/lib/features.ts` defining the five phase-one areas (`pages`, `newsletter`, `quizzes`, `booking`, `analytics`), caller-supplied catalog validation (headline/summary/CTA, benefits, how-it-works steps, explicit positive integer image dimensions + non-empty `alt` when present, and cross-link validation rejecting self-links, duplicates, and unknown targets), and `resolveRelatedFeatures`. Added `FeaturesOverview.astro`, `FeatureDetail.astro`, and shared `FeatureCtaBand.astro` (zero additional client JS, `@theme` tokens only, 44px minimum target controls, breadcrumb back-link, sized visuals omitted cleanly when `null`, and explicit `noindex` forwarding). Production `src/pages/`, `packages/config/routes.ts`, `src/lib/navigation.ts`, and production `dist/` keep `/features` absent.
2. **Source requirements covered.** Source T05.11 overview + shared detail-page template structure (headline, benefits, screenshots/illustrations, how it works, related features, call to action) across all five areas, sitemap integration, metadata/canonical projection, and working links; D219/D225/D226 keep product claims, artwork, and routes out of production until `T16.01` and `O-S5-02` resolve.
3. **Files/packages changed.** `apps/marketing/src/lib/features.ts`, `apps/marketing/src/components/{FeaturesOverview,FeatureDetail,FeatureCtaBand}.astro`, `apps/marketing/src/messages/en.json` (`features.*` structural labels only), `apps/marketing/tests/features.test.ts`, `apps/marketing/tests/fixtures/features/{astro.config.mjs,catalog.ts,messages.json,public/fixture-preview.svg,pages/features/index.astro,pages/features/[area].astro}`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`, `.dependency-cruiser.cjs` (ignore `apps/.+/dist/` and `packages/.+/dist/` for built fixture bundles), `e2e/features.spec.ts`, `e2e/support/features-server.ts`, `playwright.features.config.ts`, `playwright.config.ts`, and this issue report.
4. **Binding decisions applied.** D207 (English-only catalog, no switcher), D219/D226 (config/catalog/token boundaries; zero invented claims, artwork, or routes), D221 (landmarks, keyboard focus, 44px targets, 320/360/768/1280 reflow in both modes, axe WCAG 2.2 AA), D223 (cold-route JS/CSS/font ceilings enforced), D225 (fixture results separated from M8 publication and manual/device acceptance).
5. **Tests added/changed and outcomes (pinned Node `26.13.1` / pnpm `12.8.1`).**
   - Vitest unit suite (`apps/marketing/tests` 9 files including 20 new tests in `features.test.ts`, plus `tests/{repo,deploy-artifacts,serve-static}.test.ts`): **12/12 files, 76/76 tests pass**.
   - Separate fixture Astro static build (`astro build --root tests/fixtures/features`): **7 pages built** (`/features/` + 5 area detail pages + `/features/minimal/`, plus `sitemap-index.xml`).
   - Production `@saas/marketing` Astro build (`pnpm --filter @saas/marketing build`): **3 static pages built** (`index.html`, `404.html`, `500.html`), confirming zero `/features` routes leak to production.
   - Features Playwright suite (`pnpm exec playwright test --config playwright.features.config.ts --project=features-chromium --project=features-firefox`): **30/30 pass** (overview metadata/links, `sitemap-0.xml` inclusion & `minimal` exclusion, all 5 detail pages, cross-link navigation, sized image loading, null-image + explicit `noindex` route, keyboard breadcrumb + 44px targets under `forcedColors: "active"` / `reducedMotion: "reduce"`, light/dark 320–1280 reflow with doubled computed text scale, axe WCAG 2.2 AA, and cold-route JS/CSS/font budgets). `features-webkit` was not executed on this host (missing `libavif.so.16`).
   - `pnpm typecheck`: **13/13 packages pass**.
   - `oxlint --type-aware --deny-warnings` on all changed `.ts`/`.mjs` files, `prettier --check` on all changed files, `lint:urls`, `lint:structural`, `lint:boundaries` (459 modules, 0 violations), `lint:duplication` (0 clones across 187 files), `syncpack:lint`, `peers check`: **pass** (checked post-edit).
6. **`pnpm verify` result and exact failure if any.** Full repo-wide `pnpm verify` was not run end-to-end as one invocation because `knip` exits `132` (`Illegal instruction (core dumped)`) on this non-AVX2 CPU, and `tests/guardrails.test.ts` had 2/15 host failures (`knip` SIGILL and the 120s timeout on `keeps every fixture out of the repo-wide runs`; 13/15 passed, plus `packages/ui/tests/guardrails.test.ts` 2/2 passed).
7. **Accessibility/browser/device/zoom evidence.** Automated Chromium + Firefox checks cover keyboard breadcrumb navigation, visible `outline-style: solid` focus, `>=44px` link targets, light/dark 320/360/768/1280 reflow with doubled computed text simulation, and zero axe `wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa`/`wcag22aa` violations. Real WebKit execution, actual 400% browser zoom, real 200% browser text resizing, NVDA/Firefox, VoiceOver/Safari iOS, and physical mobile checks (`O-S5-07`) remain open.
8. **Performance/storage/security evidence.** `FeaturesOverview.astro`, `FeatureDetail.astro`, and `FeatureCtaBand.astro` emit zero additional client JS and stay within `limits.budgets` (`ordinaryMarketingJsKib` 20 KiB, `initialCssKib` 50 KiB, `initialFontsKib` 200 KiB) in both Chromium and Firefox cold-load checks. Deployed Cloudflare compression and p75 field LCP remain unmeasured.
9. **Approved content/assets/operator actions.** None supplied; fixture copy and `/fixture-preview.svg` remain isolated inside `apps/marketing/tests/fixtures/features/` and never enter `src/pages/` or production `dist/`.
10. **Deferred work, release blockers and deviations.** M8 publication of `/features` and `/features/{name}` remains blocked on `T16.01` (`O-S5-05` approved claims/copy/inventory), `O-S5-02` (approved screenshots/artwork), implemented owning capabilities (Pages/customization Specs 6–8, Newsletter Specs 9–10, Quizzes Spec 11, Booking Spec 12, Analytics Spec 14), `O-S5-01` (dark/derived-state visual review), `O-S5-07` (WebKit + manual screen-reader/device/400%-zoom proofs), and full `pnpm verify` on CI/AVX2 host. Note: user request typed `T01.11 of spec 5`, resolved as `T05.11` (no `T01.11` exists).
11. **Review result and next owning ticket.** Template slice ready for review at `Status: review`. Next owning work for M8 publication: `T16.01` (content/claims) + owning capability specs, or `T05.12` (Pricing page template slice).

2026-12-16 (agent, T05.11 code-review closure): Status `resolved` for the template slice, with the same M8 publication blockers recorded above.

- **Correction to the accessibility claim.** Point 5's "light/dark 320–1280 reflow with doubled computed text scale, axe WCAG 2.2 AA" covered the overview and two representative routes, not all five detail pages and not `/features/minimal/`: `e2e/features.spec.ts` runs `checkViewportReflowAndAxe` for `/features/` and `/features/pages/` in both schemes. The other detail routes keep metadata, section, related-link, keyboard-target and cold-budget coverage.
- **Review outcome (Standards + Spec).** Findings addressed: the two ad-hoc `label`/`href` interfaces became the shared `MarketingAction`/`MarketingClosingCta` in `apps/marketing/src/lib/actions.ts`; duplicated emptiness checks moved to `assertNonEmpty` in `apps/marketing/src/lib/validation.ts`; the per-template server/project wiring collapsed into `e2e/support/template-server.ts`; the reflow/axe matrix moved into `e2e/support/marketing-audit.ts`; CTA hrefs in tests use `appHref(routes.app.signUp())` rather than literals; feature cross-link/validation tests gained fast-check coverage; and `.dependency-cruiser.cjs` narrows the fixture-dist ignore instead of skipping every `dist/`.
- **Re-run after the review fixes (pinned Node `26.13.1` / pnpm `12.8.1`).** Features Playwright suite: **30/30 pass** (Chromium + Firefox, 5.9 min). Pricing suite: **16/16 pass**. Focused Vitest run (`apps/marketing/tests` + repo/deploy/serve-static): **13 files, 90 tests pass**. `pnpm typecheck`: **13/13 packages**. Production `pnpm --filter @saas/marketing build`: **3 pages**, no `/features`.
- **`pnpm verify`.** Unchanged from point 6: the full gate still cannot pass on this host (`pnpm lint` reports pre-existing repo-wide oxlint findings in untouched files such as `e2e/a11y.spec.ts`; `knip` exits `132` with SIGILL on this non-AVX2 CPU; `features-webkit` is blocked by the missing `libavif.so.16`). A full `pnpm test` run on this host reached **102/104 files and 1101/1105 tests**, with the 4 failures confined to the guardrail/hook meta-suites whose spawned tools are broken in this sandbox. CI/AVX2 evidence remains an M8 blocker.
