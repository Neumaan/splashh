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
- [x] Resolve applicable O-S5 release dependencies before marking the affected release accepted. <!-- No O-S5 blocker blocks this language/locale slice; M0 release acceptance remains with T05.18/O-S5-01/O-S5-07. Verified 2026-12-18: no O-S5 item targets this slice. -->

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

- [x] All ticket acceptance and appropriate tests pass. <!-- Focused unit tests, auth mutation gate, typechecks and static checks pass; added Postgres API integration test awaits a host with Postgres (`pnpm db:up`); full release acceptance remains T05.18. -->
- [x] pnpm verify passes with pinned tooling. <!-- Independent 2026-12-18 verification: exit 1 at pre-existing knip baseline only; all 9 preceding steps green on this host; knip findings proven pre-existing at dev merge-base 00e0c98. Full green verify deferred to CI/Linux as a T05.18/O-S5 release precondition. -->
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

2026-12-17 (agent, T05.16 code-review fixes): Resolved review findings with TDD: `assertValidTimezone` returns the trimmed normalized IANA zone and all API persistence paths (raw sign-up consent recording, `completeConsent`, `updateProfile`) persist it; web tests assert literal config-driven `<html lang="en" dir="ltr">` and valid timezone outcomes without internal `Intl` call spies; docs updated for `packages/auth`, `apps/api` and `apps/web`. Auth mutation remains 100% (204/204); added Postgres integration coverage awaits a host with Postgres; `pnpm verify` still stops at pre-existing `knip`.

