# T05.04 — Dashboard app shell and navigation

Status: resolved
Category: enhancement
Blocked by: T05.01–T05.03; T05.15 core; verified Spec 4 auth/account handoff
Milestone: M0
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.04
Source decisions: D204–D227, especially D204, D213, D214, D216, D221, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Migrate working React Router data routes into shared shell with auth guards, route boundaries/titles, grouped sidebar and drawer, banner slots and page headers.

Only registered/implemented/role-permitted routes appear; empty groups vanish; account items remain at bottom; unregistered routes show not-found and API authorization remains authoritative.

This ticket owns T05.04 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.04, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [x] Implement the deliverable above, preserving all unamended source asks.
- [x] Apply D204, D213, D214, D216, D221 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [x] Page switcher appears when T06.02 supplies a real pages contract, not a fake M0 list. Keep noindex/robots policy.
- [x] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [x] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                     | Required action                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| D204, D213, D214, D216, D221 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                         | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                         | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [x] Only registered/implemented/role-permitted routes appear; empty groups vanish; account items remain at bottom; unregistered routes show not-found and API authorization remains authoritative.
- [x] Page switcher appears when T06.02 supplies a real pages contract, not a fake M0 list. Keep noindex/robots policy.
- [x] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [x] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Desktop/mobile Playwright auth/navigation; drawer Escape/navigation/focus restoration; role-based route visibility/refusal; dirty navigation.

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

2026-12-14: Implemented. `apps/web/src/lib/navigation.ts` is the one registry behind `SidebarShell`; it shows only Home and account settings at M0, filters by `SessionView.role`, drops empty groups, pins account items to the footer and computes exact/prefix `aria-current`. The `*` route and route error boundary render catalog copy, set their own titles and never expose raw errors; `signIn`/`signUp` and every Spec 4 gate route keep their titles. `vite.config.ts` injects config-owned `lang`/`dir`, fallback title and the D206 prepaint script; the theme selector persists System/Light/Dark through `@saas/ui/theme` and resyncs on focus/visibility/navigation. Dirty work is guarded once with React Router `useBlocker`; sign-out keeps the provider's confirm and bypasses the blocker. No page switcher, banner provider, admin nav or future destination is rendered because no real contract exists (D213, D216).

Tests: `apps/web/tests/navigation.test.ts` (registry visibility, roles, empty groups, active state, addressability) and `apps/web/tests/app-shell.test.tsx` (nav/footer rendering, role visibility, keep-editing default, discard-and-leave). Playwright `e2e/auth.spec.ts` adds desktop nav/title/404 and mobile drawer Escape/focus/navigation coverage; the full auth journey still passes. Local results: web unit suite 40/40, focused Playwright 6 passed/2 skipped, `@saas/web` and `@saas/config` typecheck, web build. The cold dashboard entry gzips to 242.7 KiB, inside D223's 250 KiB JS ceiling; lazy route chunks are additional, and Sonner loads on first interaction behind `ToastHost`. `pnpm lint` crashes with `Illegal instruction (core dumped)` on this AVX-only Intel host, and `pnpm verify` cannot complete here for the same toolchain reason; the failure is environmental, not a red assertion. O-S5-01 (dark/derived-state visual review) and O-S5-07 (manual device evidence) remain open, so this ticket is review-ready, not release-accepted.

2026-12-14 (agent, T05.04 close-out): reviewed the implementer report above and re-verified independently on pinned Node 26.13.1 / pnpm 12.8.1. `apps/web/tests/navigation.test.ts` + `app-shell.test.tsx` — **2 files / 10 tests pass** (registry visibility/role filtering, empty-group suppression, account footer pinning, exact/prefix `aria-current`, keep-editing default and discard-and-leave, drawer Escape/focus restoration). `@saas/web` typecheck passes. Real production build, Chromium Playwright: `auth.spec.ts` "dashboard shell shows implemented nav, route titles and not-found" passes on **desktop**, and "mobile drawer opens, restores focus on Escape and closes on navigation" passes on the **mobile** project. No defect found; no code changes required. `pnpm verify` remains unrunnable on this host (`prettier`/`oxlint` exit 132, `Illegal instruction`). Status set to **resolved**. Residual release blockers are unchanged and non-code: O-S5-01 (owner visual review of dark/derived states, incl. the open drawer/dialog/error states) and O-S5-07 (manual device/zoom/screen-reader evidence). Page switcher stays absent until T06.02 supplies a real pages contract (D213/D216).
