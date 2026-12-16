# T06.04 — Preview, draft recovery and undo

Status: ready-for-agent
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

- [ ] Use a sandboxed iframe that receives validated local draft state without requiring a server write per keystroke. Keep visitor and third-party effects disabled. Support keyboard/pointer selection and restore selection/focus when exiting full-screen Preview.
- [ ] Save validated page state and bounded unfinished field input locally on each edit. Render validated content only and sync validated draft JSON only.
- [ ] Back up changed content every ten minutes. Confirm exact conditional R2 commits, refresh Upstash asynchronously and read R2 for stale or missing cache. Distinguish failed, ambiguous and acknowledged revisions.
- [ ] Acquire one owner/page write lock, preserve pending work on failure, and hand off after a local save. Reverify session/revisions on reconnect. Pause remote sync and Publish during a conflict and apply the explicit compare-and-save or discard choice.
- [ ] Keep 100 undoable actions with typing grouped by the one-second/blur/action rules. Keep media references for recoverable history and use the sign-out/clearance protections.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D230–D232, D239–D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Equal data, time and viewport produce matching profile/block order, layout and styles in server rendering and preview.
- [ ] Reload, confirmed remote recovery, two-tab handoff, offline reconnect and failed or ambiguous saving preserve agreed data and report accurate status.
- [ ] Preview cannot navigate, submit, track or load provider content. Escape and the visible exit control restore focus and selection.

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
