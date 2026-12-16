# T06.05 — Link block

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–04. Thumbnail integration requires T06.11.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.05](../../../docs/saas/phase-one-tickets%20%282%29.md#t0605-link-block)
Source decisions: D160, D233, D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Allow creators to author and preview a Link using the shared destination and asset contracts.

## Why this ticket exists

Link authoring needs a stable destination contract before the public tracking integration.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.05 before proceeding with the blocked work.

## What is already done

Config supplies the 80-character Link title ceiling and `@saas/ui/icons` is the shared Phosphor entry.

## What remains

- [ ] Require title and destination at Publish. Allow one curated Phosphor icon or ready thumbnail, and decorative visuals with visible link text.
- [ ] Default Highlight and Open in new tab off. Offer the latter for web destinations and indicate it accessibly.
- [ ] Apply the four-scheme validator to Link, linked images and inline links, with the restricted email and phone shapes. Preserve invalid partial input through the local buffer.
- [ ] Expose the typed handoff for Spec 7 public tracking, redirect identities, link checks, optional unfurls and QR. Keep direct contact links separate from redirect handling.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D160, D233, D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] The editor validates accepted schemes, reports malformed destinations and shows the selected visual correctly.
- [ ] Preview retains visual fidelity while disabling navigation. The Spec 7 handoff distinguishes tracked web destinations from direct contact targets.

## Test requirements

Exercise schema boundaries, labels, accessible new-tab behavior, icon/thumbnail exclusivity and preview. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Live redirects, unfurls and QR are Spec 7 work. Theme options belong to Spec 8.

## Comments
