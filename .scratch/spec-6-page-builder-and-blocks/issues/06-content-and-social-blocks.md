# T06.06 — Header, Text, Divider, Image and Social icons

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–04 and T06.11 for Image
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.06](../../../docs/saas/phase-one-tickets%20%282%29.md#t0606-text-divider-image-and-social-icons-blocks)
Source decisions: D229, D233–D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build five content block types with typed inspector forms and public-compatible rendering.

## Why this ticket exists

The editor requires accessible content blocks and predictable validation across surfaces.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.06 before proceeding with the blocked work.

## What is already done

Shared UI tokens and icons exist. D233 and D235 define content bounds and destinations.

## What remains

- [ ] Make Header a repeatable `h2` section label with text and alignment. Render Divider with the base appearance.
- [ ] Render Text from the approved structured paragraphs, bold, italic, lists and links. Enforce node/depth/text limits and shared URL validation.
- [ ] Image uses ready owned assets, per-placement crop, optional caption and link, meaningful alt or explicit decorative choice.
- [ ] Social icons uses the configured networks, Website, Email and Phone choices with independent ordered lists, accessible names, and explicit public contact disclosure.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229, D233–D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Each block adds, edits, recovers and renders in both frame widths. An invalid field stays identifiable after reload.
- [ ] An Image with missing meaningful alt can autosave and fails publish readiness. Decorative rendering uses empty alt.

## Test requirements

Cover the real block schemas, renderer output, inline links, nested lists, image alt policy and independent social placements. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Theme customization, arbitrary rich content and extra block types remain outside this ticket.

## Comments
