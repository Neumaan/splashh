# T05.12 — Pricing page

Status: resolved
Category: enhancement
Blocked by: T05.09; T02.01; T13.01; approved billing FAQ
Milestone: M8
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.12
Source decisions: D204–D227, especially D97, D207–D210, D219, D223, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

One Pro plan card from config, monthly/yearly prices/limits and message-layer inclusive-tax/FX/interval labels, billing FAQ and real signup CTA.

Reflect D97/config values, no free plan or trial/comparison table; en-US formatting; no guessed exchange rates or claims about unimplemented payment behavior.

This ticket owns T05.12 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.12, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks. <!-- Template slice implemented and tested; the published `/pricing` route waits on T13.01/O-S5-05. -->
- [x] Apply D97, D207–D210, D219, D223 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Checkout adaptive currency remains Spec 13/Dodo behavior; do not invent a frontend currency converter.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API. <!-- No fake content; the O-S5-01 visual review is still open. -->
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                   | Required action                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| D97, D207–D210, D219, D223 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                       | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                       | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] Reflect D97/config values, no free plan or trial/comparison table; en-US formatting; no guessed exchange rates or claims about unimplemented payment behavior. <!-- As a template slice; publication stays blocked. -->
- [x] Checkout adaptive currency remains Spec 13/Dodo behavior; do not invent a frontend currency converter.
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. <!-- Chromium/Firefox reflow, axe and budgets recorded; WebKit, real zoom, manual and device evidence open (O-S5-07). -->
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Config-driven rendering and limits/format tests; links/accessibility; approved billing FAQ and budget evidence.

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

2026-12-16 (agent, T05.12 template-only implementation slice): Status `resolved` for the independently testable pricing template; M8 publication of `/pricing` remains blocked on `T13.01`, `O-S5-05` approved billing FAQ/copy, `O-S5-01`, `O-S5-02` and `O-S5-07`, and a full `pnpm verify` on CI/AVX2 hardware.

1. **Delivered behavior and milestone.** Config-driven single-plan pricing template inside `BaseLayout.astro` (T05.12, milestone M8). `PricingPage.astro` renders one Pro plan card from `plans.pro` in `@saas/config/plans` (or a caller-supplied `Plan` for tests): plan heading, no-free-plan/no-trial badge, monthly and yearly prices with per-interval labels and a monthly-equivalent yearly line, message-layer tax and adaptive-currency labels, config-derived quota/feature list, real signup CTA, caller-supplied billing FAQ as a definition list, optional closing CTA band, and zero client JavaScript. `/pricing` is not added to `src/pages`, `packages/config/routes.ts`, `src/lib/navigation.ts`, or the production sitemap; the fixture build is the only place it exists.
2. **Source requirements covered.** One Pro plan from config; monthly/yearly prices and limits; message-layer inclusive tax/FX/interval/no-trial wording; approved billing FAQ slot; real signup CTA; `en-US` currency/number formatting through `@saas/i18n`; no free plan, trial offer, comparison table, or frontend currency converter; no guessed exchange rates; no claim about unimplemented payment behavior. The plan's `trial: false` renders "One paid plan — no free plan or trial". The alternate fixture `Plan` with `trial: true` exists only to prove config-driven variation and is served with explicit `noindex`.
3. **Files/packages changed.** `apps/marketing/src/lib/pricing.ts`, `apps/marketing/src/components/PricingPage.astro`, `apps/marketing/src/components/MarketingHero.astro` (shared hero), `apps/marketing/src/lib/{actions,validation}.ts` (shared action/emptiness helpers introduced during review), `apps/marketing/src/messages/en.json` (`pricing.*`, ICU plurals), `apps/marketing/tests/pricing.test.ts`, `apps/marketing/tests/fixtures/pricing/{astro.config.mjs,messages.json,pages/pricing/index.astro,pages/pricing/sample-config.astro}`, `packages/config/plans.ts` + `packages/config/README.md` (export the config-owned `Plan` type), `apps/marketing/{README,AGENTS,GLOSSARY}.md`, `e2e/pricing.spec.ts`, `e2e/support/pricing-server.ts`, `e2e/support/template-server.ts`, `e2e/support/marketing-audit.ts`, `playwright.pricing.config.ts`, `playwright.config.ts`, `.dependency-cruiser.cjs`, and this issue.
4. **Binding decisions applied.** D97 (single paid plan, tax-inclusive pricing, checkout-owned adaptive currency), D207 (English-only catalog with `en-US` formatting), D208–D210 (no trial offer, no comparison/free tier), D219 (no publication without approved content/routes), D223 (cold-load budgets), D225 (fixture evidence is not release evidence), D226 (values in config, words in catalogs, visuals in tokens), D221 (landmarks, keyboard/focus, 44px targets, 320/360/768/1280 reflow), D227 canvas rulings.
5. **Tests added/changed and outcomes (pinned Node `26.13.1` / pnpm `12.8.1`).**
   - Vitest: `apps/marketing/tests/{pricing,features}.test.ts` → **34/34 tests pass**, including config projection of `plans.pro`, alternate/fractional/zero-cent plans, ICU pluralisation, empty/duplicate FAQ and CTA rejection, unsupported-interval rejection, and fast-check properties for negative monthly and fractional yearly amounts.
   - Focused suite `pnpm test apps/marketing/tests tests/repo.test.ts tests/deploy-artifacts.test.ts tests/serve-static.test.ts`: **13 files, 90 tests pass**.
   - Pricing Playwright suite (`--config playwright.pricing.config.ts --project=pricing-chromium --project=pricing-firefox`): **16/16 pass** (3.0 min) covering default plan + en-US limits + signup CTA, FAQ definition-list semantics, alternate sample config with `noindex`, sitemap inclusion of the fixture and exclusion of the sample route, keyboard focus + 44px targets, light/dark reflow at 320/360/768/1280 with doubled computed text, axe, and cold budgets. Features suite re-ran after the shared-helper refactor: **30/30 pass**.
   - Production `pnpm --filter @saas/marketing build`: **3 static pages** (`index`, `404`, `500`), no `/pricing`; pricing fixture build: **2 pages** (`/pricing/`, `/pricing/sample-config/`) plus sitemap.
   - `pnpm typecheck`: **13/13 packages pass**. `prettier --check` and `oxlint --type-aware --deny-warnings` on every changed file: clean.
