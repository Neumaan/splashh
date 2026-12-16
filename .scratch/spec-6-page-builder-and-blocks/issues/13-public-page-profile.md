# T06.13 — Public page profile

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.03–04, T06.06 and T06.11
Milestone: M1
Source spec: [Spec 6](../spec.md)
Source ticket: [Phase-one tickets, T06.13](../../../docs/saas/phase-one-tickets%20%282%29.md#t0613-page-profile-and-header)
Source decisions: D217, D230, D234–D235, D238, with inherited pins in [Spec 6 §6](../spec.md#6-implementation-decisions)
Architecture: [Caching, publishing and analytics](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

[Working decisions](../../stack-reconciliation/decisions_H.md#spec-6-decisions) → architecture → `docs/saas/` → this spec and ticket. The approved decision overrides a conflicting source ask. Readiness describes the requirements and is separate from dependency completion.

## What to build

Build a single fixed profile region with independently editable public display name, avatar, bio and contact links.

## Why this ticket exists

The public identity of each page needs its own content and editing entry point.

## Before you write anything

Read root AGENTS, the owning decisions, the full spec, the historical source ticket, [Spec 6 mappings](../../../docs/canvas/INDEX.md#spec-6-approval) where applicable and each affected app/package's AGENTS, README and glossary. Verify the listed dependencies against the checkout and preserve existing changes. Record the baseline with Node 26, pnpm 12.8.1 and `pnpm verify`. If a decision is missing, record it in the working log naming T06.13 before proceeding with the blocked work.

## What is already done

D217 separates account settings from page-specific public profile. Account name/time zone settings are already separate.

## What remains

- [ ] Keep profile content in the page draft and separate from internal page title and private account details. Seed public name from the account name once when within limits.
- [ ] Require display name before Publish, show initials when avatar is absent and avoid redundant avatar alternative text beside the name.
- [ ] Use plain-text bio with no markup, independent profile socials/contact choices and explicit visibility disclosure. Untouched account email is private.
- [ ] Render the display name as the page `h1` and keep the profile selectable from the editor canvas and keyboard.
- [ ] Update README, AGENTS and glossary for every touched app/package.

## Decisions that bind this ticket

Use D217, D230, D234–D235, D238. Apply the inherited pins and cross-cutting safeguards in [Spec 6 §6](../spec.md#6-implementation-decisions).

## Acceptance criteria

- [ ] Editing the profile updates preview. A profile-only page can pass content readiness. Renaming the internal title leaves published profile and browser metadata independent.
- [ ] Editing a block social list does not alter profile links. Profile defaults never copy a private contact address.

## Test requirements

Use component/browser coverage for edits, focus and initials, contract tests for limits and disclosure behavior and shared render verification. Follow [Spec 6 §7](../spec.md#7-testing-decisions) for real-service seams, owner scoping, UI evidence and test-double rules.

## Execution order

Verify the upstream contracts. Follow the owning phase in [Spec 6 §8](../spec.md#8-execution-order), exercise the real entry points and run the applicable checks. Run `pnpm verify` at handoff.

## Definition of Done

Complete the acceptance list, required tests, applicable rendered-state review and package docs. Resolve delivery prerequisites for the behavior being accepted and link the evidence. Record any check that could not run.

## Final report format

Record the delivered outcome, affected entry points, dependency and decision references, tests, `pnpm verify` result, visual/device evidence where applicable, remaining release prerequisites, and the handoff to the next owner.

## Out of scope

Header blocks belong to T06.06. SEO fields and public social-card generation belong to Spec 7.

## Comments
