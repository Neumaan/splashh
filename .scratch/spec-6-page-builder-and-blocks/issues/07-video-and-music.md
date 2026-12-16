# T06.07 — Video and Music

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–04. Public activation requires Spec 7 and applicable Spec 15 decisions.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.07](../../../docs/saas/phase-one-tickets%20%282%29.md#t0607-video-and-music-embed-blocks)
Source decisions: D20, D224, D236, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build Video and Music block authoring, parser, preview and public player presentation.

## Why this ticket exists

Creators need supported media players without embedding arbitrary markup or contacting providers during editing.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.07 before proceeding with the blocked work.

## What is already done

The shared renderer contract comes from T06.04. The provider allowlist is settled in D236.

## What remains

- [ ] Accept the exact HTTPS hosts and paths in D236. Parse locally or at the API boundary with no provider request on save. Preserve only required content identifiers, including Vimeo hash and Apple track selector.
- [ ] Use accessible titles, local posters or placeholders and persistent provider links. Keep preview free of third-party activation.
- [ ] Give the public host enough data to activate the official iframe after visitor action and applicable consent, using a scoped CSP and a feature-local interaction.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D20, D224, D236. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Only the approved URL forms resolve to an embed. Unsupported paths receive field errors.
- [ ] The public representation has zero provider network activity before activation and consent. The provider link remains visible.

## Test requirements

Use table-driven provider URL fixtures and real-browser network observation for activation and preview. Keep provider-restricted playback separate from parser acceptance. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Arbitrary embeds, provider SDKs, background metadata calls and wider provider catalogs are excluded.

## Comments
