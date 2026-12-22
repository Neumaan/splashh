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

### Final report (T06.12)

**Delivered outcome.** Implemented the validate-and-review behavior for creators and supplied the binding validation contract to the real publishing workflow:

- `@saas/api-contract` owns the shared publish-review contract in `lib/publish-review.ts`: the field-linked issue vocabulary (`publishReviewIssueSchema` with `structural`, `incomplete-input`, `destination`, `asset`, `schedule`, `pending-input`), the document collector `collectPublishReviewIssues`, the per-block collector `collectBlockPublishReadinessIssues`, and `collectAssetReferences` for the Image `data.assetId` / Link `data.thumbnailAssetId` references the server must revalidate. Because draft and publish share their field validators (D233), a present value that violates one fails the draft schema first and is classified through the same vocabulary, while only absent creator-facing fields are publish-completeness issues; future-version documents are preserved and reported, never edited (D233). The editor's early feedback and the server's binding validation now consume one collector, so they cannot drift.
- `pages.reviewPublish` (POST `/pages/review-publish`) carries the submitted current working state — the valid last local edit before its next backup, so full-state publishing needs no prior sync (D231) — and returns `{ status: "ready" | "blocked", issues }`. The handler (`apps/api/src/rpc/publish-review-handlers.ts`) is read-only: a refused review performs no writes, preserves the draft backup and working copy intact, and emits no events (D240). Refuse conditions collect every ticket-listed kind: incomplete/invalid content, invalid destinations and schedule windows, and unready/unowned referenced assets.
- The asset readiness seam: `AssetReadinessResolver` (`apps/api/src/pages/asset-readiness.ts`) is the owner-scoped port T06.11 will wire into `RpcDeps.assetReadiness`. With no resolver configured, every referenced asset fails closed with an `asset` issue — D238's rule that entitlement to the bytes cannot be established blocks Publish — so today a document referencing any asset is honestly reported unready until T06.11 ships the media pipeline.
- The editor surface (`apps/web/src/editor/publish-review-panel.tsx`, `publish-review.ts`): a Publish readiness panel under the workspace header listing every issue linked to its field (where label, field label, kind message from the `editor.review` catalog namespace) with a Go-to-field path that selects and focuses the owning block; saved invalid pending input stays visible and blocks (D232); Check with the server runs `pages.reviewPublish` with the current state and merges the server verdict (including asset issues) over the local list; connectivity is required and an unresolved revision conflict pauses the review and the check exactly as it pauses remote writes and Publish (D231). `evaluateDocumentPublishReadiness` and friends in `content-blocks.ts` now delegate to the shared collectors instead of a local re-implementation.
- Docs updated for every touched app/package: `packages/api-contract` (`README.md`, `AGENTS.md`, `GLOSSARY.md`), `apps/api` (`README.md`, `AGENTS.md`), `apps/web` (`README.md`, `AGENTS.md`), and `packages/config` (`GLOSSARY.md`).

**Affected entry points.**

- `@saas/api-contract` root exports: `publishReviewIssueKindSchema`, `publishReviewIssueSchema`, `collectPublishReviewIssues`, `collectBlockPublishReadinessIssues`, `collectAssetReferences`, `pagesReviewPublishInputSchema`, `pagesReviewPublishOutputSchema`, plus the new types (`packages/api-contract/lib/publish-review.ts`, `lib/pages-management.ts`, `index.ts`).
- `@saas/api`: `pages.reviewPublish` RPC (`src/rpc/publish-review-handlers.ts`), the shared owner-scoped page lookup (`src/rpc/owned-page.ts`, also used by the draft procedures), the `AssetReadinessResolver` port and the `assetReadiness` dependency wired through `AppDeps`/`RpcDeps` (`src/pages/asset-readiness.ts`, `src/rpc/context.ts`, `src/server.ts`).
- `@saas/web`: the editor route wires the review port (`src/pages/editor.tsx`), the workspace renders the panel (`src/editor/editor-workspace.tsx`), and the readiness helpers delegate to the contract (`src/editor/content-blocks.ts`); `editor.review` catalog namespace added (`src/messages/en.json`).

