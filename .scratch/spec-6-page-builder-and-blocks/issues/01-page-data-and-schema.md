# T06.01 — Page data and schema

Status: ready-for-agent
Category: enhancement
Blocked by: T03.01, T02.01 and the Spec 4 slug/ownership handoff
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.01](../../../docs/saas/phase-one-tickets%20%282%29.md#t0601-page-data-model-and-block-schema)
Source decisions: D191, D231, D233–D234, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Extend page management metadata and define strict version-one page documents and per-block contracts in `@saas/api-contract`.

## Why this ticket exists

The existing slug row establishes identity but has no versioned page content contract.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.01 before proceeding with the blocked work.

## What is already done

Spec 4 supplies a page identity row and transactional slug claims. The plan and text limits already live in config.

## What remains

- [ ] Keep stable page identity, owner and unique slug. Add management title and integrate lifecycle and published metadata through the owning migration and snapshot contract.
- [ ] Use one strict discriminated block catalog and shared field validators for draft and publish schemas. Keep schema version, draft revision and publish history distinct.
- [ ] Enforce D233 document bytes and field bounds in both contexts. Preserve unknown future schema versions and add migration fixtures with each actual change.
- [ ] Keep working-draft JSON out of Postgres. Use server queries scoped by authenticated owner and page.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D191, D231, D233–D234. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] An invalid document reports the relevant fields while a safe incomplete block persists as a draft.
- [ ] Page metadata and document contracts handle legacy slug-only rows. Owner isolation and size bounds are enforced at the API.

## Test requirements

Use table-driven and property tests of the public schema, real Postgres for ownership and metadata, and a future-version preservation test. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Public snapshot mechanics belong to Spec 7. T08.09 owns Publish and Spec 8 owns later history operations.

## Comments
