# T07.06 - Visitor reports and moderation

Status: ready-for-agent
Category: enhancement
Blocked by: T05.08, T02.06 and minimum T15.01/T15.03/T15.04 operational review before intake
Milestone: M3
Source spec: [Spec 7](../spec.md)
Requirements: PGE-07
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.06
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.06 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

## Why this ticket exists

The public creator route and integrated publication/redirect system still need implementation and acceptance. Existing contracts, renderer and helpers do not establish this slice's full public-path behavior.

## Before you write anything

Read root AGENTS, the working Spec 7 decisions, architecture, this spec and source ticket. Read each touched package/app AGENTS, README and GLOSSARY. Inspect mapped canvas exports for T07.01/06/08/11 and record actual visual review. Record starting SHA, upstream completion and baseline `pnpm verify` under Node 26/pnpm 12.8.1. Preserve existing changes. Readiness describes complete requirements and does not waive the listed dependencies.

## What is already done

| Verified seam at 0819398, 2026-12-21                                | Implementation consequence                                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| API contract page-document.ts, link-handoff.ts and embed-handoff.ts | Reuse strict document contracts, stable link identity and broad draft acceptance.                             |
| packages/page-renderer/index.ts                                     | Reuse PageRenderer, BlockContent and visibility helpers via public roots.                                     |
| apps/api/src/cache/purge.ts                                         | Reuse cacheKey/purgeProfile. Integrate sent/disabled/failed with full publication completion.                 |
| API page handlers, cache/storage/jobs and db schema/tooling         | Extend actual scoped operations and generated migrations. Verify exact exports at pickup.                     |
| Marketing routes index.astro, 404.astro and 500.astro               | Live creator route and integrated public pipeline remain implementation work.                                 |
| Confirmed Q1-Q46 policy                                             | Product design is settled. Provider, consent, restore and deployed/device evidence are delivery dependencies. |

## What remains

### T07.06 source scope

- A "Report this page" control in the footer of every public page and standalone page, opening a form: reason category (list from config), optional details, optional reporter email.
- Public API endpoint with bot protection and rate limits.
- Table `abuse_reports` (id, page id, reporter contact, category, details, status, outcome, created, resolved) created here. The admin queue is built by T15.04.
- The report control cannot be removed or hidden by creator custom CSS (see T08.07).

### Binding confirmed behavior

Allow reports without an account or email. Use the configured categories phishing/malware, scam/spam, impersonation, harassment, prohibited content and other. Explain prohibited content using approved policy. Optional details have a 2,000-character cap. Validate optional email with shared rules and use it only for follow-up. Enforce existing bot protection and five attempts per trusted IP per rolling hour. Return 429 with retry availability.

Default to Whole page, optionally select a block or individual link, and attach the rendered published revision. Validate page/revision/target ownership server-side. Accept verified old published revisions. If unverifiable, accept a page report marked version unknown. Preserve any reported actual destination separately from the revision, subject to retention.

Retries use the original submission token and return the same acknowledgement without incrementing counts. Automatic grouping requires a valid append-only follow-up reference to the same unresolved case/target within 24 hours of its first submission. It grants no read access. Each follow-up has its own submission token. Otherwise create a new case. IP is for rate limiting. Operators can auditably merge cases while preserving original submissions and deadlines. Report volume may prioritize review but cannot itself cause a takedown.

Launch intake only with an operational operator review/enforcement path. Bring minimum Spec 15 controls forward where needed, including admin authorization and mandatory 2FA on every request, recorded actor/time/decision/reason, and effective link disable or page suspension. Defer the public form if that workflow is unavailable. Native HTML forms preserve public-page script constraints.

For every submission delete report text, evidence and optional contact at the earliest of 90 days from receipt, 30 days from case resolution or the applicable creator hard-deletion deadline. Follow-ups have separate deadlines. Retries, merges and reopening never extend existing deadlines. Show upcoming expiry to operators. Minimal decision records follow the audit policy without copied evidence. D192 deletion governs unresolved reports and appeals, identifying revisions, URLs, IDs and audit payload copies. Supply a narrowly authorized erasure path. Preserve D192 billing/suppression exceptions and only non-identifying operational totals. Any applicable legal preservation needs a separately scoped Spec 15 basis and decision.

### Cross-cutting

