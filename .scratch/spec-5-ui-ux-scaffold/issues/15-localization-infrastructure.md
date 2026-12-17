# T05.15 — Localization infrastructure

Status: resolved
Category: enhancement
Blocked by: T02.01; source-only package/template conventions
Milestone: M0
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.15
Source decisions: D204–D227, especially D207–D210, D226, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Create @saas/i18n core before shell integration; English JSON catalogs, typed message keys/ICU slots, thin surface adapters, Intl helpers and validation/guardrails.

React/Astro/email share root API with surface-owned copy; complete English and safe fallback; pseudo/add-language test works without changing runtime policy.

This ticket owns T05.15 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.15, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [x] Implement the deliverable above, preserving all unamended source asks. <!-- Core implemented in 9e251d6; consumer integration in cd18102; close-out adds the minimal Astro render proof and docs. -->
- [x] Apply D207–D210, D226 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Break old circular T05.04 dependency: implement core, then shell integration. Copy packages/example only during implementation; no i18n package/code/dependency is created by this documentation work. <!-- @saas/i18n core landed in 9e251d6 before app integration landed in cd18102. -->
- [x] Record reviewed derived states and affected Canvas details; no fake production content/API. <!-- Infrastructure-only slice adds no UI states, production content, API or routes; fixture copy is test-only. -->
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping. <!-- packages/i18n docs in 9e251d6; apps/web and apps/marketing docs in cd18102 plus the new localization fixture in marketing docs. -->
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted. <!-- No O-S5 blocker blocks this infrastructure slice; M0 release acceptance remains with T05.18/O-S5-01/O-S5-07. -->

## Decisions that bind this ticket

| Decision        | Required action                                                                           |
| --------------- | ----------------------------------------------------------------------------------------- |
| D207–D210, D226 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226            | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225            | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] React/Astro/email share root API with surface-owned copy; complete English and safe fallback; pseudo/add-language test works without changing runtime policy. <!-- React: apps/web adapter + @saas/i18n/react tests; Astro: apps/marketing adapter + new isolated fixture render test; email: @saas/email remains an explicit scaffold, with Node-safe root API without React proven in rich-text.test.ts as its future seam. English catalogs validate; fallback/defect logging and pseudo/add-language fixtures pass without changing site.languages. -->
- [x] Break old circular T05.04 dependency: implement core, then shell integration. Copy packages/example only during implementation; no i18n package/code/dependency is created by this documentation work. <!-- Core 9e251d6 predates app integration cd18102. -->
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished. <!-- Production catalogs, site.languages and routes stay English-only; pseudo-locale and second locale are test/fixture-only; @saas/email is explicitly a scaffold, not a claimed screen. -->
- [x] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. <!-- Infrastructure-only slice: message/ICU/fallback/escaping evidence recorded in unit/Astro tests; no visual, layout, focus, keyboard or performance surface changed; shell visual/a11y evidence remains with T05.18. -->
- [x] No open value is guessed; affected release blockers have actual resolution evidence. <!-- Policy comes from @saas/config/site and catalogs; no value guessed and no release blocker blocks this infrastructure slice. -->

## Test requirements

ICU/key/argument/rich-slot/format/fallback tests; type checks; source scanner fixtures; minimal Astro rendering plus React consumer; no global mutable request locale.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [x] All ticket acceptance and appropriate tests pass. <!-- Infrastructure slice acceptance and focused tests pass; M0 release acceptance remains with T05.18. -->
- [ ] pnpm verify passes with pinned tooling. <!-- Focused checks pass; full verify baseline failure recorded in report item 6. -->
- [x] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists. <!-- Not applicable: infrastructure-only slice introduces no assets, legal/storage/operator content or manual/device surface. -->
- [x] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed. <!-- No value guessed for this slice; no release blocker blocks it. -->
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

2026-12-17 (agent, T05.15 localization infrastructure close-out): Status `resolved` for the independently testable localization infrastructure slice; M0 release acceptance remains with `T05.18`, and production locales, language switchers, translated routes and email templates remain out of scope until their owning tickets/specs land.

