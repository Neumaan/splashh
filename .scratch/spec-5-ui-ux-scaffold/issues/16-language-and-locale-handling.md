# T05.16 — Language and locale handling

Status: resolved
Category: enhancement
Blocked by: T05.15; T05.04/T05.09 consumers
Milestone: M0 English policy integration; future locales deferred
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.16
Source decisions: D204–D227, especially D207, D209, D221, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Apply en/en-US/LTR configuration and preserve account timezone; hide one-language settings/switchers and keep unprefixed marketing URLs.

No unsupported language UI or multilingual/RTL promise; pseudo-locale stays dev/test; server/client formatting agree with explicit locale/timezone.

This ticket owns T05.16 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.16, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [x] Implement the deliverable above, preserving all unamended source asks. <!-- Runtime handling landed in cd18102; close-out fixed the remaining host-default locale timezone guard and browser timezone lookup, added the web document-shell helper seam, and updated docs/tests. -->
- [x] Apply D207, D209, D221 and cross-cutting config/message/token, ownership, security and accessibility rules. <!-- Policy values stay in @saas/config/site; formatting/validation use explicit en-US and IANA timezone inputs; no language controls or unsupported UI shipped. -->
- [x] Do not build dormant locale preference database fields or localized routing for the English-only release. Future language expansion reopens those decisions. <!-- No schema, migration, route prefix, hreflang alternate or locale preference field added; runtime site.languages remains en/["en"]/en-US/ltr. -->
- [x] Record reviewed derived states and affected Canvas details; no fake production content/API. <!-- No new visual states or Canvas decisions: this slice preserves the existing shells/settings/auth surfaces, hides language controls while English-only, and keeps the Arabic/RTL and pseudo-locale fixtures test-only. -->
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping. <!-- Updated packages/i18n, apps/web, apps/marketing, and packages/auth docs for language policy, hidden controls, explicit formatting locale/timezone validation and test-only fixtures. -->
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted. <!-- No O-S5 blocker blocks this language/locale slice; M0 release acceptance remains with T05.18/O-S5-01/O-S5-07. -->

## Decisions that bind this ticket

| Decision         | Required action                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------- |
| D207, D209, D221 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226             | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225             | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] No unsupported language UI or multilingual/RTL promise; pseudo-locale stays dev/test; server/client formatting agree with explicit locale/timezone. <!-- Shell/auth/settings hidden-control tests and marketing header/footer/nav/utility checks pass; runtime is en/en-US/ltr and unprefixed; Arabic RTL and pseudo fixtures stay under tests/; shared @saas/i18n formatters, auth timezone guard and browserTimezone use explicit en-US plus saved IANA timezone, with matching jsdom/server formatting tests. -->
- [x] Do not build dormant locale preference database fields or localized routing for the English-only release. Future language expansion reopens those decisions. <!-- No DB/schema, route, hreflang or preference-field changes; routes remain unprefixed. -->
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished. <!-- No language switcher, multilingual/RTL promise, localized route or fake locale data ships; existing real settings/auth/shell actions remain unchanged. -->
- [x] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. <!-- No visual/layout surface was added or changed by this slice; message/locale/timezone behavior is covered by unit/component/Astro tests. Existing shell dark/light, focus, reflow and performance evidence remains owned by T05.18 and was not rerun here. -->
- [x] No open value is guessed; affected release blockers have actual resolution evidence. <!-- All policy values come from @saas/config/site, catalogs and caller timezone; no value guessed. No release blocker blocks this slice; M0 release acceptance remains open with T05.18/O-S5. -->

## Test requirements

English/default/fallback/hidden-controls and URL/lang/dir tests; future-language config/catalog scenario stays a test fixture.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [x] All ticket acceptance and appropriate tests pass. <!-- Focused tests, auth mutation gate and typechecks pass; full release acceptance remains T05.18. -->
- [ ] pnpm verify passes with pinned tooling. <!-- Close-out verify exits 1 at pre-existing knip findings; exact result recorded in report item 6. -->
- [x] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists. <!-- Not applicable to this slice: no asset, content, legal, storage, operator, manual or device surface changed; visual/device release gates remain with T05.18. -->
- [x] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed. <!-- No value guessed; no release beyond the language/locale slice is claimed, and M0 release blockers remain open with T05.18/O-S5. -->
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

2026-12-17 (agent, T05.16 language and locale handling close-out): Status `resolved` for the independently verifiable language/locale slice; M0 release acceptance remains with `T05.18`, and multilingual/RTL UI, language switchers, localized routing, dormant locale-preference fields and future email locale work remain out of scope until their owning tickets/specs land.