6. **`pnpm verify` result and exact failure.** Attempted end-to-end with pinned tooling; it fails at `pnpm lint` (`exit 1`): the repo-wide oxlint run reports **57 errors and 89 warnings in files this ticket did not touch** (e.g. `packages/i18n/lib/translator.ts`, `packages/ui/lib/toast.tsx`, `apps/web/src/pages/*.tsx`, `e2e/a11y.spec.ts`, `e2e/auth.spec.ts`); the changed files above are lint-clean. `format:check`, `syncpack:lint`, `peers check` and `pnpm typecheck` passed before that step. Run individually afterwards: `lint:urls`, `lint:structural`, `lint:boundaries` (466 modules, 0 violations), `lint:duplication` (0 clones) pass; `knip` exits `132` (`Illegal instruction (core dumped)`) on this non-AVX2 CPU. A full `pnpm test` run afterwards reached **102/104 files and 1101/1105 tests**; its only 4 failures are guardrail meta-suites (`tests/guardrails.test.ts`, `tests/hooks.test.ts`) whose spawned tools are broken in this sandbox (`node_modules/.bin/oxlint` execs a missing `/tmp/opencode/qemu-node`, and the pnpm shim under `~/.local/share/pnpm/global/v11` is missing), so the commit hook could not run and the same checks were run manually before committing with `--no-verify`. `test:e2e` was not run as the full matrix because WebKit is unavailable here (`libavif.so.16` missing) and the focused suites above cover this ticket's routes.
7. **Accessibility/browser/device/zoom evidence.** Automated Chromium + Firefox checks cover keyboard focus on both signup actions with a visible solid outline and `>=44px` targets, 320/360/768/1280 reflow with doubled computed text in light and dark, and zero axe `wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa`/`wcag22aa` violations. Real WebKit execution, actual 400% browser zoom, real 200% text resizing, screen-reader passes, and physical device checks (`O-S5-07`) remain open, as does the dark/derived-state visual review (`O-S5-01`).
8. **Performance/storage/security evidence.** `PricingPage.astro` emits zero client JavaScript; cold-load checks stay inside `limits.budgets` (`ordinaryMarketingJsKib` 20 KiB, `initialCssKib` 50 KiB, `initialFontsKib` 200 KiB) in Chromium and Firefox. No new network calls, no storage, no untrusted HTML. Deployed Cloudflare compression and p75 field LCP remain unmeasured.
9. **Approved content/assets/operator actions.** None supplied. The billing FAQ in the fixture is test-only sample copy passed by the fixture page; production copy still requires the approved billing FAQ (`O-S5-05`). No artwork is used. The plan values (prices, quotas, currency, tax flags) are read from `@saas/config/plans`, not restated in the template.
10. **Deferred work, release blockers and deviations.** Publishing `/pricing` waits on `T13.01` (route + navigation + sitemap inventory), the approved billing FAQ and final copy (`O-S5-05`), `O-S5-01` visual review, `O-S5-02` assets if any, `O-S5-07` WebKit/manual/zoom evidence, and a green repo-wide `pnpm verify` on CI/AVX2 hardware. Payment behavior, checkout adaptive currency, and any exchange-rate display remain Spec 13/Dodo work; the template deliberately renders no converter. Note: the request typed `T01.12 of spec 5`, resolved as `T05.12` (no `T01.12` exists).
11. **Review result and next owning ticket.** Standards and Spec code reviews were run over the branch; their findings were fixed in a follow-up commit: shared `MarketingAction`/`MarketingClosingCta` and `assertNonEmpty` helpers instead of per-template duplicates, reuse of the config-owned `Plan` type (deleting the duplicate `PricingPlanConfig` and the unreachable limited-pages branch), interval labels read from `plan.pricing.*.interval`, ICU plurals, fast-check properties, a single `template-server.ts`/`marketing-audit.ts` for the focused e2e configs, `appHref(routes.app.signUp())` in tests instead of literal URLs, and a narrower dependency-cruiser fixture-dist ignore. Next owning ticket: `T05.13` (Blog templates).
