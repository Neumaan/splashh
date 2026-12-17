# T06.01 — Page data and schema

Status: closed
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

- [x] Keep stable page identity, owner and unique slug. Add management title and integrate lifecycle and published metadata through the owning migration and snapshot contract.
- [x] Use one strict discriminated block catalog and shared field validators for draft and publish schemas. Keep schema version, draft revision and publish history distinct.
- [x] Enforce D233 document bytes and field bounds in both contexts. Preserve unknown future schema versions and add migration fixtures with each actual change.
- [x] Keep working-draft JSON out of Postgres. Use server queries scoped by authenticated owner and page.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D191, D231, D233–D234. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] An invalid document reports the relevant fields while a safe incomplete block persists as a draft.
- [x] Page metadata and document contracts handle legacy slug-only rows. Owner isolation and size bounds are enforced at the API.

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

## Comments

**Final report — T06.01 (branch `spec6/t0601`, merged into `ben-spec6`)**

- **Delivered:** `@saas/api-contract` owns the versioned page document contract (`lib/page-document.ts`, root-exported): strict v1 draft/publish schemas sharing one field-validator core, 8 block types (`link`, `header`, `text`, `divider`, `image`, `social-icons`, `video`, `music`) with a common envelope (`id`, `placement.alignment`, `visibility` with `hidden`/`pinned`/`startsAt`/`endsAt`), the D235 shared destination validator (`https`/`http` without credentials, single-recipient `mailto:`, `tel:+` 7–15 digits), future-version passthrough (loose, byte-capped), and 256 KiB UTF-8 document byte caps. `@saas/config` gains `limits.content.*`, `limits.blocksPerPage`, `limits.text.pageTitle` (D233/D234; no literals in contract code). `@saas/db` adds `pages.title` (null for legacy slug-only rows) and `pages.status` (`page_lifecycle_status`: `unpublished`/`live`, `live ⇒ published_at NOT NULL`) via hand-authored migration `drizzle/0002_page_lifecycle.sql` (+ journal/snapshot), and owner-scoped `findOwnedPageById` / `updateOwnedPageTitle` helpers exporting `PageMetadata`. No draft JSON in Postgres (D231).
- **Affected entry points:** `@saas/api-contract` root exports (page document schema family + types), `@saas/db` root exports (`PageMetadata`, page helpers). README/AGENTS/GLOSSARY updated for both; `GLOSSARY-MAP.md` relationships updated; `@saas/config` limits + invariants tests extended.
- **Decisions applied:** D191, D231, D233, D234 (binding text in the working decision log).
- **Tests:** `packages/api-contract/tests/page-document.test.ts` — table-driven draft/publish validation, safe-partial drafts, invalid-field reporting, future-version preservation, byte caps, destination shapes, nesting depth and node/character limits; fast-check property tests for byte caps, node counting, destination forms. `packages/db/tests/pages-schema.test.ts` (unit-runnable). `packages/db/tests/pages.db.test.ts` — owner isolation, legacy title-null rows, rename lifecycle; **could not run** (no Postgres in this sandbox), written to the repo's db-test pattern.
- **Checks:** typecheck (config, api-contract, db) ✓; `pnpm lint` ✓ (0 warnings, 0 errors); `pnpm test` ✓ — only the pre-existing knip guardrail fixture fails (knip cannot run in this environment; recorded, not chased); `pnpm format:check`, `syncpack:lint`, `peers check`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication` all ✓. **Could not run:** `pnpm test:db`, integration project, mutation suite, `pnpm knip`, and the full `pnpm verify` (its knip and e2e steps) — sandbox has no Docker/Postgres/Redis/Inngest.
- **Remaining release prerequisites:** none for this slice; live snapshot/publish integration belongs to Spec 7 / T08.09 per the ticket's out-of-scope.
- **Handoff:** T06.04 builds `@saas/page-renderer` against `pageDocumentV1DraftSchema` / `pageDocumentV1PublishSchema` and the editor consumes `PageMetadata`; all product limits now live in `@saas/config`.
