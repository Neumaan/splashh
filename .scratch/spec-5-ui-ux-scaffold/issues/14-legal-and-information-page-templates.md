# T05.14 — Legal and information page templates

Status: resolved
Category: enhancement
Blocked by: T05.09; T15.06 approved content/version policy; O-S5-03
Milestone: M8; earlier legal presentation where existing auth needs it
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.14
Source decisions: D204–D227, especially D219, D220, D224, D225, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Long-text template with TOC/date/version/print styles, approved legal documents, and configured Contact/support surface.

Required Terms/Privacy/Content/Cookie/Refund/Contact pages contain approved real text and working links; verified platform legal identity renders where applicable.

This ticket owns T05.14 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.14, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks. <!-- Template slice implemented and tested; production publication waits on T15.06/O-S5-03/O-S5-05. -->
- [x] Apply D219, D220, D224, D225 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] No invented legal text or address. Spec 15 resolves notice/categories/consent and legal release content. <!-- Production source/config contain no legal copy or address; fixture copy is test-only. -->
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API. <!-- No fake production content; O-S5-01 visual review remains open. -->
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision               | Required action                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D219, D220, D224, D225 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                   | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                   | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Required Terms/Privacy/Content/Cookie/Refund/Contact pages contain approved real text and working links; verified platform legal identity renders where applicable. <!-- Template slice: all six templates build and render in the isolated fixture plus test-only verified-view evidence; approved production copy/version policy (T15.06/O-S5-05) and operator legal identity (O-S5-03) remain blocked. -->
- [ ] No invented legal text or address. Spec 15 resolves notice/categories/consent and legal release content. <!-- Production remains free of legal copy/address; fixture copy is test-only. -->
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded. <!-- Chromium/Firefox reflow, axe, print, keyboard and budgets recorded; WebKit, real zoom, manual and device evidence open (O-S5-07). -->
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Content-present/version/date/link/print/accessibility checks and operator identity evidence.

Follow Spec 5 §7. Test the highest meaningful public seam; use Vitest/Testing Library for component/logic and real-build Playwright for flows. Real Postgres for DB behavior; no internal mocks/spies, fake endpoints or Playwright MSW. Third-party MSW only where explicitly sanctioned. Use strict TypeScript, public root imports and test-only fixtures; retain inherited auth/security mutation gates when their code changes. Assert user outcomes rather than implementation copies. Exercise failures/role refusals/persistence as applicable. Do not invent extra tests for unchanged unrelated modules. Record manual/device/actual-zoom proofs separately from automation and report any gate failure honestly.

## Execution order

1. Verify dependencies/baseline and preserve existing work.
2. Follow the owning phase in Spec 5 §8; implement a coherent slice with its meaningful tests, using the repository TDD loop where applicable.
3. Review against §5 requirements and canvas rulings, update docs and run pnpm verify.
4. Record results and remaining affected release dependencies; leave unrelated/future features open.

## Definition of Done

- [ ] All ticket acceptance and appropriate tests pass. <!-- Template slice acceptance and tests pass; production content/identity acceptance remains blocked. -->
- [ ] pnpm verify passes with pinned tooling. <!-- Focused checks pass; repo-wide gate still fails on known host/repo issues recorded in the report. -->
- [ ] Applicable reviewed assets/content, legal/storage/operator/manual/device evidence exists.
- [x] The decision frontier for this ticket has no guessed value; actual blockers are resolved for the release being claimed. <!-- No value guessed for the template slice; publication blockers are recorded. -->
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

2026-12-17 (agent, T05.14 template-only implementation slice): Status `resolved` for the independently testable legal/contact template slice; production publication of `/terms`, `/privacy`, `/content`, `/cookie`, `/refund` and `/contact` remains blocked on approved legal/contact copy and version policy (`T15.06`/`O-S5-05`), verified operator legal identity (`O-S5-03`), storage notice/categories/consent (`O-S5-04`), `O-S5-01`, `O-S5-02` if assets are needed, `O-S5-07`, and a full green `pnpm verify` on CI/AVX2 hardware.

