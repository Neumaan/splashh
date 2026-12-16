# T06.08 — Contact form

Status: needs-info
Category: enhancement
Blocked by: T06.03, T09.02–03 and approved M3 form/abuse decisions
Milestone: M3
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.08](../../../docs/saas/phase-one-tickets%20%282%29.md#t0608-contact-form-block)
Source decisions: D229 and the owning M3 contact decisions, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Deliver a real Contact form in M3 with its editor configuration, visitor renderer, validation and Messaging integration.

## Why this ticket exists

The form becomes useful when a visitor can submit and the message reaches the creator through Messaging.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.08 before proceeding with the blocked work.

## What is already done

The M3 dependency and verified-email/Messaging boundary are in the historical ticket. The form has no mapped export.

## What remains

- [ ] Resolve form field lengths and labels, spam/bot handling, recipient, storage policy and blocking behavior in the owning M3 decisions before building.
- [ ] Use a verified creator destination, server rate limits and Messaging delivery. Apply the approved submission feedback, reply-to and abuse reporting contracts.
- [ ] Register Contact only when editing, publish validation, public rendering and the submission path all operate.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229 and the owning M3 contact decisions. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] A valid visitor submission reaches the verified recipient through Messaging, and invalid, limited or spam submissions follow the approved outcomes.
- [ ] Contact is absent from the M1 picker and becomes available with complete M3 support.

## Test requirements

Exercise real API input and limiter seams, delivery via the sanctioned third-party test seam and end-to-end form behavior. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

The M1 editor ships without Contact. Additional form builder capabilities need their own approved feature.

## Comments
