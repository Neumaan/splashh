# T06.03 — Editor and block management

Status: closed
Category: enhancement
Blocked by: T06.01, T05.03–04 and T06.04 for draft/preview wiring
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.03](../../../docs/saas/phase-one-tickets%20%282%29.md#t0603-editor-shell-and-block-management)
Source decisions: D229–D232, D237, D240, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build the editor top bar, block catalog, inspector and command flow. Expose supported editing actions with a keyboard path.

## Why this ticket exists

The dashboard shell exists. Creators need real editing controls and recovery feedback.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.03 before proceeding with the blocked work.

## What is already done

Spec 5 holds the shell, focus, component and feedback patterns. Use its catalog and dirty-work coordination.

## What remains

- [x] Register each complete block with its schema, defaults, inspector and shared rendering entry. Hide unimplemented options and styling controls.
- [x] Implement add, configure, reorder, hide/show, pin, schedule, duplicate, remove and undo. Support pointer drag and labeled up/down actions with announcements.
- [x] Integrate selected-page context, per-field validation, draft and backup status, media picker, read-only lock state and dirty-work protections.
- [x] Derive empty, failure, conflict and narrow-screen states using the approved design system. Attach rendered examples with focus/recovery review.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D229–D232, D237, D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] A creator can edit all supported blocks at desktop and narrow widths, including the full editing path by keyboard.
- [x] An unavailable writer lock or store leaves a readable draft in read-only mode, with the right retry or handoff action.

## Test requirements

Use real browser editor flows, pointer and keyboard reorder, focus recovery, announcements and registry availability checks. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

The editor consumes Publish, styling and growth features when their owners deliver them.

## Comments

### Final report — T06.03 Editor and block management (closed 2026-12-20)

**Delivered.** The working page editor end to end:

1. **Editor shell and responsive DOM (`apps/web/src/pages/editor.tsx`, `src/editor/editor-workspace.tsx`, `workspace-header.tsx`, `workspace-notices.tsx`, `profile-card.tsx`, `block-picker.tsx`, `block-list.tsx`, `block-inspector.tsx`, `preview-pane.tsx`).** The `/pages/:pageId/edit` route gates on connectivity, active-session refresh, the owner page list and the draft store, then renders one responsive DOM shared by desktop and 360px widths (no duplicated desktop/narrow tabs or controls): top bar, draft/backup status chips, notices, public-profile card, eight-block picker, reorderable list, inspector and sandboxed live preview (D229, D230, D232).
2. **Block registry and commands (`block-registry.ts`, `workspace-commands.ts`, `block-commands.ts`, `renderer-labels.ts`).** Only the eight D229 core types — Link, Header, Text, Divider, Image, Social icons, Video and Music — are registered with their draft schema, defaults, inspector and shared renderer entry; unimplemented options and styling controls stay hidden and unregistered types never render. Add, configure, reorder, hide/show, pin, schedule, duplicate, remove, undo and redo are exposed through pointer drag, labeled Move up/down controls and full keyboard paths (Enter/Space/Tab/Arrow flows) with catalog announcements and focus recovery to the affected row or control.
3. **Local save, recovery and validation (`use-editor-state.ts`, `working-copy.ts`, `undo-history.ts`, `validation.ts`, `schedule.ts`, `media-picker.ts`).** Every edit writes synchronously to the owner/page `localStorage` working copy; per-field validation keeps exact invalid input and its field errors across reload, blocks Publish while unfinished input exists, bounds undo history and pending entries through `limits.editor`, and exposes the `mediaPicker` seam for T06.11. Schedule fields enter absolute instants in the creator's IANA time zone, rejecting DST gaps and asking for an offset on overlap (D237; full timezone/DST semantics stay with T06.10).
4. **Remote backup, conflicts and reconnect (`use-remote-sync.ts`, `backup-scheduler.ts`, `use-conflict.ts`, `remote-draft.ts`, `apps/api/src/cache/drafts.ts`, `apps/api/src/rpc/pages-handlers.ts`).** Changed validated draft JSON is backed up conditionally to private R2 every `limits.editor.backupIntervalMs` (ten minutes), only after confirmed revision is the Upstash cache refreshed asynchronously; missing or stale cache is never authoritative. Failed/ambiguous saves preserve local work and report sync pending; conflicts pause remote writes and Publish while the local draft stays editable, the creator compares drafts and chooses Keep local or Use backed-up draft behind confirmation, and a changed remote renews the conflict. Reconnect rechecks the session and server revision. The API adds owner-scoped `pages.getDraft` / `pages.saveDraft` with explicit absent/unavailable/conflict outcomes, emits `page_draft_saved` with ids only after a confirmed save (D240), and never accepts pending invalid input. `limits.editor.backupIntervalMs` and `routes.app.pageEditor` are added to `@saas/config`; `@saas/api-contract` exports the per-block draft schemas and draft backup RPC contract (D231, D232).
5. **Writer lock and handoff (`writer-lock.ts` and the workspace lock bridge).** One Web Lock per owner/page coordinates handoff over `BroadcastChannel`. An unavailable lock, a lock held elsewhere or an unreadable local store leaves the readable draft in read-only mode with the right Retry edit lock / Retry reading local draft or "Edit in this tab" action; the current writer completes a successful local save before releasing, the new writer reloads saved state before edits enable, failed handoffs preserve unsaved input and offer Copy draft, navigation is guarded on failure, a loaded lock holder keeps editing locally offline, and opening editor/media/publish requires connectivity (D232).
6. **Docs.** `README.md`, `AGENTS.md` and `GLOSSARY.md` updated for `apps/web`, `apps/api`, `packages/api-contract` and `packages/config`.