1. **Delivered behavior and milestone.** Long-text legal document and contact/support templates inside `BaseLayout.astro` (T05.14, milestone M8 template slice). `LegalDocument.astro` is the production wrapper that validates a caller-supplied Terms/Privacy/Content/Cookie/Refund document, resolves operator identity from `@saas/config/site` only and renders `LegalDocumentView.astro` with heading, summary, `<time datetime>` effective date formatted in `en-US` UTC, version label, in-page table of contents targeting prefixed section anchors, sections with paragraphs/bullets/links, related legal documents and the configured support contact. `ContactPage.astro` renders caller-supplied contact headline/summary/sections plus the configured support contact with no identity override prop. `SupportContact.astro` uses the shared `TextLink.astro` for the configured `site.supportEmail` `mailto:` link and, only when config identity is verified with complete fields, renders `<address>` with legal name and postal address. Production `src/pages` remains `index`, `404` and `500` only; no legal/contact routes, `routes.marketing` keys, navigation links, sitemap entries or production legal copy were added.
2. **Source requirements covered.** All five legal document kinds plus Contact; structural TOC/date/version support; print styles scoped to `data-print-surface` articles that hide header/footer/skip link and render fixed token-backed black-on-white content in both themes; zero client JavaScript; tokens-only styling including fixed `@saas/ui` print tokens; shared `TextLink.astro` 44px link targets; `65ch` reading measure; accessible landmarks/headings; configured support email; config-gated verified identity; bounded validation using config-owned `limits` ceilings for every caller-supplied string, shared `BadRequestError`/`AppError` failures, real calendar dates, safe unique kebab-case section ids, non-empty paragraphs/bullets/labels/hrefs, unsafe URL scheme rejection after stripping C0 controls/DEL/whitespace, unique related hrefs and collision-safe prefixed section/heading ids; catalog-owned structural labels only. No legal text, address, storage policy or consent behavior was invented.
3. **Files/packages changed.** `apps/marketing/src/lib/{legal,validation,seo}.ts`, `apps/marketing/src/components/{LegalDocument,LegalDocumentView,ContactPage,SupportContact,LegalSectionList,TextLink}.astro`, `apps/marketing/src/components/{SiteFooter,SiteHeader,SkipLink}.astro` (shared identity resolver and print hook attributes), `apps/marketing/src/messages/en.json` (`legal.*`, `contact.*`), `apps/marketing/src/styles/global.css` (scoped print rules), `packages/ui/tokens.css` (fixed print tokens), `packages/ui/{README,AGENTS,GLOSSARY}.md`, `packages/ui/tests/contrast.test.ts`, `apps/marketing/tests/legal.test.ts`, `apps/marketing/tests/fixtures/legal/{astro.config.mjs,catalog.ts,pages/[kind].astro,pages/contact.astro,pages/verified.astro}`, `e2e/legal.spec.ts`, `e2e/support/legal-server.ts`, `playwright.legal.config.ts`, `playwright.config.ts`, `apps/marketing/{README,AGENTS,GLOSSARY}.md`, and this issue.
4. **Binding decisions applied.** D219/D220 (no publication, navigation or sitemap entries without approved content/routes; absent approvals omitted rather than faked; production templates never accept caller-supplied legal identity), D224/D225 (no fake storage/consent policy; fixture evidence is not release evidence), D226 (config for email/identity/limits, catalog for words, tokens for visuals), config/message/token/ownership/security/accessibility rules, and inherited pins. `SiteFooter.astro` and `seo.ts` reuse `resolveVerifiedLegalIdentity`; valid-config behavior is unchanged.
5. **Tests added/changed and outcomes (pinned Node `26.15.0` / pnpm `12.8.1`).**
   - Vitest: `pnpm test apps/marketing/tests/legal.test.ts apps/marketing/tests/seo.test.ts apps/marketing/tests/features.test.ts apps/marketing/tests/pricing.test.ts --run` → **4 files, 81/81 tests pass** (`legal.test.ts` 40/40; `seo`/`features`/`pricing` 41/41). Covers vocabulary/type guard, legal and contact view-model labels/dates, config-gated identity resolution with explicit test identity arguments, contact `mailto:` and unverified omission, validation of kinds/copy/dates/ids/paragraphs/bullets/links/related links/unsafe schemes (including whitespace-, C0-control-, DEL- and tab-obfuscated schemes), over-length title/summary/version/section-id/heading/paragraph/bullet/link-label/href/contact-field rejection using `limits`, shared `AppError`/`BadRequestError` failures, collision-safe prefixed generated ids, fast-check blank-copy and safe-href invariants, and the publication gate (no production routes, route keys or navigation entries). `packages/ui/tests/contrast.test.ts` → **1 file, 90/90 tests pass** including fixed print token assertions.
   - Focused Playwright: `pnpm exec playwright test --config playwright.legal.config.ts --project=legal-chromium --project=legal-firefox` → **60/60 tests pass**. Covers all five document routes and Contact, explicit-`noindex` verified fixture route, sitemap inclusion/exclusion, prefixed TOC anchors and in-page navigation, related links, support email, print media in light/dark, keyboard activation and 44px targets under forced colors, light/dark reflow with doubled computed text at 320/360/768/1280 and axe WCAG 2.2 AA across every implemented fixture route (`/terms/`, `/privacy/`, `/content/`, `/cookie/`, `/refund/`, `/contact/`, `/verified/`), and cold-load budgets with zero template client JS.
   - Production `pnpm --filter @saas/marketing build`: **3 static pages** (`index`, `404`, `500`), confirming no legal/contact publication. Fixture build `pnpm --filter @saas/marketing exec astro build --root tests/fixtures/legal`: succeeded, building **7 pages** (`/terms/`, `/privacy/`, `/content/`, `/cookie/`, `/refund/`, `/contact/`, `/verified/`) plus sitemap excluding `/verified/`.
   - `pnpm --filter @saas/marketing typecheck`: pass. `prettier --check` and `oxlint --type-aware --deny-warnings` on changed `.ts`/test files: clean. `lint:urls`, `lint:structural`, `lint:boundaries` (466 modules, 1368 dependencies, 0 violations) and `lint:duplication` (0 clones): pass.