**Dependency and decision references.** D233 (shared draft/publish validators and the completeness classification), D231 (current-state validation before the next backup; conflict pauses review), D232 (pending invalid input never travels and always blocks), D182 (pro gates Publish — enforced by T08.09/T13.01, not by review), D237 (schedule issues classified through the visibility rules), D238/D228 (fail-closed asset readiness; a referenced unready asset blocks), D240 (review emits no events), D241 (the M1 two-account acceptance remains with the real Publish flow). Verified dependencies in the checkout: T06.01–T06.07, T06.09 and T06.10 are merged on `ben`; T06.11 (image media) and T06.13 (public page profile) are not in the checkout, so their seams are delivered as ports — asset readiness above, and the profile completeness rules already present in the v1 document contract (profile issues report as `incomplete-input` at `profile.displayName`).

**Tests.**

- `packages/api-contract/tests/publish-review.test.ts` (35 tests): table-driven coverage for every issue kind, field linkage and blockId resolution; destination, schedule, structural and future-version classification; the draft-vs-publish completeness split; `collectAssetReferences` behavior; the review procedure input/output schemas.
- `apps/web/tests/publish-review.test.tsx` (18 tests): panel summary and field-linked rows, pending-input visibility, the conflict pause, offline gating, the server check (merge of asset issues, announcements, current-state submission, stale-response invalidation, rejection handling, pending-input honesty, unavailable badge), `aria-controls` lifecycle, and the `mergeReviewIssues` dedupe.
- `apps/api/tests/publish-review.db.test.ts` (10 tests, real isolated Postgres + Fastify + Better Auth): owner scoping (404 for another owner's page, 401 unauthenticated), ready/blocked outcomes, draft preservation on refusal (no writes, no events), current-state-not-backup validation, fail-closed assets without a resolver, resolver verdicts (`ready`/`unready`/`unowned`/absent) owner-scoped through the port double, destination/schedule kinds and future-version input.
- `apps/api/tests/contract.test.ts` now lists `/pages/review-publish` in the OpenAPI path inventory.

**Checks and `pnpm verify`.** Ran against the implementer environment (Node 24.23.0, pnpm 12.8.1): `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14 projects), `lint` (0 warnings 0 errors), `lint:urls`, `lint:structural`, `lint:boundaries` (615 modules, no violations), `lint:duplication` (0 clones), `build` (3/3 apps) all pass. `pnpm test` (unit project): 1931 passed, 2 failed — `guardrails.test.ts > fails knip` and `marketing sentry-browser` — both fail identically on the clean `ben` checkout in this environment (tool memory limits / `ErrorEvent` not defined outside the pinned Node 26 toolchain). `knip` itself aborts with an `ArrayBuffer` allocation failure, also identically on the clean tree. The database project (`publish-review.db.test.ts`) could not run here (no Docker/Postgres available); it follows the established real-Postgres pattern and runs in the repository environment. `test:e2e`: the editor spec passes fully on this branch (14/14 `e2e/editor.spec.ts`); the wider suite reports the same 196-failure environmental set on the clean `ben` checkout (marketing speed-budget and axe specs under sandbox timing), i.e. no regressions introduced. A full `pnpm verify` on the pinned Node 26 toolchain with Docker remains the handoff gate for the repo owner.

**Visual/device evidence.** The new panel renders inside the existing responsive editor DOM (one `Card` region, no duplicated narrow/desktop controls) with catalog copy, an `aria-expanded` details toggle, and screen-reader announcements through the workspace's live region; jsdom tests assert the rendered states. No dedicated visual capture device was available in this environment; the D240 visual pass belongs to the M1 rendered-state review once a browser environment with the pinned toolchain is available.

**Remaining release prerequisites and handoff.**

- T08.09 (Spec 8) must call `pages.reviewPublish` (or the collectors directly) before committing a publication: a refused validation preserves the draft exactly as the review does today, and its refusal envelope can carry `ValidationDetails.fields` from the same `kind/blockId/field` triples.
- T13.01 must supply the billing schema and the entitlement evaluator that gates Publish (D182); the review deliberately performs no entitlement check.
- T06.11 must wire a real `AssetReadinessResolver` into `RpcDeps.assetReadiness`; until then every referenced asset is reported as an `asset` issue (fail closed).
- Spec 7 owns the published snapshot, public route and link-safety checks (handed off, not duplicated here).
- The D241 M1 two-account acceptance (active-pro publish + signed-out visitor load; unsubscribed denial with draft intact) requires Spec 7, T08.09 and T13.01 and remains the M1 exit gate.
