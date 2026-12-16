# T06.11 — Image media

Status: ready-for-agent
Category: enhancement
Blocked by: T03.01, T03.05, T06.01 and approved private R2 provisioning for release
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.11](../../../docs/saas/phase-one-tickets%20%282%29.md#t0611-asset-upload-pipeline-and-media-library)
Source decisions: D228, D234, D238–D240, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build the image upload, processing, picker and Media library against private R2 and owner-scoped asset records.

## Why this ticket exists

Images need bounded ingestion, private storage, ownership, quota and reference tracking.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.11 before proceeding with the blocked work.

## What is already done

The existing API has a private R2 export adapter and config has image/avatars size caps. The media pipeline is new work.

## What remains

- [ ] Reserve bytes and asset count before upload. Use short-lived scoped upload access, confirm exact object identity and enforce body, MIME-by-content, still-image and dimension limits before producing EXIF-oriented metadata-free WebP variants.
- [ ] Retain private originals and variants. Present upload/processing/ready/failure status and authorize draft preview access. Require ready assets in publish validation.
- [ ] Add filename search across owner media, 24-item pages, image/unused filters, usage, suggested alt text and explicit replacement of selected draft placements with a new immutable asset.
- [ ] Acquire durable working-copy holds and serialize with deletion claims. Show usage and block deletion while a hold or durable reference exists. Delete unconfirmed objects after 24 hours and clean up on permanent page/account deletion.
- [ ] Provide the API authorization seam for live media. Anonymous revocation applies before cached bytes, with 404, media/page purge and browser revalidation when the last live reference is lost.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D228, D234, D238–D240. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Allowed still images are validated, oriented, resized and stripped of metadata. Unsupported or animated files fail before creating a ready asset.
- [ ] Media quota remains correct under concurrent reservations. Replacing or deleting an asset cannot break a live page or recoverable draft/version.
- [ ] Anonymous access fails before publication and after the last live reference. A signed-in owner can preview a ready draft variant.

## Test requirements

Use real storage/DB integration for reservation and attachment/deletion races, malformed/animated fixtures, EXIF and variant checks, private-cache refusal and Playwright usage/replacement flows. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Spec 6 has no malware-scanning dependency. Fonts and PDFs have later owning tickets.

## Comments