- [ ] Implement the behavior through real schemas, scoped queries, jobs, HTTP/RPC operations and UI appropriate to this slice.
- [ ] Put approved thresholds in config, deploy settings in typed environment and secrets only in environment. Use messages/Intl for user-facing values.
- [ ] Use AppError, owner scopes, approved fetch/security/Messaging entries and root imports. Generate db migrations only in packages/db.
- [ ] Update every touched app/package README, AGENTS and GLOSSARY. Clear stub flags only for real accepted behavior.
- [ ] Justify dependencies with standard-library/existing-package comparison, cost, maintenance and licence evidence.

## Decisions that bind this ticket

| Source                        | Action                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| Confirmed Spec 7 policy above | Apply success, refusal, failure, time and retry behavior as recorded.                                    |
| D112-D113                     | Preserve accepted click-buffer flush/loss semantics.                                                     |
| D191-D192                     | Preserve lifecycle and creator-erasure precedence, including identifying moderation copies.              |
| D223                          | Measure complete production assets and beacon wrappers.                                                  |
| D235                          | Broad editable drafts coexist with narrower HTTPS/443 publication inspection. Contact links stay direct. |
| D241                          | Preserve real paid/unpaid publication proof with T08.09 and actual billing evaluator.                    |
| Root rules                    | Config/messages, sanctioned module boundaries, real data, generated migrations and full gate apply.      |

## Acceptance criteria

- [ ] Real Postgres/public API proves anonymous page/block/link reporting, older published revision validation and unknown-version page fallback.
- [ ] Categories, optional email, 2000-character boundary, bot controls, five attempts per trusted IP rolling-hour and 429 retry information pass.
- [ ] Original submission retry adds no count. Append-only follow-up references apply only to the same unresolved target within the first-submission 24-hour window. Other cases remain distinct.
- [ ] Admin/2FA refusal applies on every operator request. Authorized audited review/enforcement works before intake launches. Merges retain evidence/deadlines.
- [ ] Each submission expires at the earliest approved deadline. Follow-ups, retries, reopen and merges never extend it. D192 erases identifying unresolved evidence and audit copies.
- [ ] All confirmed behavior above is true through the actual entry points.
- [ ] Named release evidence is attached and unavailable dependencies are explicitly open.
- [ ] `pnpm verify` passes and applicable mutation gates hold.

## Test requirements

Read the Testing skill. Derive behavior from approved requirements and write a red regression at the highest real seam before implementation. Use Vitest, fast-check for rule-heavy logic, real Postgres for db/ownership/transaction behavior, and Playwright for flows. Only third parties unavailable in CI may use MSW. Avoid internal mocks and fake production endpoints. Exercise bounds, refusals, concurrency, retry idempotency and state after failure. Use strict TypeScript and package-root imports. Apply existing mutation gates to changed security/auth/permissions/deletion/rate-limit code and report scores/survivors/disables. Local fixtures cannot establish deployed cache, provider capacity, backup erasure or real-device proof.

The acceptance list identifies this slice's public seams and regressions. Follow the source tests where the approved policy is silent.

## Execution order

1. Verify dependencies/current exports and baseline.
2. Coordinate the shared contract, then build vertical red/green slices from the acceptance list.
3. Exercise normal and failure entry points, review rendered states where applicable and complete required proof.
4. Run applicable mutation and standards/spec review. Resolve findings and finish with `pnpm verify`.
5. Append the report below and leave unfulfilled release evidence explicitly open.

## Definition of Done

Every acceptance item is true, required proof/review is attached, package docs are current and the gate passes. An unexecuted deployed/device test or unprovisioned dependency cannot be marked accepted.

## Final report format

1. Delivered behavior and entry points.
2. Context read, starting SHA and baseline.
3. Behaviors tested and real seams.
4. Untested behavior with reasons.
5. Assumptions and recorded decisions.
6. Third-party fakes and limits.
7. Mutation scores, survivors and disables.
8. Exact commands and outcomes.
9. Standards/spec review findings and resolutions.
10. Approved deviations.
11. Open release dependencies and evidence links.

## Out of scope

Specs 6/8 own authoring/customization, Spec 14 owns full creator reporting, and Spec 15 owns broader admin/legal policy. Include the named real collection and minimum moderation integrations. Custom domains, block_viewed, session/funnel linkage, campaign builder, password/age gates, pixels and source variants require separate approved owning designs.

## Comments

Created from the owner-confirmed Q1-Q46 design on 2026-12-21. Implementation and acceptance remain open.
