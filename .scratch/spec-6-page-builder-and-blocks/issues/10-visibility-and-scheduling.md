# T06.10 — Visibility and scheduling

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–04
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.10](../../../docs/saas/phase-one-tickets%20%282%29.md#t0610-block-visibility-and-scheduling)
Source decisions: D237, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Implement one-off block visibility and stable pin ordering in the shared contract and renderer.

## Why this ticket exists

The editor and cached public page need the same rule for visibility at a given instant.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.10 before proceeding with the blocked work.

## What is already done

The account has a named time zone and database instants use UTC. D237 defines the schedule rules and handoff.

## What remains

- [ ] Accept creator-zone dates and convert to absolute instants, preserve the original zone, reject nonexistent times and request explicit offsets in overlaps.
- [ ] Apply manual hide, start-inclusive/end-exclusive windows and stable pinned ordering. Retain expired items for editing. Keep up to three pinned blocks.
- [ ] Expose the next visibility transition to Spec 7 so published HTML expires by that boundary. Separate block schedules from Spec 8 page publication time.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D237. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Same instant and document give the same render order regardless of visitor zone. Account zone changes preserve scheduled instants.
- [ ] The live cache integration consumes the computed transition. Draft edits leave public visibility untouched.

## Test requirements

Use property tests for time zone conversion/order, boundary tests and an integration check for public expiry from Spec 7. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Recurring schedules, visitor-local visibility and page-level scheduled publishing are outside Spec 6.

## Comments
