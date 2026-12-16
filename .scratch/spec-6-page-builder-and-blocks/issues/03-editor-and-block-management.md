# T06.03 — Editor and block management

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T05.03–04 and T06.04 for draft/preview wiring
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.03](../../../docs/saas/phase-one-tickets%20%282%29.md#t0603-editor-shell-and-block-management)
Source decisions: D229–D232, D237, D240, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build the editor top bar, block catalog, inspector and command flow. Expose supported editing actions with a keyboard path.

## Why this ticket exists

The dashboard shell exists. Creators need real editing controls and recovery feedback.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.03 before proceeding with the blocked work.

## What is already done

Spec 5 holds the shell, focus, component and feedback patterns. Use its catalog and dirty-work coordination.

## What remains

- [ ] Register each complete block with its schema, defaults, inspector and shared rendering entry. Hide unimplemented options and styling controls.
- [ ] Implement add, configure, reorder, hide/show, pin, schedule, duplicate, remove and undo. Support pointer drag and labeled up/down actions with announcements.
- [ ] Integrate selected-page context, per-field validation, draft and backup status, media picker, read-only lock state and dirty-work protections.
- [ ] Derive empty, failure, conflict and narrow-screen states using the approved design system. Attach rendered examples with focus/recovery review.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229–D232, D237, D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] A creator can edit all supported blocks at desktop and narrow widths, including the full editing path by keyboard.
- [ ] An unavailable writer lock or store leaves a readable draft in read-only mode, with the right retry or handoff action.

## Test requirements

Use real browser editor flows, pointer and keyboard reorder, focus recovery, announcements and registry availability checks. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

The editor consumes Publish, styling and growth features when their owners deliver them.

## Comments
