# T06.02 — Pages management

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T05.04, Spec 4 slug handling and T06.04 for working-copy duplication
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.02](../../../docs/saas/phase-one-tickets%20%282%29.md#t0602-pages-list-and-management)
Source decisions: D76, D191, D212, D234, D239–D241, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build Pages, the page switcher and page creation, renaming, duplication and permanent deletion. Update the onboarding entry point to collect title and slug.

## Why this ticket exists

Creators need a way to manage multiple owner-scoped pages and choose the one to edit.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.02 before proceeding with the blocked work.

## What is already done

The dashboard shell and onboarding slug claim exist. Preserve D191 namespace behavior and D212 destructive confirmation.

## What remains

- [ ] Search the full owned list by title or slug before each 20-row batch. Use deterministic sort/tie-breaker and reset on search or sort changes.
- [ ] Create and claim title and slug atomically. Create and Duplicate both start unpublished. Prompt legacy slug-only pages for the title before first Publish.
- [ ] Duplicate actual working content where available, otherwise published content. Use new page/block IDs and retain only owned immutable asset references.
- [ ] Confirm Delete with the current slug, then remove the page and its draft/history and apply cooldown, hold, public media and cache rules. Keep Unpublish as the separate reversible workflow.
- [ ] Keep unpublished and live status clear. Show future template, analytics and publishing actions only when their owner has delivered them.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D76, D191, D212, D234, D239–D241. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] The list and switcher show owner data, correct current addresses and status, with unlimited page creation and no plan-meter UI.
- [ ] Create, rename, duplicate and delete produce the agreed metadata, identity and lifecycle outcomes. Duplicates carry no analytics, history or short-link identities.

## Test requirements

Use API/Postgres ownership and atomicity tests, and Playwright for search, create, onboarding, duplication and typed deletion. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Unpublish/Republish workflow belongs to T08.09. Analytics data and starter templates have their own owners.

## Comments
