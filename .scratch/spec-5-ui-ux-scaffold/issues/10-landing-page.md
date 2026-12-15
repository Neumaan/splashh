# T05.10 — Landing page

Status: needs-info
Category: enhancement
Blocked by: T05.09; T16.01; approved artwork/claims
Milestone: M8
Source spec: [Spec 5](../spec.md)
Source tickets: `docs/saas/phase-one-tickets (2).md` T05.10
Source decisions: D204–D227, especially D207, D219, D223, D225, D227, plus inherited pins in Spec 5 §6.1
Architecture: `docs/ARCHITECTURE.md` §§1, 8, 9

## Source of truth

Working `decisions_H.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → this spec/ticket. The D204–D227 additions are mirrored to decisions.md. Higher sources win; original asks stay in scope unless explicitly amended in Spec 5 §5. Readiness means specified, not that blocked-by dependencies have shipped.

## What to build

Render source-ticket landing sections from approved English catalogs/content and optimized sized imagery.

Claims match shipped Pages/Newsletter/Quizzes/Booking; CTAs work; no placeholder examples or deferred custom-domain promise; no layout shift from unsized imagery.

This ticket owns T05.10 presentation/infrastructure only; do not implement another spec's product behavior to manufacture a working screen.

## Why this ticket exists

The approved Spec 5 reconciles 18 historical tickets and incomplete canvas exports into independently verifiable releases. This ticket makes its own slice reviewable instead of treating a sample page as all M0–M8 completion.

## Before you write anything

Read root AGENTS, Spec 5 §§0–3/5–12, decisions D204–D227, architecture, the source T05.10, mapped canvas/design-system and every touched package's AGENTS/README/GLOSSARY. Verify blocked-by prerequisites against actual code and recorded handoff; base 00262e4 had uncommitted Spec 4 work. Inspect working-tree changes and preserve them. Use installed Node 26 and pnpm 12.8.1. Record any baseline failure; do not rerun red assertions to get green. Missing values go into decisions_H.md with this ticket before dependent work.

## What is already done

| Item                  | State to preserve                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Approved contract     | Spec 5 and D204–D227 are settled; this is not implementation evidence.                      |
| Existing auth/account | Spec 4 working tree exists; verify it rather than rebuild or overwrite it.                  |
| Source conventions    | Package-root exports/source-only modules and config/message/token ownership remain binding. |

Not yet accepted: this ticket's actual implementation, tests, manual proofs and relevant blocker resolutions.

## What remains

- [ ] Implement the deliverable above, preserving all unamended source asks.
- [ ] Apply D207, D219, D223, D225, D227 and cross-cutting config/message/token, ownership, security and accessibility rules.
- [ ] Example gallery/secondary destinations only when approved actual content exists; do not publish canvas demo identities/metrics.
- [ ] Record reviewed derived states and affected Canvas details; no fake production content/API.
- [ ] Update README/AGENTS/GLOSSARY for every touched app/package and any new package index/glossary mapping.
- [ ] Resolve applicable O-S5 release dependencies before marking the affected release accepted.

## Decisions that bind this ticket

| Decision                     | Required action                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| D207, D219, D223, D225, D227 | Implement the consequences in Spec 5 §5 and normative decision rows.                      |
| D226                         | Put policy/defaults/thresholds/assets in config, visuals in tokens and words in catalogs. |
| D225                         | Actual release evidence and pnpm verify are required; templates do not prove real wiring. |

Inherited pins: Node 26/pnpm 12.8.1, root imports, source-only packages, AppError, owner-scoped APIs, standard shared transports, no internal test doubles and server-side ID-only event catalog behavior. Follow D227's canvas rulings.

## Acceptance criteria

- [ ] Claims match shipped Pages/Newsletter/Quizzes/Booking; CTAs work; no placeholder examples or deferred custom-domain promise; no layout shift from unsized imagery.
- [ ] Example gallery/secondary destinations only when approved actual content exists; do not publish canvas demo identities/metrics.
- [ ] No unsupported language/feature appears; real data/actions or explicit template-only acceptance are distinguished.
- [ ] Relevant dark/light, keyboard/focus, messages, layout and performance evidence is recorded.
- [ ] No open value is guessed; affected release blockers have actual resolution evidence.

## Test requirements

Real links, metadata, responsive/axe and performance checks; T16 content approval.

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

2026-12-14 (agent, T05.10 attempt): **Halted as blocked; no implementation written.** Status set to `needs-info` (waiting on owner-supplied approved content/claims/assets, not on a code question).

Blocking evidence checked against the current tree:

- **O-S5-05** (decisions log) blocks `T05.10–T05.14` publication until **T16.01** supplies content/claims. There is no Spec 16 ticket set or approved copy in the repo, and the public root is still the deliberate `noindex` M0 placeholder.
- **O-S5-02** approved artwork/wordmark/og-image is unresolved; `site.assets` stay null, so no optimized/sized hero or gallery imagery can be rendered without a placeholder.
- The acceptance requires claims for **Pages / Newsletter / Quizzes / Booking** that match shipped behavior. Those capabilities are not shipped: `apps/web` has only auth/onboarding/settings/Home, and there are no newsletter/quiz/booking API contracts. Publishing the sections now would be false claims.
- **T05.09** (the shell this depends on) is itself still at `review`, not resolved.

What was deliberately _not_ done, per "no fake production content/API" and D225: no hero/claims/FAQ/pricing-teaser/gallery sections, no demo identities or metrics, no placeholder imagery, no invented `/pricing` or example links, and no change to `apps/marketing/src/pages/index.astro` (it remains the `noindex` shell).

To unblock: (1) T16.01 supplies the approved English landing copy, claims and FAQ, and the operator approves artwork (O-S5-02); (2) the referenced product areas are either shipped or the claim set is explicitly limited to what ships; then implement the sections on `BaseLayout`, all copy from `en.json`, sized/optimized imagery with explicit dimensions, working CTAs, FAQ JSON-LD only if the FAQ is approved, plus link/metadata/axe/responsive/performance tests. No decision is missing beyond those owner inputs.