6. **`pnpm verify` result and exact failure.** Not re-run end-to-end on this host in this slice. Known host/repo baseline issues remain as recorded in T05.12: repo-wide `pnpm lint` has pre-existing findings in untouched files, `knip` exits `132` (`Illegal instruction`) on this non-AVX2 CPU, guardrail/hook meta-suites fail on sandbox tool shims, and WebKit is unavailable (`libavif.so.16` missing). All focused checks for this ticket above pass; full `pnpm verify` remains required on CI/AVX2 hardware before release acceptance.
7. **Accessibility/browser/device/zoom evidence.** Automated Chromium + Firefox checks cover keyboard focus with visible solid outline, `>=44px` link targets under forced colors, light/dark print media, and light/dark reflow with doubled computed text at 320/360/768/1280 plus axe `wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa`/`wcag22aa` checks across all seven implemented fixture routes with zero violations. Real WebKit execution, actual 400% browser zoom, real 200% text resizing, screen-reader passes and physical device checks (`O-S5-07`) remain open, as does the dark/derived-state visual review (`O-S5-01`).
8. **Performance/storage/security evidence.** Templates emit zero client JavaScript; cold-load checks stay within `limits.budgets` in Chromium and Firefox. No new network calls, no storage behavior or consent policy, no untrusted HTML, no hardcoded URLs; all link hrefs are length-bounded and validated against `javascript:`, `data:` and `vbscript:` schemes after stripping C0 controls, DEL and whitespace; every caller-supplied string has a config-owned maximum length; validation failures throw shared `AppError`/`BadRequestError`; support email and identity come from `@saas/config/site`; generated section/heading ids are prefixed and verified identity renders only when `verified === true` and both trimmed fields are non-empty.
9. **Approved content/assets/operator actions.** None supplied. Production legal copy, versions, effective dates, contact copy and any postal address remain absent; production keeps `site.legalIdentity` unverified with `legalName: null` and `postalAddress: null`. Fixture copy and the fixture verified identity live only under `apps/marketing/tests/fixtures/legal` and are clearly test-only; the verified fixture route renders `LegalDocumentView` with test-only identity as presentational evidence, is excluded from the sitemap and serves explicit `noindex`.
10. **Deferred work, release blockers and deviations.** Production legal/contact pages, `routes.marketing` entries, navigation links and sitemap publication wait on approved legal/contact text and version policy (`T15.06`/`O-S5-05`), verified operator identity (`O-S5-03`), storage notice/categories/consent requirements (`O-S5-04`), `O-S5-01` visual review, `O-S5-02` assets if needed, `O-S5-07` WebKit/manual/zoom evidence, and a green full `pnpm verify` on CI/AVX2 hardware. No scope from another ticket was implemented to manufacture a working screen.
11. **Review result and next owning ticket.** Implementation followed TDD (red run failed on missing `../src/lib/legal`, then green after implementation) and T05.11/T05.12 precedent; no implementation-coupled mocks were added. `feat/spec-5-legal-information-templates` was merged into the ticket branch (fast-forwarded to `6b51647`). Next owning ticket: `T05.15` (or the remaining Spec 15 legal/storage content decisions and release gate before publishing the routes).

