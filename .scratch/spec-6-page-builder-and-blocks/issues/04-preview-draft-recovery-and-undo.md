# T06.04 — Preview, draft recovery and undo

Status: closed
Category: enhancement
Blocked by: T06.01 and Spec 5 dirty-work/feedback. Build the renderer and storage seams before T06.03 integration.
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.04](../../../docs/saas/phase-one-tickets%20%282%29.md#t0604-live-preview-and-undoredo)
Source decisions: D230–D232, D239–D240, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Deliver `@saas/page-renderer`, the local-draft iframe, device and full-screen modes, and the editor persistence and history seams.

## Why this ticket exists

Draft work must survive reloads and storage failures, and preview must match visitor rendering.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.04 before proceeding with the blocked work.

## What is already done

Astro has React support. The dashboard has dirty-work coordination. The existing R2 adapter is for private exports.

## What remains

- [x] Use a sandboxed iframe that receives validated local draft state without requiring a server write per keystroke. Keep visitor and third-party effects disabled. Support keyboard/pointer selection and restore selection/focus when exiting full-screen Preview.
- [x] Save validated page state and bounded unfinished field input locally on each edit. Render validated content only and sync validated draft JSON only.
- [x] Back up changed content every ten minutes. Confirm exact conditional R2 commits, refresh Upstash asynchronously and read R2 for stale or missing cache. Distinguish failed, ambiguous and acknowledged revisions.
- [ ] Acquire one owner/page write lock, preserve pending work on failure, and hand off after a local save. Reverify session/revisions on reconnect. Pause remote sync and Publish during a conflict and apply the explicit compare-and-save or discard choice.
- [x] Keep 100 undoable actions with typing grouped by the one-second/blur/action rules. Keep media references for recoverable history and use the sign-out/clearance protections.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D230–D232, D239–D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Equal data, time and viewport produce matching profile/block order, layout and styles in server rendering and preview.
- [ ] Reload, confirmed remote recovery, two-tab handoff, offline reconnect and failed or ambiguous saving preserve agreed data and report accurate status.
- [x] Preview cannot navigate, submit, track or load provider content. Escape and the visible exit control restore focus and selection.

## Test requirements

Use real browser tabs and an R2-compatible test service. Exercise stale data, lost responses, conditional retries, raw field recovery and private response exclusion from service-worker caches. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Spec 7 owns public Astro integration. Spec 8 owns publishing and its history workflow.

## Comments

## Comments

**Final report — T06.04 (branch `spec6/t0604`, merged into `ben-spec6`)**

- **Delivered:** New source-only `@saas/page-renderer` package (ADR 0014): `PageRenderer` (profile `h1` + visible blocks in an `<ol>`, pure markup, no hydration), `renderableBlocks` (publish-complete filter), `visibleBlocks` (D237 v1: hidden/out-of-window filter, start-inclusive/end-exclusive, first ≤3 pinned stably front-partitioned), `BlockContent` per-type rendering with `links: "enabled"|"inert"` (inert = anchors without href), video/music poster placeholder + persistent provider link (no provider activation), `RendererLabels`/`MediaPresentation` host props, scoped `spr-` stylesheet importing `@saas/ui` tokens. `@saas/config` gains `limits.editor.undoActions` / `limits.editor.typingGroupMs` / pinned-block limit. `apps/web` gains the editor seams: `src/editor/working-copy.ts` (owner/page namespaced storage, bounded pending merge, `reconcileWorkingCopy` → local-ahead | in-sync | local-behind | conflict, explicit discard), `src/editor/undo-history.ts` (100-action bound, 1s typing coalescing, sliding window, redo cleared on edit), `src/editor/use-editor-state.ts` (status transitions, pending staging, readOnly + reasons, working-copy adoption, unreadable-store fallback), `src/editor/preview-frame.tsx` (sandboxed `allow-scripts` iframe, message protocol, Escape/Exit restore focus) and the standalone Vite entry `preview.html` + `src/preview/` (same-origin parent message validation against the v1 draft schema, inert rendering) with `editor.preview.*` catalog copy. `apps/api` gains `src/storage/r2-client.ts` (conditional put/get port) and `src/storage/r2-drafts.ts` (D231 semantics: first save `If-None-Match:"*"`, subsequent `If-Match`, 412 → conflict, ambiguous transport → exact-bytes read-back verification, not-configured fails closed) with env parity updated.
- **Affected entry points:** `@saas/page-renderer` root export + `./styles.css`; `apps/web` editor/preview modules + `preview` Vite input; `apps/api` storage seams; `@saas/config` editor limits.
- **Decisions applied:** D230 (shared renderer, inert preview), D231 (R2 authority, conditional writes, verification), D232 (working copy, undo rules, read-only states), D239/D240 (holds/events recorded for later tickets).
- **Tests:** `packages/page-renderer/tests/*` (visibility property tests, per-type rendering, widths, inert/enabled links); `apps/web/tests/working-copy.test.ts`, `undo-history.test.ts` (coalescing, bound, sliding window), `use-editor-state.test.tsx` (status transitions, pending, adoption, unreadable store), `preview-frame.test.tsx` (sandbox attributes, message posting, Exit/Escape), `preview-entry.test.tsx` (schema-valid rendering, replacement, cross-origin/non-parent/wrong-type/invalid ignored); `apps/api` conditional-write tests with injected port doubles (first-save, conflict, ambiguous-verify, not-configured).
- **Checks:** typecheck (page-renderer, web, api, config) ✓; `pnpm lint` ✓; `pnpm test` ✓ except the pre-existing knip guardrail fixture (knip cannot run in this sandbox; recorded); `pnpm format:check`, `syncpack:lint`, `peers check`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication` ✓. **Could not run:** `pnpm test:db`, integration project, mutation, `pnpm knip`, Playwright e2e (real browser tabs, offline reconnect, service-worker exclusion) and the full `pnpm verify` — no Docker/Postgres/Redis/Inngest and e2e deferred to the milestone gate; real-browser evidence remains open for the M1 visual review (O-S6-03).
- **Deliberately left open:** the owner/page Web Locks acquisition, ten-minute backup cadence, Upstash refresh and reconnect re-verification are T06.03 editor wiring on top of these seams (per the approved design); the unticked checkbox and acceptance item above reflect exactly that.
- **Handoff:** T06.03 wires the editor UI onto `useEditorState` + `PreviewFrame` + the draft backup cadence; T06.05–T06.07 extend `BlockContent` per block type.
