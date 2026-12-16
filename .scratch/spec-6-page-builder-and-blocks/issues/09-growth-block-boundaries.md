# T06.09 — Growth block boundaries

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03 and T06.12
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.09](../../../docs/saas/phase-one-tickets%20%282%29.md#t0609-slots-for-newsletter-quiz-and-booking-blocks)
Source decisions: D229, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Provide the registry and validation boundary so later growth blocks enter the product with working features.

## Why this ticket exists

The historical canvas shows future growth blocks before their owning services exist.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.09 before proceeding with the blocked work.

## What is already done

D229 settles registry visibility and the owning Specs 10–12. The corresponding features have their own milestones.

## What remains

- [ ] Define registration requirements for schema, inspector, validation and renderer. Only active implemented types appear in the picker.
- [ ] Document the Newsletter, Quiz and Booking handoffs to Specs 10, 11 and 12. Their owners add actual reference schemas, pickers and runtime behavior.
- [ ] Prevent unsupported or unconfigured types from entering a publishable document. Preserve unknown future versions under D233.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] The M1 builder advertises only the eight supported types. There are no unusable growth slots or public actions.
- [ ] The typed registration handoff lets the owning specs add complete functionality.

## Test requirements

Check real registry-driven picker output and validation at the contract seam. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Growth services, forms/quiz/event pickers and actual block schemas belong to Specs 10–12.

## Comments