1. **Delivered behavior and milestone.** Closed out T05.15 (milestone M0 infrastructure slice) on `feat/spec-5-localization-infrastructure`. The shared `@saas/i18n` core and its React/Astro consumer integration already lived in history: `9e251d6` (`feat(i18n): implement T05.15 shared localization infrastructure`) provided the package-root core API, ICU translator, rich-text renderer, formatter helpers, validation/parity, pseudo-catalog/scanner helpers and docs; `cd18102` (`feat(i18n,web,marketing): implement T05.16 language and locale handling`) wired the surface adapters in `apps/web` and `apps/marketing` and extracted shared timezone validation. This close-out adds the missing real Astro rendering proof through the package-root API and records the final verification state. No production behavior, production locale, switcher, route or link was added; runtime `site.languages` remains `{ default: "en", supported: ["en"], formattingLocale: "en-US", direction: "ltr" }` and `apps/marketing/src/pages` still contains only `index.astro`, `404.astro` and `500.astro`.
2. **Source requirements covered.** Root `@saas/i18n` core remains Node-safe and without React (existing `rich-text.test.ts` executes formatting/rich-text in Node SSR; `react.tsx` is a separate entry point), surface-owned English catalogs and safe fallback, typed ICU slots, `Intl` helpers, validation/parity, source scanner and test-only pseudo/add-language fixtures. `@saas/email` remains the intentional scaffold (`packages/email/index.ts` is empty) and is documented as the future consumer of the same Node-safe root API when its templates land. The new isolated fixture under `apps/marketing/tests/fixtures/i18n` is compiled with Astro 7.4.14 and proves: fixture-owned ICU interpolation and plural output; rich-text slots rendered as caller-supplied `<a>` elements with no raw HTML sink; script-like interpolated content escaped as text (`&lt;script&gt;...`); explicit `en-US` number/date/plural `Intl` formatting; and independent English and test-only pseudo (`en-XA`) translators rendered side by side in one page with different output, then rechecked English output, demonstrating no global mutable request locale.
3. **Files/packages changed.** Close-out adds `apps/marketing/tests/i18n-astro.test.ts`, `apps/marketing/tests/fixtures/i18n/{astro.config.mjs,catalog.ts,messages.json,components/FixtureMessage.astro,pages/index.astro}`, updates `apps/marketing/{README,AGENTS,GLOSSARY}.md` (localization fixture documentation and test-only boundary), and updates this issue. Earlier implementation commits touched `packages/i18n`, `apps/web`, `apps/marketing`, `packages/config` (timezone validation reuse in `cd18102`) and their docs; those files were reviewed, not rewritten in this close-out. No production `src/` file changed in this close-out.
4. **Binding decisions applied.** D207–D210 (English-only runtime policy, surface-owned catalogs, unprefixed routes, no unsupported language/feature), D226 (policy/catalog ownership: fixture copy is test-only and not production content), D219 (no production route/navigation/sitemap publication), D224/D225 (fixture evidence is not release evidence; actual verification reported honestly), plus config/message/token, ownership, security (`Intl`/ICU only, escaped text, no raw HTML, bounded validation in existing package tests) and accessibility rules. No open decision value was guessed and `decisions_H.md` was not modified.
5. **Tests added/changed and outcomes (Node `26.15.0` / pnpm `12.8.1`).**
   - Baseline focused localization run before changes: `pnpm exec vitest run packages/i18n/tests apps/marketing/tests/i18n.test.ts apps/web/tests/i18n.test.ts apps/web/tests/add-language-fixture.test.tsx --project unit` -> **11 files, 64/64 tests pass**.
   - Added `apps/marketing/tests/i18n-astro.test.ts` first; before the fixture existed it failed with missing fixture build output, then after adding the fixture two assertions failed because the new test helper matched the outer wrapper incorrectly; fixed the helper, then ran `pnpm exec vitest run apps/marketing/tests/i18n-astro.test.ts --project unit` -> **1 file, 5/5 tests pass**. No red assertion was retried without a code/test fix.
   - Focused localization run after close-out: `pnpm exec vitest run packages/i18n/tests apps/marketing/tests/i18n.test.ts apps/marketing/tests/i18n-astro.test.ts apps/web/tests/i18n.test.ts apps/web/tests/add-language-fixture.test.tsx --project unit` -> **12 files, 69/69 tests pass** (`packages/i18n` 8 files/39 tests, marketing 2 files/11 tests, web 2 files/19 tests).
   - Full `pnpm test` (`vitest run --project unit`): **105 files / 1150 tests passed, 1 file / 1 test failed**: `apps/web/tests/bundle-budget.test.ts` -> `spawnSync .../apps/web/node_modules/.bin/vite ENOENT` on this Windows host (untouched `apps/web` test; Windows shim issue, not caused by this close-out).
   - `pnpm --filter @saas/i18n typecheck`, `pnpm --filter @saas/marketing typecheck` and `pnpm --filter @saas/web typecheck`: pass. `pnpm typecheck` workspace: **13/13 tasks pass**.
   - `prettier --check` on all changed files: pass. `oxlint --type-aware --deny-warnings` on new TS/config files: pass. `lint:urls` pass, `lint:structural` pass, `lint:boundaries` pass (**465 modules, 1368 dependencies, 0 violations**), `lint:duplication` pass (**0 clones**). `git diff --check`: clean.
