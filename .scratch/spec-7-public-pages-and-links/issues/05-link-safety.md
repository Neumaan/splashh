# T07.05 - Link safety

Status: ready-for-agent
Category: enhancement
Blocked by: T06.05 and T03.05; provider qualification gates production activation
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-07
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.05
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.05 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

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

### T07.05 source scope

- A safety service called when a link is saved and by a recheck job: a qualified privacy-compatible primary provider (Web Risk Update is the first candidate) plus a separately qualified supplemental blocklist, and scheme rules.
- Result states: safe, blocked, unknown (service unavailable). Behavior for unknown is decided.
- Blocked links cannot be published and are not redirected. The creator is told the reason in plain words.
- Recheck job frequency from config. A previously safe link that turns unsafe is disabled and the creator is notified.
- Appeal action that creates an admin queue item (T15.04) for false positives.
- Event for each block.

### Binding confirmed behavior

Keep D235's broad HTTP/HTTPS draft validation, but publish external web destinations only with HTTPS on port 443 at the submitted URL and every observed HTTP redirect hop. Mailto/tel remain direct under D235. Apply safety to every creator-controlled external web action, including inline and image links. Exact destination changes invalidate prior evidence. Inspect the submitted URL, all observed intermediate hops and final URL using fetchUserUrl. Incomplete chains do not renew evidence. Browser-side redirects, cloaking and changes between checks remain acknowledged limitations. Do not fetch destinations on visitor clicks.

Recheck published destinations every six hours. An allow verdict expires 24 hours from the last successful full check. Failed attempts never extend it. New or changed unverified destinations remain draft. Explicit unsafe matches and disables block immediately and expiry never clears a block.

Keep requirements provider-neutral. Replace non-commercial Safe Browsing wording with Web Risk Update as the first candidate to qualify. Avoiding routine full-URL disclosure is a selection requirement. Validate independent primary coverage, every-hop checking, quotas, confirmation costs and backlog recovery before production approval. Lookup needs a separate explicit disclosure decision if Update is unsuitable. The primary's own local threat-list freshness is required safety evidence.

A separate feed is supplemental only after primary sufficiency is proven. Attempt hourly refresh and mark it degraded/alert after 24 hours since the source last verified the installed list current, including verified unchanged responses. Continue enforcing known matches. Stale absence supplies no evidence, but an independently sufficient fresh primary verdict may still allow redirects. Missing required evidence returns 503.

Appeals stay blocked until authorized audited resolution of the specific flag and a fresh passing exact-destination check, with the page and link otherwise eligible. Late decisions cannot clear newer flags or edited destinations. Provide a working review path for appeals and creator notification.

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

- [ ] Submitted, intermediate and final URLs pass the guarded policy. HTTP/non-443 remains draft-only and incomplete chains never renew allow evidence.
- [ ] Provider-approved threat vectors and third-party-only MSW prove immediate unsafe blocking. Six-hour checks and 24-hour allow expiry use last success.
- [ ] Required primary-list freshness and supplemental hourly refresh/24-hour degradation remain distinct. Stale absence never clears known matches.
- [ ] Appeals require authorized audited specific-flag clearance plus a fresh passing check. Old decisions cannot clear new flags or changed targets.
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
