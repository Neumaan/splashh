# T05.08 — Public utility page template

Status: review
Category: enhancement
Blocked by: T05.01; T05.02; T05.15; feature-owned API contracts
Milestone: M3 template; consuming flows at their feature milestones
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.08
Source decisions: D204–D227, especially D207–D210, D218, D221–D225, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Shared lightweight Astro utility layout and success/expired/used/error/rate-limit states with legal/report integration slots.

No theme or branding-preference inheritance in phase one; validated page association still routes submissions/bookings. Zero client JS by default, enhanced only for a working flow.

This ticket owns T05.08 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.08, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D207–D210, D218, D221–D225 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] No T08.01 theme dependency. Specs 9/10 own subscription confirmation, Spec 11 quiz, Spec 12 booking, Spec 7 report routing. A template does not close those flows.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                   | Required action                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| D207–D210, D218, D221–D225 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                       | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                       | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] No theme or branding-preference inheritance in phase one; validated page association still routes submissions/bookings. Zero client JS by default, enhanced only for a working flow.
- [ ] No T08.01 theme dependency. Specs 9/10 own subscription confirmation, Spec 11 quiz, Spec 12 booking, Spec 7 report routing. A template does not close those flows.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Template/state rendering, messages, axe/responsive/performance; consuming feature adds real flow tests.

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

2026-12-14 (agent, T05.08 implementation): Status `review`. The template is implemented and its logic/messages are unit-verified, but the Astro component/render layer could **not** be compiled or built on this host, so rendered/axe/responsive/performance evidence is still outstanding (see 6, 10).

1. **Delivered behavior and milestone.** M3 template (standalone). Added a lightweight neutral utility shell and a result-state panel for transactional public pages: `UtilityLayout.astro` (config `lang`/`dir`, one `<main>` landmark, skip link, config-owned product name, optional legal/report footer slots, `noindex` by default, **zero client JavaScript**) and `UtilityState.astro` (catalog label/title/description + a token-backed tone + optional caller-supplied primary action). Five states cover the source ask: `success`, `expired`, `used`, `error`, `rateLimited`. D218 overrides the source's two-mode design, so phase one is neutral-only: no creator theme, no branding preference, no marketing header/nav, and no theme prepaint/sync script — light/dark follows the platform tokens' `prefers-color-scheme` rules with no JS.
2. **Source requirements covered.** Source T05.08: one standalone Astro layout, result states (success/expired/used/error/rate-limited), a footer with legal + report slots, zero JS by default. Binding amendments: D218 (neutral only; creator theme/branding inheritance deferred), D219/D220 (SEO/assets/identity not faked — the layout is `noindex` and emits no asset/canonical/JSON-LD), D221 (skip link, single main, focus-visible/44px targets from tokens), D226 (copy in the catalog, tones from `@theme` tokens, no literals), D207 (English-only, no switcher).
3. **Files/packages changed.** `apps/marketing/src/layouts/UtilityLayout.astro` (new), `apps/marketing/src/components/UtilityState.astro` (new), `apps/marketing/src/lib/utility.ts` (new: state vocabulary, catalog pointers, tone→token-class map, guard), `apps/marketing/src/messages/en.json` (`utility` namespace), `apps/marketing/tests/utility.test.ts` (new), and docs in `apps/marketing/README.md`, `apps/marketing/AGENTS.md`, `apps/marketing/GLOSSARY.md`. No config value, route, legal URL or report route was invented; those remain slots.
4. **Binding decisions applied.** D218 (neutral utility design; no creator theme/branding), D207 (English-only catalog, no switcher), D219/D220 (no unapproved asset/legal metadata; `noindex`), D221 (skip link, one `<main>`, token focus ring/44px targets, zero-JS), D224 (no storage/consent behavior), D226 (policy in config, visuals in tokens, words in `en.json`). No API, page-ID routing or product flow is implemented here.
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `apps/marketing/tests/utility.test.ts` — **12 tests pass**: state guard; every state points at its own `utility.states.<state>.*` keys; distinct non-empty label/title/description copy; concrete translator resolution; explicit tone mapping; tone classes are `text-*` token classes with no hex; and source-contract checks that `UtilityLayout.astro` binds config lang/dir, owns `#main-content` + skip link + shared styles, contains **no `<script`** and no `@saas/ui/theme`/`data-theme`/`BaseLayout`/`site.assets`/`site.theme`, and only renders legal/report links from supplied slots (no literal `http(s)` href); `UtilityState.astro` uses `UTILITY_STATE_COPY`/`utilityToneTextClass`, no hex, no `<script`. Full marketing unit suite: **6 files / 37 tests pass**. `@saas/marketing` typecheck passes.
6. **`pnpm verify` result.** Not runnable on this host. `prettier --check` and `oxlint` exit **132 (`Illegal instruction`)**, and `pnpm --filter @saas/marketing build` also exits **132** — Astro 7 uses the native `@astrojs/compiler-rs` binary (`@astrojs/compiler-binding-linux-x64-gnu`), which crashes on this AVX-only Intel CPU. That means the `.astro` components could not be compiled, the site could not be built, and rendered Playwright/axe could not run. This is environmental, not a red assertion; no red assertion was retried.
7. **Accessibility/browser/device/zoom evidence.** Source-level only: one `<main id="main-content">` with `tabindex="-1"`, a skip link, token `:focus-visible` outline and `min-h-target` 44px links from `tokens.css`, semantic `<h1>` from the state panel, `role`-free static markup, and no client JS. **Not produced:** rendered axe, real 320/360/768/1280 reflow, 400% zoom/200% text, and manual screen-reader results — these need a working Astro build (O-S5-07) and a consuming flow.
8. **Performance/security evidence.** It ships **zero client JavaScript** by design (no islands, no theme script), no images, and only token-based CSS, which trivially stays under D223's ordinary-marketing JS ceiling; an actual cold-route measurement is still required once a page exists. No API calls, storage, cookies or third parties are added; transactional pages are `noindex`.
9. **Approved content/assets/operator actions.** None required and none invented. Legal links and the report link are typed optional props; they render nothing until T05.14/T07.06 supply approved routes, rather than pointing at guessed URLs.
10. **Deferred work, release blockers and deviations.** Deferred by design: the consuming flows own their page, action copy and real flow tests — subscription confirmation (Specs 9/10), quiz (Spec 11), booking (Spec 12) and report routing (Spec 7/T07.06). `validated page association` remains a consuming-flow concern; the template is presentation only. Residual blockers: **the Astro native-binary crash on this host** (blocking compiled/rendered verification), and the non-code O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence). Because the acceptance asks for rendered dark/light + axe + performance evidence and the component layer is uncompiled here, the ticket is left at **review**, not resolved.
11. **Review result and next owning ticket.** Implementation is complete and the logic/messages are green; the remaining gate is a functioning Astro build to compile the components and record rendered evidence. Recommend running `pnpm --filter @saas/marketing build` plus the utility flow on a host with AVX2 (or in CI), then flip to resolved if it renders and axes clean. Next owning tickets: T05.10–T05.14 (marketing content, blocked on approved content/assets) and T05.17 (PWA, M3).
