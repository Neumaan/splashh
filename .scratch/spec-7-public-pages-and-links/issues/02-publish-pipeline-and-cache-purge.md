# T07.02 - Publish pipeline and cache purge

Status: ready-for-agent
Category: enhancement
Blocked by: T06.01, T06.12, T03.08, T13.01, T07.03, T07.05; coordinate T08.09
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-01, PGE-15, PGE-16
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.02
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.02 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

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

### T07.02 source scope

- Server operation `publishPage(pageId)` called by T08.09: validates (T06.12), checks the entitlement that a subscription is active (BIL-01), saves the published snapshot, sets `published_version_id`, and sets status to published.
- Side effects as idempotent jobs: ensure short links exist for every link block (T07.03), regenerate the share image (T07.09), update sitemap data (T07.10), purge the page URL at Cloudflare, emit `page_published`.
- Unpublish, suspend, lock, and delete use the same purge path.
- Activation is revision-atomic. Publication completion follows the confirmed operation state, retry and purge policy. Temporary cache/redirect mismatch is bounded by HTML permission age.

### Binding confirmed behavior

Serialize immutable revisions in submission order per page. Every retry belongs to its originally saved revision. Accept C as queued while B retries. C starts after B succeeds or exhausts automatic attempts. Once C starts, delayed or manual B retries cannot change the live revision, destinations or dashboard status. Recheck entitlement and lifecycle eligibility before activation.

Activate a revision as a whole only when every enabled external web destination has valid evidence for its exact destination. Preserve the previous revision and draft when validation fails. Explain each unresolved destination. Explicitly disabling/removing that destination allows a new revision to be published.

Show Publishing while required work runs, for at most 60 seconds of automatic attempts. Confirm Published only after the same revision is active at the origin, existing short URLs use its targets on the next click, and Cloudflare confirms the purge. On exhausted attempts show a recoverable failure, preserve completed steps and resume incomplete steps for that revision. Temporary mixed cached HTML and live redirect versions are accepted within the public HTML permission bound. Share-image generation and sitemap work run asynchronously with idempotent retries and failure alerts. Emit page_published only for successful publication. Test queued C, failed B purge, retry fencing and unchanged-state no-op.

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

- [ ] Real Postgres proves owner isolation, immutable snapshot activation, all-enabled-destination validation, no-op republish and denied entitlement preserving draft/live state.
- [ ] Injected purge failure gives Publishing then recoverable failure within the 60-second automatic budget. Same-version retry resumes completed work. Disabled purge cannot report success.
- [ ] C queues behind B, takes control when B finishes/exhausts, and survives late B retries without reverting version, targets or status.
- [ ] D241 paid/unpaid real billing fixture proves entitled Publish, unsubscribed refusal and live first-profile performance. Async image/sitemap failures do not block required publish steps.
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
