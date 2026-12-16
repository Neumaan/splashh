# T06.12 — Validation and Publish handoff

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–07, T06.10–11 and T06.13. M1 live acceptance needs Spec 7, T08.09 and T13.01.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.12](../../../docs/saas/phase-one-tickets%20%282%29.md#t0612-block-validation-and-publish-checks)
Source decisions: D182, D231–D233, D237–D241, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Implement validate-and-review behavior for creators and supply the binding validation contract to the real publishing workflow.

## Why this ticket exists

Creators need early field-level feedback and a shared server readiness check before handing content to Publish.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.12 before proceeding with the blocked work.

## What is already done

The contract and shared error envelope are established patterns. T06.01 supplies the content schemas.

## What remains

- [ ] Collect field-level structural, incomplete-input, destination, asset readiness/ownership and scheduling issues. Keep invalid local buffer entries visible and link errors to their fields.
- [ ] Use strict publish validation on the server. Hand off public link-safety checks to Spec 7 and require valid referenced assets. A refused Publish preserves the draft.
- [ ] Ensure full-state publishing can use a valid last local edit before the next backup, while unresolved divergence or invalid local fields still block Publish.
- [ ] Run the D241 M1 acceptance on the real Publish endpoint with separate sessions and active-pro/unsubscribed creator records via T13.01.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D182, D231–D233, D237–D241. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Invalid and incomplete content cannot publish, and editor errors identify what needs attention.
- [ ] The subscribed creator publishes through the real path and a signed-out visitor can load the result. The unsubscribed creator can edit and preview, and denial leaves the page unpublished and draft intact.

## Test requirements

Use table-driven schema and readiness tests, role/ownership checks and real isolated Postgres on the M1 entitlement flow. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Spec 8 T08.09 owns the explicit Publish/Unpublish workflow. Spec 7 owns live snapshot, cache and rendering. Checkout and activation remain M7.

## Comments