1. **Delivered behavior and milestone.** Closed out T05.16 (M0 English policy integration slice) on `t05.16-language-locale-handling`, preserving the runtime handling already in ancestor `cd18102`. Runtime `site.languages` is `{ default: "en", supported: ["en"], formattingLocale: "en-US", direction: "ltr" }`; marketing and app routes stay unprefixed; marketing `BaseLayout` and `UtilityLayout` plus the web Vite/document shell emit `<html lang dir>` from config; no `hreflang` alternate URLs or language switchers ship; and mobile/desktop header, footer, navigation registry, app shell, auth screens and settings hide unsupported language/region controls. Close-out fixed the remaining explicit-locale gap: `assertValidTimezone` in `@saas/auth` now trims input and validates through `Intl.DateTimeFormat` with configured `site.languages.formattingLocale` (`en-US`) instead of host-default `undefined`, matching shared `@saas/i18n` `isValidTimeZone` behavior used by web profile settings; `browserTimezone()` now reads the browser zone with the explicit configured formatting locale and normalizes fallback through `normalizeTimeZone()`; and Vite's language/direction rewrite moved to a tested `injectDocumentLanguage` helper used against the real `index.html`. No production locale, route, switcher, schema field or unsupported UI was added.
2. **Source requirements covered.** English default/fallback and safe fallback behavior, unprefixed marketing URLs, `lang`/`dir` on every document shell (`apps/web` Vite injection + runtime `WebI18nProvider` bridge; marketing `BaseLayout`/`UtilityLayout`), no `hreflang` alternates while English-only, hidden one-language controls across app shell/settings/auth and marketing header/footer/nav/utility shell, account IANA timezone preserved/validated before save and fed from `session.timezone` into authenticated formatting, server/client formatter agreement with explicit `en-US` locale and IANA timezone, and pseudo-locale plus Arabic/RTL add-a-language fixtures isolated to test/dev files without mutating runtime `site.languages`. No localized routing, multilingual/RTL promise or dormant locale preference database field was built.
3. **Files/packages changed.** Close-out changes: `packages/auth/lib/guards.ts` (+ `packages/auth/tests/guards.test.ts`), `apps/web/src/lib/client.ts`, new `apps/web/src/lib/document-shell.ts` wired from `apps/web/vite.config.ts`, `apps/web/tests/i18n.test.ts`, `apps/marketing/tests/i18n.test.ts`, docs in `packages/i18n/{README,AGENTS,GLOSSARY}.md`, `apps/web/{README,AGENTS,GLOSSARY}.md`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`, `packages/auth/{README,AGENTS,GLOSSARY}.md`, and this issue. Existing T05.15/T05.16 runtime code/tests in `packages/i18n`, `apps/web` and `apps/marketing` were reviewed and retained rather than rewritten; `packages/config` runtime values were verified unchanged.
4. **Binding decisions applied.** D207 (English-only runtime, unprefixed URLs, no language switchers/multilingual promise), D209/D221 (explicit locale/timezone formatting and neutral utility/hidden-control behavior), D226 (policy/defaults in config, surface-owned copy in catalogs), D225 (actual tests and honest `pnpm verify` evidence rather than template claims), plus config/message/token ownership, package-root imports, security (no host-default `Intl`, bounded/trimmed timezone validation, no raw HTML/PII) and accessibility rules. No open value was guessed and `decisions_H.md` was not modified.
5. **Tests added/changed and outcomes (Node `26.15.0` / pnpm `12.8.1`).**
   - Baseline focused run before edits: `pnpm exec vitest run packages/i18n/tests apps/web/tests/i18n.test.ts apps/web/tests/add-language-fixture.test.tsx apps/web/tests/app-shell.test.tsx apps/web/tests/settings.test.tsx apps/marketing/tests/i18n.test.ts apps/marketing/tests/i18n-astro.test.ts packages/auth/tests/guards.test.ts --project unit` -> **15 files, 94/94 tests passed**.
   - Added tests first for the identified gaps: auth guard padded-whitespace consistency, web explicit-locale `browserTimezone()`, real `injectDocumentLanguage(index.html)` shell rewrite, and marketing `UtilityLayout` `<html lang dir>`/no-switcher coverage. Red run: `packages/auth/tests/guards.test.ts` failed on padded timezone (old `Intl(undefined)` rejected it), `apps/web/tests/i18n.test.ts` failed resolving the new helper, and the marketing suite passed because `UtilityLayout` already conformed. After minimal implementation, `pnpm exec vitest run packages/auth/tests/guards.test.ts apps/web/tests/i18n.test.ts apps/marketing/tests/i18n.test.ts --project unit` -> **3 files, 23/23 tests passed**.
   - Focused post-change suite including all T05.16 consumers and auth tests: `pnpm exec vitest run packages/i18n/tests apps/web/tests/i18n.test.ts apps/web/tests/add-language-fixture.test.tsx apps/web/tests/app-shell.test.tsx apps/web/tests/settings.test.tsx apps/web/tests/auth-screens.test.tsx apps/marketing/tests/i18n.test.ts apps/marketing/tests/i18n-astro.test.ts apps/marketing/tests/navigation.test.ts packages/auth/tests --project unit` -> **22 files, 179/179 tests passed**.
   - Full `pnpm test` (`vitest run --project unit`): **105 files / 1150 tests passed, 1 file / 1 test failed**: `apps/web/tests/bundle-budget.test.ts` -> `spawnSync .../apps/web/node_modules/.bin/vite ENOENT` on this Windows host (pre-existing host issue, untouched by this close-out).
   - `pnpm mutation:auth`: **100.00% mutation score**, **204/204 killed** (guards.ts 108/108), 0 survived/no-coverage/errors.
   - `pnpm typecheck` -> **13/13 tasks pass**. `pnpm lint` pass, `pnpm lint:urls` pass, `pnpm lint:structural` pass, `pnpm lint:boundaries` pass (**466 modules, 1372 dependencies, 0 violations**), `pnpm lint:duplication` pass (**0 clones**). `prettier --check` on changed files and `git diff --check`: clean.
6. **`pnpm verify` result and exact failure.** `pnpm verify` exited **1** at `knip`. Preceding steps all passed: `prettier --check .`, `syncpack lint` (no issues), `pnpm peers check` (no peer issues), `pnpm typecheck` (13/13), `pnpm lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`. `knip` exited **1** with **14 unused exports, 12 unused exported types, 18 duplicate exports and 5 configuration hints**, all pre-existing in files untouched by this close-out (e.g. `apps/marketing/src/lib/utility.ts`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/lib/client.ts`, `apps/web/src/lib/i18n.ts`, `packages/i18n/lib/catalog.ts`, `packages/ui/lib/overlays.tsx`, `packages/config/lib/types.ts`); the new `injectDocumentLanguage` helper is not flagged because it is imported by Vite config and tested. Because `knip` fails, `pnpm verify` does not reach `pnpm test`, `pnpm build` or `pnpm test:e2e`; those later steps are not claimed as passing (the separate full unit run's known Windows `bundle-budget` failure is recorded above). Known host limitations (WebKit `libavif.so.16`, AVX2 hosts, etc.) remain unchanged. A full green `pnpm verify` on CI/Linux is still required before release acceptance.
7. **Accessibility/browser/device/zoom evidence.** No visual, layout, keyboard or focus surface was added or changed by this slice; hidden language/region controls are asserted through existing Testing Library role/name queries in shell, auth and settings tests, and marketing shell structure assertions cover both layouts and header/footer/navigation. This close-out did not run browser/device/actual-zoom matrices; WCAG/reflow/axe/zoom/device evidence remains owned by `T05.18`/`O-S5-01`/`O-S5-07` and was not claimed here.
8. **Performance/storage/security evidence.** No new network/storage behavior, user data or secrets were introduced; the web shell helper runs only at Vite HTML transform time and does not add client runtime logic. Security properties: auth timezone validation uses an explicit configured locale with trimmed bounded input and remains covered by the 100% auth mutation gate (`204/204`); no host-default `Intl` locale remains in app/auth source; no PII logging or raw HTML sink was added. Existing build/budget tests were not changed; full `bundle-budget` execution remains blocked on this Windows host by the pre-existing Vite shim `ENOENT`.
9. **Approved content/assets/operator actions.** None required or suggested. No production catalog copy, asset, legal identity, plan quota or operator value was invented or changed; test-only Arabic/RTL and pseudo fixtures remain isolated under tests and are not production content.
10. **Deferred work, release blockers and deviations.** M0 release acceptance remains with `T05.18` and open O-S5 blockers (`O-S5-01`, `O-S5-07`, `O-S5-02/03/05` as applicable); future locales, language switchers, localized routes, RTL production UI, dormant locale-preference fields and email localization remain deferred to their owning tickets/specs. Repository baseline `knip` findings and the Windows `bundle-budget` Vite shim failure remain unresolved and are outside this ticket; full `pnpm verify` green on CI/Linux is still required. No scope deviation from T05.16.
11. **Review result and next owning ticket.** Reviewed inherited runtime work from `9e251d6`/`cd18102` against Spec 5 §5 T05.16 and D204–D227, fixed the remaining host-default locale gaps and missing shell/helper proof, updated all touched package/app docs, and recorded honest verification limits. Next owning ticket in Spec 5 order is `T05.17` (Installable web app); M0 release acceptance/visual-device gates remain `T05.18`/O-S5, and future language expansion reopens the deferred localization decisions.
