# T05.07 — Dashboard home

Status: resolved
Category: enhancement
Blocked by: T05.04; T04.05 existing onboarding state; T06.02/T08.09 page capabilities; T14.06 analytics/feed follow-up
Milestone: M0 account/onboarding baseline; M1–M8 sections by capability
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.07
Source decisions: D204–D227, especially D204, D216, D217, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Build real onboarding/account Home first, progressively adding page status/actions, statistics and useful empty states.

Unavailable sections are absent; available empty features have actionable empty states; all links go to working routes; selected-page context applies to page-specific cards.

This ticket owns T05.07 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.07, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D204, D216, D217 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] T14.06 follow-up owns activity-feed contract, event set, ordering/timestamps/access and wiring. Subscriber/booking summaries wait for Specs 10/12 contracts; exact feature metrics stay with those owners.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision         | Required action                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------- |
| D204, D216, D217 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226             | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225             | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Unavailable sections are absent; available empty features have actionable empty states; all links go to working routes; selected-page context applies to page-specific cards.
- [ ] T14.06 follow-up owns activity-feed contract, event set, ordering/timestamps/access and wiring. Subscriber/booking summaries wait for Specs 10/12 contracts; exact feature metrics stay with those owners.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

New-user/account notices tests; later feature-provided nonempty/empty/error states; owner-scoped Home data and links.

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

2026-12-14 (agent, T05.07 close-out): Status `resolved` for the M0 dashboard Home baseline. Later capability-driven sections stay with their owners; release acceptance of the visual surface still depends on O-S5-01/O-S5-07.

1. **Delivered behavior and milestone.** M0 (account/onboarding baseline), with the XState onboarding UI refined alongside it. Home is built from real session/onboarding state: an incomplete creator sees a welcome header, an onboarding progress card whose checklist is derived from `session.onboardingStep`, and a working link to `/onboarding`; a completed creator sees the done status, an account summary (IANA timezone, 2FA `StatusChip` Active/Off, linked providers), a link to `/settings`, and an actionable `EmptyState` for page tools. Delivered at `f34d6ab` (merged at `a9c15c7`).
2. **Source requirements covered.** Source T05.07: real onboarding/account Home first, progressively adding page status/actions/statistics/empty states. Spec 5 §5 acceptance: unavailable sections are absent, available empty features have actionable empty states, all links go to working routes, and selected-page context applies only to page-specific cards (none are built yet).
3. **Files/packages changed.** `apps/web/src/pages/home.tsx`, `src/pages/onboarding.tsx`, `tests/home.test.tsx`, `tests/onboarding.test.tsx`; close-out doc refresh in `apps/web/README.md`, `apps/web/AGENTS.md` and a `Home baseline` term in `apps/web/GLOSSARY.md`.
4. **Binding decisions applied.** D204 (Home renders only registered/permitted destinations and never substitutes for server authorization), D216 (show only available actions; no fabricated subscribers, page views, click rates, page status or activity items), D217 (public-page identity stays separate — no public fields invented here), D226 (copy from the catalog, routes from `@saas/config/routes`). No unscoped database read or internal telemetry mining was added.
5. **Tests added/changed and outcomes (this session, pinned Node 26.13.1 / pnpm 12.8.1).** `apps/web/tests/home.test.tsx` + `onboarding.test.tsx` — **2 files / 9 tests pass**: incomplete-onboarding progress card derived from `onboardingStep` + working onboarding link; completed-onboarding status, timezone/2FA/linked-provider summary, settings link, and actionable `EmptyState`; assertion that **no** fabricated subscriber counts, page views, click rates, page-status cards, activity items or broken feature links render. `@saas/web` typecheck passes. Real production build, Chromium: the earlier light+dark `e2e/a11y.spec.ts` run renders and axe-checks the `home` and `onboarding` M0 scenarios.
6. **`pnpm verify` result.** Not runnable on this host (environmental, not a red assertion): `prettier --check` and `oxlint` both exit **132 (`Illegal instruction`)** on this AVX-only Intel CPU. The steps above were run individually; no red assertion was retried.
7. **Accessibility/browser/device/zoom evidence.** Automated: semantic headings/regions, `StatusChip` labels, keyboard-operable links, and the axe 2.2 AA M0 matrix covering Home and onboarding in light+dark. **Not claimed:** manual NVDA/VoiceOver and device sessions (O-S5-07); 400%/200% zoom reflow is T05.18.
8. **Performance/storage/security evidence.** Home reads only the existing session view + onboarding state through `@saas/api-contract`; it adds no new query, no unscoped read and no secret. Links resolve from `@saas/config/routes`, so no destination is hardcoded. The onboarding state split (`ONBOARDING_STEPS` in `onboarding-steps.ts`, landed in `c51a9df`) keeps `xstate` out of the cold entry chunk.
9. **Approved content/assets/operator actions.** None required; all copy is catalog-owned and no example users, metrics or imagery were published.
10. **Deferred work, release blockers and deviations.** Later sections remain with owners: page status/actions and publishing (T06.02/T08.09), subscriber/booking summaries (Specs 10/12), and the activity feed plus its event set/ordering/access contract (T14.06 follow-up, recorded as O-S5-06). Residual release blockers are non-code: O-S5-01 (owner visual review of dark/derived states) and O-S5-07 (manual device/zoom/screen-reader evidence). The implementation commit's docs gap was corrected during close-out.
11. **Review result and next owning ticket.** Verified green where this host allows plus a docs refresh; no behavior changed. Next owning tickets on the frontier: T05.08 (utility template, M3) and T05.17 (PWA, M3); Home's live data joins its feature owners as those contracts land.