2026-12-17 (agent, T05.14 review-closure addendum): Addressed all Standards + Spec code-review findings in one follow-up commit on `t05.14-legal-information-templates` (not merged into the integration branch; coordinator owns merge). Fixes: (1) added fixed `--color-print-bg`/`--color-print-ink` print tokens to `packages/ui/tokens.css`, used them in `global.css` and updated `@saas/ui` docs/tests; (2) scoped print CSS to pages containing a `data-print-surface` article (`LegalDocumentView.astro`, `ContactPage.astro`) so unrelated marketing pages are unchanged; (3) bounded every caller-supplied legal/contact string via existing `@saas/config/limits` ceilings, replaced bare `Error`s with shared `BadRequestError` (including shared `assertNonEmpty` and new bounded-text helpers) and added over-length plus `AppError` tests; (4) hardened `isSafeHref` by stripping C0 controls, DEL and whitespace before scheme detection with unit cases for `\u0001javascript:`, NUL-prefixed and DEL-obfuscated schemes; (5) prefixed generated section/heading ids (`legal-section-*`, `legal-heading-*`) and fixed heading ids (`legal-related-heading`, `legal-support-heading`) with collision tests and updated E2E TOC expectations; (6) removed the caller-supplied `legalIdentity` override from production templates, split presentational `LegalDocumentView.astro` from the config-identity `LegalDocument.astro` wrapper, and kept the test-only verified fixture route on the view; (7) extracted shared `TextLink.astro` for TOC, section, related and support links and removed the unused translator in `SupportContact.astro`; (8) routed `seo.ts` organization schema through `resolveVerifiedLegalIdentity`; (9) expanded light/dark reflow+axe to all seven implemented fixture routes; (10) corrected the production publication acceptance item to unchecked with explicit blockers and updated report claims. Re-verification outcomes after fixes: Vitest legal 40/40, seo/features/pricing 41/41 (81/81 across 4 files), UI contrast 90/90; Playwright legal Chromium+Firefox 60/60 passed on first run; production build 3 pages; fixture build 7 pages; marketing typecheck, prettier check, oxlint (changed TS/test files), `lint:urls`, `lint:structural`, `lint:boundaries` (466 modules, 1368 dependencies, 0 violations) and `lint:duplication` (0 clones) all pass. No red assertions were retried. WebKit remains unavailable on this host (`libavif.so.16`) and `pnpm verify`/repo-wide baseline issues remain as recorded in item 6; publication blockers remain open.