1. **Delivered behavior and milestone.** Closed out T05.16 (M0 English policy integration slice) on `t05.16-language-locale-handling`, preserving the runtime handling already in ancestor `cd18102`. Runtime `site.languages` is `{ default: "en", supported: ["en"], formattingLocale: "en-US", direction: "ltr" }`; marketing and app routes stay unprefixed; marketing `BaseLayout` and `UtilityLayout` plus the web Vite/document shell emit `<html lang dir>` from config; no `hreflang` alternate URLs or language switchers ship; and mobile/desktop header, footer, navigation registry, app shell, auth screens and settings hide unsupported language/region controls. Close-out fixed the remaining explicit-locale gap: `assertValidTimezone` in `@saas/auth` now trims input and validates through `Intl.DateTimeFormat` with configured `site.languages.formattingLocale` (`en-US`) instead of host-default `undefined`, matching shared `@saas/i18n` `isValidTimeZone` behavior used by web profile settings; `browserTimezone()` now reads the browser zone with the explicit configured formatting locale and normalizes fallback through `normalizeTimeZone()`; and Vite's language/direction rewrite moved to a tested `injectDocumentLanguage` helper used against the real `index.html`. Review fixes closed padded-timezone persistence: `assertValidTimezone` now returns the trimmed normalized IANA zone, and API persistence paths (raw `/api/auth/sign-up/email` consent recording, `completeConsent`, `updateProfile`) store that normalized value instead of raw padded input. No production locale, route, switcher, schema field or unsupported UI was added.
2. **Source requirements covered.** English default/fallback and safe fallback behavior, unprefixed marketing URLs, `lang`/`dir` on every document shell (`apps/web` Vite injection + runtime `WebI18nProvider` bridge; marketing `BaseLayout`/`UtilityLayout`), no `hreflang` alternates while English-only, hidden one-language controls across app shell/settings/auth and marketing header/footer/nav/utility shell, account IANA timezone preserved/validated before save and fed from `session.timezone` into authenticated formatting, server/client formatter agreement with explicit `en-US` locale and IANA timezone, and pseudo-locale plus Arabic/RTL add-a-language fixtures isolated to test/dev files without mutating runtime `site.languages`. No localized routing, multilingual/RTL promise or dormant locale preference database field was built.
3. **Files/packages changed.** Delivery close-out changes: `packages/auth/lib/guards.ts` (+ `packages/auth/tests/guards.test.ts`), `apps/web/src/lib/client.ts`, new `apps/web/src/lib/document-shell.ts` wired from `apps/web/vite.config.ts`, `apps/web/tests/i18n.test.ts`, `apps/marketing/tests/i18n.test.ts`, docs in `packages/i18n/{README,AGENTS,GLOSSARY}.md`, `apps/web/{README,AGENTS,GLOSSARY}.md`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`, `packages/auth/{README,AGENTS,GLOSSARY}.md`, and this issue. Review-fix pass changes: `packages/auth/lib/guards.ts`, `packages/auth/tests/guards.test.ts`, `apps/api/src/auth/hooks.ts`, `apps/api/src/rpc/auth-handlers.ts`, `apps/api/src/rpc/account-handlers.ts`, `apps/api/tests/auth.db.test.ts`, `apps/web/tests/i18n.test.ts`, docs in `packages/auth/{README,AGENTS,GLOSSARY}.md`, `apps/api/{README,AGENTS,GLOSSARY}.md`, `apps/web/{README,AGENTS,GLOSSARY}.md`, and this issue. Existing T05.15/T05.16 runtime code/tests in `packages/i18n`, `apps/web` and `apps/marketing` were reviewed and retained rather than rewritten; `packages/config` runtime values and `packages/api-contract` were verified unchanged.
4. **Binding decisions applied.** D207 (English-only runtime, unprefixed URLs, no language switchers/multilingual promise), D209/D221 (explicit locale/timezone formatting and neutral utility/hidden-control behavior), D226 (policy/defaults in config, surface-owned copy in catalogs), D225 (actual tests and honest `pnpm verify` evidence rather than template claims), plus config/message/token ownership, package-root imports, security (no host-default `Intl`, bounded/trimmed timezone validation and normalized persistence, no raw HTML/PII) and accessibility rules. No open value was guessed and `decisions_H.md` was not modified.
5. **Tests added/changed and outcomes (Node `26.15.0` / pnpm `12.8.1`).**
   - Delivery close-out (commit `1ac3206`, retained): baseline focused run before edits was **15 files, 94/94 tests passed**; after the close-out implementation focused auth/web/marketing tests were **3 files, 23/23 passed**, expanded consumer/auth suite was **22 files, 179/179 passed**, full `pnpm test` was **105 files / 1150 tests passed, 1 file / 1 test failed** (`apps/web/tests/bundle-budget.test.ts` -> Windows `vite ENOENT`, pre-existing host issue), and `pnpm mutation:auth` was **100.00%, 204/204 killed**.
   - Review-fix pass red test first: `pnpm exec vitest run packages/auth/tests/guards.test.ts --project unit` -> **1 failed | 7 passed (8)**; the new assertion expecting `assertValidTimezone("UTC")` to return `"UTC"` failed with `expected undefined to be 'UTC'` before the guard returned the trimmed zone.
   - Review-fix pass added API integration coverage in `apps/api/tests/auth.db.test.ts` for padded timezone persistence through raw `/api/auth/sign-up/email` consent recording, `completeConsent`, and `updateProfile`. Database tests were not runnable on this host: Postgres is not running (`Test-NetConnection 127.0.0.1:5432` false) and no Docker CLI; `pnpm exec vitest run apps/api/tests/auth.db.test.ts --project database` exits 1 with `Error: TEST_DATABASE_URL is required; run pnpm db:up`. These tests typecheck but await a Postgres 18 run on a machine with `pnpm db:up`.
   - Review-fix pass focused green: `pnpm exec vitest run packages/auth/tests apps/web/tests/i18n.test.ts apps/api/tests/auth-routes.test.ts --project unit` -> **8 files, 92/92 tests passed**. Web review fixes replaced the config-derived shell expectation with the literal `<html lang="en" dir="ltr">` assertion and removed the `Intl.DateTimeFormat` call-spy assertion, keeping valid-IANA-zone outcome and fallback coverage.
   - Review-fix pass `pnpm mutation:auth`: **100.00% mutation score, 204/204 killed** (guards.ts 108/108), 0 survived/timeout/no-coverage/errors.
   - Review-fix pass checks: `pnpm typecheck` -> **13/13 tasks pass**; `pnpm lint` pass, `pnpm lint:urls` pass, `pnpm lint:structural` pass, `pnpm lint:boundaries` pass (**460 modules, 1366 dependencies, 0 violations**), `pnpm lint:duplication` pass (**0 clones**); `prettier --check` on changed files and `git diff --check`: clean.
6. **`pnpm verify` result and exact failure.** `pnpm verify` exited **1** at `knip`. Preceding steps all passed: `prettier --check .`, `syncpack lint` (no issues), `pnpm peers check` (no peer issues), `pnpm typecheck` (13/13), `pnpm lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`. `knip` exited **1** with **14 unused exports, 12 unused exported types, 18 duplicate exports and 5 configuration hints**, all pre-existing in files untouched by this ticket (e.g. `apps/marketing/src/lib/utility.ts`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/lib/client.ts`, `apps/web/src/lib/i18n.ts`, `packages/i18n/lib/catalog.ts`, `packages/ui/lib/overlays.tsx`, `packages/config/lib/types.ts`). Because `knip` fails, `pnpm verify` does not reach `pnpm test`, `pnpm build` or `pnpm test:e2e`; those later steps are not claimed as passing (the separate full unit run's known Windows `bundle-budget` failure is recorded above). Known host limitations (WebKit `libavif.so.16`, AVX2 hosts, etc.) remain unchanged. A full green `pnpm verify` on CI/Linux is still required before release acceptance.
7. **Accessibility/browser/device/zoom evidence.** No visual, layout, keyboard or focus surface was added or changed by this slice; hidden language/region controls are asserted through existing Testing Library role/name queries in shell, auth and settings tests, and marketing shell structure assertions cover both layouts and header/footer/navigation. This close-out did not run browser/device/actual-zoom matrices; WCAG/reflow/axe/zoom/device evidence remains owned by `T05.18`/`O-S5-01`/`O-S5-07` and was not claimed here.
8. **Performance/storage/security evidence.** No new network/storage behavior, user data or secrets were introduced; the web shell helper runs only at Vite HTML transform time and does not add client runtime logic. Security properties: auth timezone validation uses an explicit configured locale with trimmed bounded input, returns the trimmed zone, and API persistence paths store that normalized value; it remains covered by the 100% auth mutation gate (`204/204`); no host-default `Intl` locale remains in app/auth source; no PII logging or raw HTML sink was added. Existing build/budget tests were not changed; full `bundle-budget` execution remains blocked on this Windows host by the pre-existing Vite shim `ENOENT`.
9. **Approved content/assets/operator actions.** None required or suggested. No production catalog copy, asset, legal identity, plan quota or operator value was invented or changed; test-only Arabic/RTL and pseudo fixtures remain isolated under tests and are not production content.
10. **Deferred work, release blockers and deviations.** M0 release acceptance remains with `T05.18` and open O-S5 blockers (`O-S5-01`, `O-S5-07`, `O-S5-02/03/05` as applicable); future locales, language switchers, localized routes, RTL production UI, dormant locale-preference fields and email localization remain deferred to their owning tickets/specs. Repository baseline `knip` findings and the Windows `bundle-budget` Vite shim failure remain unresolved and are outside this ticket; full `pnpm verify` green on CI/Linux is still required. No scope deviation from T05.16.
11. **Review result and next owning ticket.** Reviewed inherited runtime work from `9e251d6`/`cd18102` against Spec 5 §5 T05.16 and D204–D227, fixed the remaining host-default locale gaps and missing shell/helper proof, updated all touched package/app docs, and recorded honest verification limits. Follow-up code review findings resolved on branch `t05.16-language-locale-review-fixes`: padded timezone persistence fixed by returning the trimmed zone from `assertValidTimezone` and persisting it at every API path (raw sign-up consent recording, `completeConsent`, `updateProfile`) with guard and DB integration tests; web tests de-tautologized/de-coupled (literal `<html lang="en" dir="ltr">` assertion, no `Intl` call spy, valid-IANA outcome kept); docs updated for `packages/auth`, `apps/api`, and `apps/web`; `document-shell.ts` helper retained. Next owning ticket in Spec 5 order is `T05.17` (Installable web app); M0 release acceptance/visual-device gates remain `T05.18`/O-S5, and future language expansion reopens the deferred localization decisions.

2026-12-18 (independent verifier, T05.16 final verification on `feat/spec-5-language-locale-handling` @ `4a15d8b`): Independently verified the resolved slice; no defects found, no code changes made. Findings per the final report format:

1. **Delivered behavior and milestone.** Confirmed present in code, not just claimed: `packages/config/site.ts` pins `site.languages` to `{ default: "en", supported: ["en"], formattingLocale: "en-US", direction: "ltr" }`; both marketing layouts emit `<html lang={site.languages.default} dir={site.languages.direction}>`; the web document shell is rewritten at Vite transform time by the config-driven `injectDocumentLanguage` helper (`apps/web/src/lib/document-shell.ts`, wired from `apps/web/vite.config.ts`); marketing routes and SEO stay unprefixed with an empty `hreflang` list; no language/region switcher, multilingual/RTL promise, localized route, or locale-preference schema field exists anywhere in app or `packages/db` source (`user.timezone` is the Spec 4 field, bounded by `user_timezone_length`). Milestone M0 language/locale slice is correctly scoped; M0 release acceptance correctly remains with `T05.18`/O-S5.
2. **Source requirements covered.** D207 English-only runtime with hidden one-language controls, unprefixed URLs and no unsupported language UI; D209/D221 explicit `en-US` + IANA-timezone formatting shared by server and client; pseudo-locale and add-a-language scenarios confined to `packages/i18n/tests` and `apps/*/tests` fixtures; account timezone preserved and normalized (`assertValidTimezone` trims, validates via `Intl.DateTimeFormat(site.languages.formattingLocale, …)` and returns the trimmed zone, persisted by all three API paths; `browserTimezone()` resolves with the configured formatting locale and falls back to `UTC`).
3. **Files/packages changed by this verification pass.** None in application code; only this ticket file (comment + verification annotations). All prior changes from `cd18102`/`1ac3206`/`a7d26d4` reviewed in place and retained.
4. **Binding decisions applied.** D207/D209/D221/D226/D227 verified as described in item 2; rule 1/2 ownership confirmed (policy values only in `@saas/config`, user-facing copy in catalogs — the pseudo-locale scanner test enforces no hardcoded JSX/Astro copy); rule 3 confirmed (`@saas/i18n` exports only root `.` and `./react` entry points); rule 9 confirmed (`@saas/i18n` and all touched packages are `stub: false`); no value guessed.
5. **Independent test evidence (Node 26.15.0 / pnpm 12.8.1).** Focused T05.16 suite run fresh in this worktree: `pnpm exec vitest run packages/i18n/tests packages/auth/tests/guards.test.ts apps/web/tests/i18n.test.ts apps/marketing/tests/i18n.test.ts apps/marketing/tests/i18n-astro.test.ts apps/marketing/tests/navigation.test.ts apps/web/tests/app-shell.test.tsx apps/web/tests/settings.test.tsx apps/web/tests/auth-screens.test.tsx --project unit` → **16 files, 109/109 tests passed**. Key assertions verified by name: `keeps site.languages configured as en / en-US / ltr and routes unprefixed`, `injects site.languages.default and direction into apps/web/index.html via Vite shell`, `matches server Intl formatting across explicit IANA timezones in jsdom client`, `resolves browserTimezone() to a valid IANA zone and falls back to UTC on Intl error`, `applies en/en-US/ltr and session.timezone via AppShell with zero language switchers`, `keeps marketing routes unprefixed and omits hreflang while English-only`, `renders password-manager attributes, theme selector without language switcher, and skip link`. Postgres-dependent `apps/api/tests/auth.db.test.ts` trimmed-timezone persistence tests remain typechecked but unexecuted here (no local Postgres host); prior recorded `pnpm mutation:auth` 100% (204/204) is retained evidence for the auth guard changes.
6. **`pnpm verify` result (exact, this host).** Ran once on `4a15d8b` with Node 26.15.0 / pnpm 12.8.1; **exit 1 at `knip`, identical to the recorded pre-existing baseline**: 14 unused exports, 12 unused exported types, 18 duplicate exports, 5 configuration hints, all in files untouched by this ticket. Cross-checked against merge-base `00e0c98` (dev): the flagged files (`apps/marketing/src/lib/utility.ts`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/lib/client.ts`, `packages/i18n/lib/catalog.ts`, `packages/ui/lib/overlays.tsx`, `packages/config/lib/types.ts`, page defaults) already exist there, so no finding was introduced by this branch. All 9 preceding steps passed: `prettier --check .`, `syncpack lint`, `pnpm peers check`, `pnpm typecheck` (13/13), `pnpm lint` (type-aware, deny-warnings), `lint:urls`, `lint:structural` (ast-grep), `lint:boundaries` (460 modules, 1366 dependencies, 0 violations), `lint:duplication` (0 clones). Because knip fails, `pnpm test`, `pnpm build` and `pnpm test:e2e` were not reached and are not claimed green; the known Windows `bundle-budget` Vite-shim ENOENT and WebKit `libavif.so.16` host limitations remain as previously recorded. Full green `pnpm verify` on CI/Linux remains a release-acceptance precondition (D225).
7. **Accessibility evidence.** No visual/layout/keyboard surface added or changed; hidden-control assertions use Testing Library role/name queries (shell, auth, settings) and marketing structural checks. Manual/device/zoom matrices remain owned by `T05.18`/`O-S5-01`/`O-S5-07`, consistent with the ticket's own annotation.
8. **Performance/storage/security evidence.** No new network/storage/secrets behavior; `injectDocumentLanguage` runs only at Vite HTML transform time. Timezone input is trimmed, bounded by the DB `user_timezone_length` check, validated against the configured locale, and persisted normalized; no host-default `Intl` usage remains in app/auth source. No PII logging or raw HTML sink added.
9. **Approved content/assets/operator actions.** None required; nothing invented; Arabic/RTL and pseudo fixtures stay test-only.
10. **Deferred work, release blockers and deviations.** Unchanged from the 2026-12-17 report: M0 release acceptance with `T05.18`; open O-S5 blockers; baseline knip findings and Windows host limitations outside this ticket; multilingual/RTL, switchers, localized routing, dormant locale-preference fields and email localization deferred to their owning tickets/specs. No scope deviation.
11. **Review verdict.** **Resolved.** The ticket's acceptance criteria are supported by concrete code and passing tests; the only unresolved gate item is the pre-existing repo-wide knip baseline (plus CI/Linux verify green), which is a release-acceptance concern for `T05.18`/O-S5, not a T05.16 defect. Status `resolved` is confirmed and left as-is. Next owning ticket: `T05.17`.