**Affected entry points.** `@saas/config` (`routes.ts`, `limits.ts`, `lib/types.ts`), `@saas/api-contract` (`index.ts`, `lib/page-document.ts`, `lib/pages-management.ts`), `@saas/api` (`src/index.ts`, `src/server.ts`, `src/rpc/context.ts`, `src/rpc/pages-handlers.ts`, `src/cache/drafts.ts`, `src/observability/posthog.ts`), `@saas/web` (`src/app.tsx`, `src/pages/editor.tsx`, `src/editor/*`, `src/lib/query-keys.ts`, `src/messages/en.json`, `public/_headers`), and `e2e` (`e2e/editor.spec.ts`, `e2e/support/web-harness.ts`).

**Decisions applied.** D229 (eight core block types; hide unimplemented options and styling controls; unregistered types never render), D230 (sandboxed preview and editor selection/focus restore), D231 (local/remote draft split, ten-minute conditional R2 backup, exact-revision confirmation, asynchronous Upstash refresh, conflict pause and compare/keep-local/use-remote convergence), D232 (single writer lock, read-only recovery, save-before-release handoff, bounded pending input and exact recovery across reload, offline-loaded lock holder and connectivity gates), D237 (creator time-zone schedule entry; full DST/time-zone semantics with T06.10), D240 (`page_draft_saved` after confirmed saves with ids only; no keystroke/undo/preview events). D233/D234 inherited bounds and pages context are preserved; no new decision was required.

**Tests.** Unit/component suites cover the editor workspace (all eight blocks, validation, pending-input reload recovery, schedule entry, media seam, unreadable store and read-only states), block commands/registry, schedule parsing, conflict review, remote sync/backup scheduler, editor state, writer lock handoff and draft cache plus updated API contract/PostHog/pages tests. New and extended files include `apps/web/tests/editor-workspace.test.tsx`, `editor-workspace-editing.test.tsx`, `editor-workspace-states.test.tsx`, `block-commands.test.ts`, `block-registry.test.ts`, `schedule.test.ts`, `use-conflict.test.tsx`, `use-remote-sync.test.tsx`, `use-editor-state.test.tsx`, `writer-lock.test.tsx`, `backup-scheduler.test.tsx`, `apps/api/tests/cache/drafts.test.ts`, `apps/api/tests/contract.test.ts`, `apps/api/tests/observability/posthog.test.ts` and `packages/config/tests/invariants.test.ts`. Real browser coverage in `e2e/editor.spec.ts` (7 Playwright tests) exercises keyboard editing of all eight blocks with live preview, pointer and keyboard reorder with focus recovery and announcements, 360px single-DOM editing with overflow and axe checks, two-tab writer-lock handoff, unavailable-lock retry, unreadable-store retry, and offline-to-online conflict compare/keep-local. `apps/api/tests/pages.db.test.ts` adds three draft RPC tests but could not run in this sandbox because Docker/Postgres (`TEST_DATABASE_URL`) is unavailable. Two pre-existing e2e fixtures were also brought back in line with the current app so the full gate is green: `e2e/auth.spec.ts` now matches the T06.02 onboarding button copy and Pages nav item, and `e2e/features.spec.ts` scrolls lazy-loaded fixture images into view and waits for them to finish loading before asserting their dimensions.

**Verify.** `pnpm verify` passes all 13 offline gate steps: format:check, syncpack:lint, peers check, typecheck, lint, lint:urls, lint:structural, lint:boundaries, lint:duplication, knip, test, build and test:e2e.

**Visual/device evidence.** Playwright captures desktop and 360px rendered states in `test-results/editor-evidence/`: `desktop-eight-blocks.png`, `desktop-focus-recovery.png`, `narrow-360-eight-blocks.png`, `desktop-locked-elsewhere.png`, `desktop-read-only-lock.png` and `desktop-conflict-compare.png`. Desktop and 360px editor states pass axe with zero critical/serious violations, and the 360px flow asserts no horizontal overflow and a single containing-block DOM.

**Could not run / remaining release prerequisites.** Real-service browser and API evidence against provisioned Postgres, Redis/Upstash, private R2, Inngest and email was unavailable locally (no Docker; no service credentials), so O-S6-01 private R2 provisioning and the service-backed draft RPC suite remain prerequisites; the Playwright flows use the sanctioned in-process harness. Manual human visual/device review beyond the automated Playwright screenshots and axe checks remains for O-S6-03. Richer block fields (T06.05–T06.07), full timezone/DST semantics (T06.10), the real media picker/library (T06.11), full validation/publish handoff (T06.12) and the Publish/Republish workflow (T08.09) remain with their owners.

**Handoff.** T06.04/T06.05–T06.07 build richer block fields on the registered block entry and command flow; T06.10 replaces the schedule entry DST semantics; T06.11 supplies the media picker through the `mediaPicker` seam; T06.12 consumes the validation/pending-input seams for Publish; T08.09 owns the publish/unpublish workflow. The working-copy envelope, remote sync controller, conflict review, writer lock and draft backup RPCs are the integration points for those follow-ups.