6. **`pnpm verify` result and exact failure.** `pnpm verify` exited **1** at `knip`. Preceding steps all passed: `prettier --check .`, `syncpack lint` (no issues), `pnpm peers check` (no peer issues), `pnpm typecheck` (13/13), `pnpm lint` (exit 0), `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`. `knip` exited **1** with **14 unused exports, 12 unused exported types, 18 duplicate exports and 5 configuration hints**, all in pre-existing files untouched by this close-out (e.g. `packages/i18n/lib/catalog.ts`, `apps/marketing/src/lib/utility.ts`, `apps/web/src/lib/*`, `packages/ui/lib/overlays.tsx`, `packages/config/lib/types.ts`); no finding names the new fixture/test. Because `knip` fails, `pnpm verify` does not reach `pnpm test`, `pnpm build` or `pnpm test:e2e`; those later steps were not claimed as passing. Known host limitations (WebKit `libavif.so.16`, etc.) remain unchanged. A full green `pnpm verify` on CI/Linux (AVX2) is still required before release acceptance.
7. **Accessibility/browser/device/zoom evidence.** Not applicable to this infrastructure-only close-out; no visual, keyboard, focus, layout or responsive surface changed. The new test is a static Astro render assertion, not browser/device/zoom evidence; shell visual/a11y/device evidence remains owned by `T05.18`/`O-S5-01`/`O-S5-07`.
8. **Performance/storage/security evidence.** The fixture is build-time static HTML with no client JavaScript, no network or storage behavior; production budgets/cold-resource graphs are unchanged. Security properties exercised: interpolated ICU values are escaped as text (no raw HTML injection), rich-text placeholders render caller-created elements rather than trusted HTML strings, no global mutable locale state, test-only pseudo locale and copy isolated under `tests/fixtures/i18n` and excluded from production routes by test assertion. No PII logging or secrets involved.
9. **Approved content/assets/operator actions.** None required or suggested. Fixture copy (`messages.json`, `Fixture Product`, script-like value) is clearly test-only and is not production content; no production catalog/translation, asset, legal or operator value was invented.
10. **Deferred work, release blockers and deviations.** `@saas/email` product behavior and templates remain deferred to the owning email spec; it is intentionally a scaffold and was not implemented here. Production translated locales, language switchers and localized routes remain unsupported and unbuilt until decided by their owning ticket/spec. `T05.16` runtime language/locale handling is present in `cd18102` but its ticket is intentionally untouched and not closed by this report. M0 release acceptance remains with `T05.18` and open O-S5 blockers; full `pnpm verify` remains blocked by the repo baseline `knip` findings and Windows `bundle-budget` host issue recorded above. No scope deviation from T05.15.
11. **Review result and next owning ticket.** Reviewed core/consumer history plus docs and added the minimal real Astro rendering proof under the public package-root API; no production code changes were needed. Next owning work is no longer T05.15 implementation: `T05.16` consumer handling is already in `cd18102` (ticket left open/untouched as appropriate), M0 acceptance/release remains `T05.18`, and future `@saas/email` templates consume the documented root API when scheduled.
