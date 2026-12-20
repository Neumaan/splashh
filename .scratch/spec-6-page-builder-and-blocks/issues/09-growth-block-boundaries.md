# T06.09 — Growth block boundaries

Status: done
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

- [x] Define registration requirements for schema, inspector, validation and renderer. Only active implemented types appear in the picker.
- [x] Document the Newsletter, Quiz and Booking handoffs to Specs 10, 11 and 12. Their owners add actual reference schemas, pickers and runtime behavior.
- [x] Prevent unsupported or unconfigured types from entering a publishable document. Preserve unknown future versions under D233.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] The M1 builder advertises only the eight supported types. There are no unusable growth slots or public actions.
- [x] The typed registration handoff lets the owning specs add complete functionality.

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

### Final report (T06.09)

**Delivered outcome.** Added the typed block-registration boundary and strict contract seam for growth blocks under D229 and D233:

- `apps/web/src/editor/block-registration.ts` defines `BlockRegistryEntry<T>` with four required capabilities: `schema` (draft validation from `blockDraftSchemas`), `validation` (publish validation from `blockPublishSchemas`), `inspector` (`fields`, `note`, or `custom` component registration), and `render` (shared `BlockContent` renderer entry). `BlockRegistryEntry<T>` is indexed by `BlockType`, so adding a contract type without a complete registration is a type error.
- `apps/web/src/editor/block-registry.ts` registers only the eight M1 core types with all four capabilities. `BlockPicker` maps `listRegisteredBlockTypes()` from the registry, so only active complete registrations are advertised; growth types never appear. `isBlockPublishComplete` validates through the per-type publish schema, and `validateBlockDraft`/`createBlockDraft` reject unsupported types. The Social icons custom inspector moved to `src/editor/social-icons-inspector.tsx` and is wired through the registry's `inspector.kind: "custom"` capability; `BlockInspector` dispatches inspector capability rather than type-specific branches.
- `packages/api-contract/lib/page-document.ts` adds and exports `blockPublishSchemas` (per-type strict publish validators for the eight core types). `blockPublishSchema` is built from that exact map, so an unconfigured or unsupported type cannot parse in v1 drafts or `pageDocumentV1PublishSchema`. `futurePageDocumentSchema` / `pageDocumentSchema` still preserve unknown future-version documents with growth blocks verbatim (D233).
- Handoffs for T06.08 Contact, Spec 10 Newsletter, Spec 11 Quizzes and Spec 12 Booking are documented in `apps/web/README.md` with the complete-slice registration path each owner must follow. Contract and registry rules are documented in `apps/web/AGENTS.md`, `apps/web/GLOSSARY.md`, `packages/api-contract/README.md`, `packages/api-contract/AGENTS.md` and `packages/api-contract/GLOSSARY.md`.

**Affected entry points.** `@saas/api-contract` root (`blockPublishSchemas`, plus existing `blockDraftSchemas`/`blockPublishSchema`); `apps/web` `src/editor/block-registration.ts`, `src/editor/block-registry.ts`, `src/editor/block-inspector.tsx`, `src/editor/social-icons-inspector.tsx`, `src/editor/block-picker.tsx` (consumed registry output; no behavior change needed).

**Decisions.** D229, D233 (and inherited pins from Spec 6 §6). No new open decisions were required.

**Tests.** Added/updated Vitest coverage:

- `apps/web/tests/block-registry.test.ts`: exact eight core types, four required capabilities per registration, schema/validation parity with contract maps, unsupported/growth draft rejection.
- `apps/web/tests/block-picker.test.tsx`: real `BlockPicker` renders exactly the registry-driven eight core buttons with their labels, no Contact/Newsletter/Quiz/Booking controls, and dispatches each registered type to `onAdd`.
- `apps/web/tests/editor-workspace.test.tsx`: real workspace picker test now also asserts no Quiz control.
- `packages/api-contract/tests/page-document.test.ts`: per-type draft/publish map key parity with the exact eight core types, strict per-type publish rejection of unconfigured data, rejection of Contact/Newsletter/Quiz/Booking and other unsupported types from v1 draft and publish documents, and verbatim preservation of unknown future-version documents carrying Newsletter/Quiz/Booking blocks.

Targeted run: 8 files / 202 tests passed (page-document, strict-objects, block-registry, block-picker, editor-workspace, editor-workspace-editing, link-fields, content-fields); `i18n.test.ts` passed in the full unit suite below.

**`pnpm verify` result.** Passed all 13 steps: format:check, syncpack:lint, peers check, typecheck, lint, lint:urls, lint:structural, lint:boundaries, lint:duplication, knip, unit tests (140 files / 1646 tests passed), build, and Playwright e2e (343 passed, 10 skipped).

**Visual/device evidence.** No visual/rendered-device review applies to this boundary-only ticket; the real jsdom picker render test covers the absence of growth slots. Existing e2e suite passed.

**Remaining release prerequisites and handoff.** T06.12 validation/publish handoff is not implemented in this branch; when it lands it must consume `blockPublishSchemas` / `pageDocumentV1PublishSchema` (and the web `isBlockPublishComplete`) so field errors and publish readiness reject incomplete or unconfigured blocks. Specs 10–12 and T06.08 must add their contract schema pair, web registration/inspector, `@saas/page-renderer` `BlockContent` case, and owning service/runtime together — never a production placeholder. Unknown future-version documents continue to round-trip unchanged until a future schema version owns them (D233).
