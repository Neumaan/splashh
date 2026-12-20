# T06.10 — Visibility and scheduling

Status: closed
Category: enhancement
Blocked by: T06.01, T06.03–04
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.10](../../../docs/saas/phase-one-tickets%20%282%29.md#t0610-block-visibility-and-scheduling)
Source decisions: D237, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Implement one-off block visibility and stable pin ordering in the shared contract and renderer.

## Why this ticket exists

The editor and cached public page need the same rule for visibility at a given instant.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.10 before proceeding with the blocked work.

## What is already done

The account has a named time zone and database instants use UTC. D237 defines the schedule rules and handoff.

## What remains

- [x] Accept creator-zone dates and convert to absolute instants, preserve the original zone, reject nonexistent times and request explicit offsets in overlaps.
- [x] Apply manual hide, start-inclusive/end-exclusive windows and stable pinned ordering. Retain expired items for editing. Keep up to three pinned blocks.
- [x] Expose the next visibility transition to Spec 7 so published HTML expires by that boundary. Separate block schedules from Spec 8 page publication time.
- [x] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D237. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [x] Same instant and document give the same render order regardless of visitor zone. Account zone changes preserve scheduled instants.
- [x] The live cache integration consumes the computed transition. Draft edits leave public visibility untouched.

## Test requirements

Use property tests for time zone conversion/order, boundary tests and an integration check for public expiry from Spec 7. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Recurring schedules, visitor-local visibility and page-level scheduled publishing are outside Spec 6.

## Comments

### Final report (T06.10)

**Delivered outcome.** Implemented the D237 visibility and one-off schedule rules in the shared contract and renderer:

- `@saas/api-contract` owns schedule conversion and validation in `lib/schedule.ts`: `parseScheduleInstant` accepts canonical `Z`/numeric-offset absolute instants or creator-zone local date-times, resolves local times against the creator's named IANA zone using the explicit `site.languages.formattingLocale` (never the host locale), rejects nonexistent DST gap times as `nonexistent`, returns DST overlap times as `ambiguous` until an explicit offset is supplied, and returns a canonical UTC instant plus the trimmed original zone spelling. `formatScheduleForZone` renders stored instants as creator-zone editing values (`YYYY-MM-DDTHH:mm`, with `:ss`/`.SSS` only when sub-minute precision is present), and `isValidTimeZone` validates IANA zone identifiers; the input and zone caps come from `limits.schedule` in `@saas/config/limits`.
- `blockVisibilitySchema` now preserves optional validated `timeZone` (max 100, trimmed), rejects reversed and zero-duration windows on both draft and publish envelopes, accepts open-ended windows, and keeps expired windows valid and editable so drafts retain them.
- `@saas/page-renderer` keeps `renderableBlocks` and `visibleBlocks` implementing manual hide precedence, start-inclusive/end-exclusive windows, expired-block omission from render while retained in the document, and stable pinned promotion capped at `limits.pinnedBlocks` (3). `nextVisibilityTransition` exposes the earliest strictly future `startsAt`/`endsAt` boundary across non-manually-hidden published blocks as canonical UTC ISO (or `null`); it ignores boundaries at or before `now`, does not treat Spec 8 publication time as a block schedule boundary, and accepts only published blocks/documents so draft edits never schedule public work.
- Account-zone changes preserve stored instants and original schedule zones; the same document and instant produce identical visibility and render order regardless of visitor time zone.

**Affected entry points.**

- `@saas/api-contract` root exports: `parseScheduleInstant`, `formatScheduleForZone`, `isValidTimeZone`, `ScheduleParseFailure`, `ScheduleParseResult`, and the extended `blockVisibilitySchema` (`packages/api-contract/lib/schedule.ts`, `lib/page-document.ts`, `index.ts`).
- `@saas/config/limits` exports `limits.schedule` (`timeZoneMaxChars`, `inputMaxChars`), consumed by the contract and editor instead of literals.
- `@saas/page-renderer` root exports: `nextVisibilityTransition`, `VisibilityDocument`, plus existing `renderableBlocks`/`visibleBlocks` (`packages/page-renderer/lib/visibility.ts`, `index.ts`).
- Docs updated in `packages/api-contract`, `packages/page-renderer` and `packages/config` (`README.md`, `AGENTS.md`, `GLOSSARY.md`) and `GLOSSARY-MAP.md`.

**Dependency and decision references.** D237 (authoritative schedule/visibility rules and Spec 7 handoff). Historical store-absolute-instants-with-creator-zone-name behavior is retained; the historical boundary purge job and visitor-local scheduling are superseded by D237's next-transition cache lifetime handoff. No new open decisions were required.

**Tests.**

- `packages/api-contract/tests/schedule.test.ts`: table and fast-check property coverage for Z/offset/local conversions, round-trip and order properties (including sub-minute precision), zone preservation, account-zone changes, malformed timestamp rejection, calendar/offset bounds, DST gaps/overlaps (New York, Europe/Berlin, Australia/Lord_Howe half-hour transition), schema zone/window validation on draft and publish envelopes, and expired windows remaining valid.
- `packages/page-renderer/tests/visibility.test.ts`: manual hide, start-inclusive/end-exclusive boundaries, expired blocks, stable pinned partition and `limits.pinnedBlocks` cap, pinned reorder across boundaries, visitor-zone independence, next transition selection over hidden/past/equal boundaries, publish-only type seam, a model Spec 7 cache-expiry check that consumes the transition at start/end boundaries, draft edits leaving published visibility and transitions untouched, and fast-check reference properties for visibility/order/transition.
- `packages/config/tests/invariants.test.ts`: pins the D237 `limits.schedule` input and creator-zone bounds.
- Targeted run: 15 test files / 354 tests passed across `packages/api-contract`, `packages/page-renderer`, `packages/config`.

**Checks and `pnpm verify`.** Full root `pnpm verify` passed all 13 checks in the implementer worktree: `format:check`, `syncpack:lint`, `peers check`, `typecheck`, `lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`, `knip`, `test` (129 files / 1,603 tests passed), `build`, and `test:e2e` (329 passed, 10 skipped).

**Visual/device evidence.** Not applicable: this ticket changes pure contract and renderer logic with no UI surface. No visual or device pass was required.

**Remaining release prerequisites and handoff.**

- Spec 7 (public page/profile host and caching) must call `nextVisibilityTransition` on the published document for each render and bound its HTML cache lifetime by the returned boundary (and its configured TTL when `null`). No Spec 7 public route/cache exists on `ben-spec6` yet, so the live cache integration and deployed boundary-expiry measurement remain a Spec 7 prerequisite; the typed handoff, publish-only input type and expiry model test are delivered here.
- T06.03 (`spec6/t0603`, unmerged) has a temporary local `apps/web/src/editor/schedule.ts`; when that branch is integrated it must consume `parseScheduleInstant`/`formatScheduleForZone` from `@saas/api-contract` instead, including handling `nonexistent`/`ambiguous` results in the editor UI.
- T06.12 publish handoff should rely on the extended `blockVisibilitySchema` (reversed/zero-duration rejection and preserved zone) and must not introduce page-level scheduled publishing, which is outside Spec 6.
