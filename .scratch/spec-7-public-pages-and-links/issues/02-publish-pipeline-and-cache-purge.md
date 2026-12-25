# T07.02 - Publish pipeline and cache purge

Status: closed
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

- [x] Implement the behavior through real schemas, scoped queries, jobs, HTTP/RPC operations and UI appropriate to this slice.
- [x] Put approved thresholds in config, deploy settings in typed environment and secrets only in environment. Use messages/Intl for user-facing values.
- [x] Use AppError, owner scopes, approved fetch/security/Messaging entries and root imports. Generate db migrations only in packages/db.
- [x] Update every touched app/package README, AGENTS and GLOSSARY. Clear stub flags only for real accepted behavior.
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

- [x] Real Postgres proves owner isolation, immutable snapshot activation, all-enabled-destination validation, no-op republish and denied entitlement preserving draft/live state.
- [x] Injected purge failure gives Publishing then recoverable failure within the 60-second automatic budget. Same-version retry resumes completed work. Disabled purge cannot report success.
- [x] C queues behind B, takes control when B finishes/exhausts, and survives late B retries without reverting version, targets or status.
- [ ] D241 paid/unpaid real billing fixture proves entitled Publish, unsubscribed refusal and live first-profile performance. Async image/sitemap failures do not block required publish steps.
- [ ] All confirmed behavior above is true through the actual entry points.
- [x] Named release evidence is attached and unavailable dependencies are explicitly open.
- [x] `pnpm verify` passes and applicable mutation gates hold.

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

### Final report — T07.02 (2026-12-24)

#### 1. Delivered behavior and entry points

- **Contract** (`packages/api-contract/lib/pages-management.ts`, `lib/publish-review.ts`, `index.ts`): added `pages.publish`, `pages.publication`, `pages.retryPublish` and `pages.unpublish` with the publication operation view (`queued | publishing | published | failed | superseded`, required/async step state, attempt window, recoverable `failureReason`), outcomes (`noop | publishing | published | queued | blocked | failed | stale | already_published`), purge outcomes (`sent | disabled | failed`) and per-destination refusal issues. Publish-review issues now carry an optional reason.
- **Policy** (`packages/config/limits.ts`, `lib/types.ts`): added `limits.publish = { automaticBudgetSeconds: 60, publicHtmlPermissionSeconds: 300, destinationRecheckHours: 6, destinationEvidenceHours: 24 }`. The five-minute public HTML permission bound is available for T07.01's public delivery path.
- **Database** (`packages/db/lib/schema/pages.ts`, `lib/schema/enums.ts`, `lib/publishing.ts`, `lib/media.ts`, `lib/lifecycle.ts`, generated `drizzle/0007_big_the_order.sql` with header, nullable-column backfill and live-snapshot constraint): immutable `page_revisions` snapshots, `page_publications` serialized per page (partial unique index allows one `publishing` operation), idempotent `page_publication_steps`, bounded `failure_reason`/`last_error` checks, `pages.published_version_id` with no-action delete semantics and live-page snapshot check. Publication helpers enforce owner scopes, submission ordering, retry fencing, atomic origin activation, async-step fencing, no-op lookup and unpublish with live media capture. Media activation promotes exact revision placements and lost-live media is purged before activation.
- **API publication** (`apps/api/src/publish/{ports,canonical,destinations,service,async-job}.ts`, `src/pages/publish-readiness.ts`, `src/rpc/publish-handlers.ts`): validates readiness through T06.12's collector and T06.11 asset readiness, requires active entitlement, saves the immutable snapshot, and runs required steps `short_links`, `origin_activation` and `cache_purge`. Before activation it rechecks lifecycle, entitlement and exact-destination evidence (HTTPS/443, all redirect hops, six-hour recheck, 24-hour expiry, unsafe blocks immediately); refusal preserves draft/live state and explains each blocked destination. Activation is atomic and sets the live snapshot, `status`, `publishedAt` and promoted media. Published is confirmed only after origin activation, short-link provisioning and a confirmed `sent` purge; `page_published` is emitted only on success. Async `share_image` and `sitemap` work is queued through the `publication/side-effect.requested` Inngest function with retries, fencing and final-failure alerts; failures do not block publication. No-op republish reuses the published operation without a new revision or purge.
- **Purge and deletion integration** (`apps/api/src/cache/purge.ts`, `src/media/access.ts`, `src/rpc/{pages,account}-handlers.ts`, `src/index.ts`): result-aware purge propagates `sent | disabled | failed`; unpublish, permanent page deletion and account deletion share it, and page/account deletions purge lost-live media and page slugs. Production wiring intentionally omits missing upstream ports/executors so they fail closed. `@saas/security` now exports `sha256Hex`.
- **Observability and docs**: `page_published` was added to PostHog; production ops alerts are wired. Updated `README.md`, `AGENTS.md` and `GLOSSARY.md` for `apps/api`, `packages/api-contract`, `packages/config`, `packages/db` and `packages/security`.

#### 2. Context read, starting SHA and baseline

- Read root `AGENTS.md`, the Spec 7 spec and this ticket, confirmed Spec 7 decisions in `.scratch/stack-reconciliation/decisions_H.md`, `docs/ARCHITECTURE.md`, and the `README.md`, `AGENTS.md` and `GLOSSARY.md` of every touched app/package.
- Reviewed mapped canvas exports for mobile/desktop profiles, utility states, page editor and version history. `docs/canvas/INDEX.md` maps T07.08 to `SEO_and_sharing_1x.png`, which is absent from disk (open item `O-S7-02-08`).
- Starting checkout: branch `ben-main`, SHA `af0f84b4e19d9659c0a4a77ba37a3fc8028a402c`; environment Node `v26.15.0`, pnpm `12.8.1`, drizzle-kit `v0.31.11`.
- Baseline `pnpm verify` recorded in `.scratch/spec-7-public-pages-and-links/ben-main-verification-af0f84b.log`: unit gate passed `154` files / `2065` tests; `test:e2e` had the pre-existing failure at `e2e/editor.spec.ts:587` (T06.03 desktop keyboard test timeout), with `368` passed, `1` failed, `10` skipped.
- Verified upstream state: T06.11 media and T06.12 readiness exist and were integrated. T13.01 billing/entitlement, T07.03 short links/redirects, T07.05 destination safety, T07.01 public route/cache keys, T07.09 share images, T07.10 sitemap, T08.09 publish UI and suspension/lock owners are not present in the tree. T03.08's purge/cache-key helper exists and is reused.

#### 3. Behaviors tested and real seams

- **Executed unit tests** (part of the full gate, `156` files / `2083` tests passed):
  - `apps/api/tests/publish/canonical.test.ts` — canonical JSON key ordering plus fast-check determinism and collision resistance for the revision content hash.
  - `apps/api/tests/publish/destinations.test.ts` — enabled external-web destination collection across visibility/schedule, deduplication, HTTPS/443/credentials refusal, and fast-check publication eligibility.
  - `apps/api/tests/media/access.test.ts` — result-aware media/slug purge fallback and warning normalization.
  - `apps/api/tests/contract.test.ts`, `apps/api/tests/jobs/functions.test.ts`, `apps/api/tests/jobs/handshake.integration.test.ts`, `apps/api/tests/observability/posthog.test.ts` — mounted procedure inventory, four-function Inngest registry including publication side effects, retry config and `page_published` event.
  - `packages/db/tests/pages-schema.test.ts`, `packages/db/tests/pool.test.ts` — publication schema/checks/partial indexes, migration journal, backfill and snapshot contract.
  - `packages/security/tests/tokens.test.ts` — `sha256Hex` UTF-8 vector and `newRequestId` UUID-form/version/variant/ordering/randomness.
- **Real Postgres acceptance suite written** (`apps/api/tests/publish.db.test.ts`, guarded by `TEST_DATABASE_URL`, 8 tests against real Postgres 18 + Fastify RPC): revision-atomic publication/no-op/owner isolation/live snapshot fallback; all-enabled-destination validation, refusal explanation and destination removal; denied entitlement preserving draft/live state; injected purge failure with Publishing → recoverable failure within 60 seconds and same-revision resume of completed/pending steps; queued C advancing after B exhausts and surviving late B retry/job fencing; disabled purge never reporting success and unpublish using the same purge path; async share-image/sitemap non-blocking failure and idempotent retry; revision media-placement promotion and lost-live media purge blocking activation on failure.
- **Real seams exercised**: contract procedures through `buildPublishHandlers`/Fastify RPC, `publishPage`/`retryPublication`/`readOwnedPublication`/`unpublishPage` service orchestration, DB helper transactions and constraints, Inngest function factories/ports, PostHog emitter, media access purge and page/account deletion handlers.

#### 4. Untested behavior with reasons

- `apps/api/tests/publish.db.test.ts` and other real-Postgres suites were **not executed locally**: this machine has no PostgreSQL/`psql`/`initdb`, no Docker/Podman and no `TEST_DATABASE_URL`. They typecheck and are wired into the database project, but local execution of the real-DB acceptance scenarios (including the 60-second budget, queued C/fencing and media activation) remains unproven here.
- D241 real paid/unpaid billing fixture proof is not executable: T13.01 has not shipped the billing schema, entitlement evaluator or fixture (`O-S7-02-01`). The unexecuted DB suite injects an entitlement port double; no real billing data was tested.
- Deployed cache purge confirmation, Cloudflare cache rule/HIT-MISS proof, deploy-versioned keys, source/UTM normalization, public-route five-minute verified-HTML bound and next-click short-link redirects cannot be tested until T07.01/T07.03/T07.05 land (`O-S7-02-02`, `O-S7-02-03`, `O-S7-02-04`). The cache purger, short-link provisioner and destination checker are injected ports in tests; production omits unavailable implementations and fails closed.
- Share-image generation and sitemap updates were not exercised with real executors (`O-S7-02-05`); production async executors are omitted and jobs fail closed after Inngest retries.
- No suspension/lock lifecycle handler exists to test (`O-S7-02-07`). T08.09 has no creator Publish/Republish/Unpublish UI or browser flow (`O-S7-02-06`), so no Playwright publish flow or live visual review of publish states exists.
- **Automatic retry/queue progression limitation:** there is no background scheduler or timer. Inside the 60-second budget, incomplete required steps are retried and queued work advances when `pages.publication` is read, `pages.retryPublish` is called, or a new publish request arrives. If a revision exhausts attempts and no later read/request occurs, queued C does not start automatically. The DB suite proves advancement through those entry points, not independent background ticking.
- Full `pnpm verify` did not pass: `test:e2e` had four 30-second timeout failures (details in section 8), including one matching the baseline failure.

#### 5. Assumptions and recorded decisions

- Applied confirmed Spec 7 policy in `decisions_H.md` (revision atomicity, retry fencing, destination HTTPS/443 evidence with six-hour recheck/24-hour expiry, non-blocking async side effects, 60-second automatic budget, five-minute verified-public HTML bound, honest purge outcomes and D241 acceptance requirement).
- Added no invented upstream contracts: the API exposes typed ports and fails closed in production when an upstream owner has not delivered. The six open delivery dependencies are recorded as `O-S7-02-01` through `O-S7-02-08` in `.scratch/stack-reconciliation/decisions_H.md` with blocked tickets and acceptance impact.
- No-op publication reuses the existing published operation when the submitted revision content is unchanged; no new revision or purge is created.
- Entitlement refusal distinguishes `entitlement.unavailable` (`Publication entitlement unavailable`) from an inactive subscription (`Active subscription required to publish`).
- Migration `0007_big_the_order.sql` uses nullable add → backfill (`live` pages without a snapshot demoted) → constraint order, carried in the generated file with purpose/rollback/deploy-order comments.

#### 6. Third-party fakes and limits

- Upstream services unavailable in this checkout are injected port doubles in `apps/api/tests/publish.db.test.ts` only: entitlement evaluation, destination safety verdicts, short-link provisioning, cache/media purge, asset readiness and async share-image/sitemap executors. All rows, locks, constraints, owner scoping and transactions in that suite target real PostgreSQL; the real billing fixture is not faked as accepted proof.
- Production code contains no stubs or fake endpoints: absent upstream ports/executors are omitted and return fail-closed errors (`short_links.unavailable`, `destination_safety.unverified`, `UPSTREAM_UNAVAILABLE`, `entitlement.unavailable`).
- No MSW or network-level third-party fake was added. Cloudflare purge is represented by `PurgeResult`; tests inject `sent`/`disabled`/`failed` results, which does not prove deployed behaviour.

#### 7. Mutation scores, survivors and disables

- `pnpm mutation:config`: **100.00%** (`76` killed, `0` survived, `0` no coverage, `1` error in `plans.ts`), break threshold 90 — log: `.scratch/spec-7-public-pages-and-links/mutation-config.log`.
- `pnpm mutation:security`: **90.03%** overall (`702` killed, `2` timeout, `62` survived, `16` no coverage, `47` errors), break threshold 90 — log: `.scratch/spec-7-public-pages-and-links/mutation-security.log`.
  - `tokens.ts` scored **91.30%** (`20` killed, `1` timeout, `2` survived, `0` no coverage). The new `newRequestId` no-coverage mutant is killed by the added test. The new `sha256Hex` survivor changes `"utf8"` to `""`, which is equivalent under Node's default UTF-8 encoding; the other survivor is the pre-existing `newNumericOtp` `padStart(..., "")` mutant.
- No Stryker disables were added. `packages/db`'s mutation config excludes schema/DDL and the new `publishing.ts` helper is not in its mutation scope; `@saas/auth` was not changed. `mutation:errors` and `mutation:auth` were not run because those packages were untouched.

#### 8. Exact commands and outcomes

- Baseline: `pnpm verify` → 154 unit files / 2065 tests passed; `test:e2e` failed at `e2e/editor.spec.ts:587` with 368 passed, 1 failed, 10 skipped (`.scratch/spec-7-public-pages-and-links/ben-main-verification-af0f84b.log`).
- Targeted after final edits: `pnpm exec vitest run --project unit packages/db/tests/pages-schema.test.ts packages/db/tests/pool.test.ts apps/api/tests/media/access.test.ts apps/api/tests/publish apps/api/tests/jobs/functions.test.ts packages/security/tests/tokens.test.ts` → 7 files, 61 tests passed.
- `pnpm mutation:config` → 100.00%, threshold 90 passed.
- `pnpm mutation:security` → 90.03%, threshold 90 passed (18m55s).
- Final `pnpm verify` (log `.scratch/spec-7-public-pages-and-links/verify-attempt-8.log`):
  - Passed: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14 projects), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries` (673 modules), `lint:duplication` (0 clones), `knip`, `test` (`156` files / `2083` tests), `build` (3/3 apps).
  - Failed: `test:e2e` — `4` failed, `365` passed, `10` skipped (22.1m). Failures: `[desktop] e2e/editor.spec.ts:587` and `[mobile] e2e/editor.spec.ts:587` T06.03 keyboard timeouts (the desktop failure matches baseline); `[blog-firefox] e2e/blog.spec.ts:222` canonical-link locator timeout; `[blog-firefox] e2e/blog.spec.ts:709` related-posts timeout. No publish UI or publish e2e spec exists, and no editor/marketing application code was changed by this slice.
- `pnpm test:db` was not run: no local PostgreSQL service, Docker or `TEST_DATABASE_URL` is available.

#### 9. Standards/spec review findings and resolutions

- **Spec review** (`ses_d5821795bffegK5TyUNdr6x8KB`):
  1. Incomplete required steps were not resumed and advancement was read-triggered → patched `readOwnedPublication` to retry pending or failed required steps inside the budget and advance started queued work; the absence of an independent background ticker remains an open limitation documented in sections 4 and 11.
  2. Page-slug purge was skipped when media purge was unavailable/failed → extracted `purgePageSlugs`/`purgeLostLiveMediaReferences` fallback so `purgeSlug` still runs while returning the honest non-`sent` media status, with unit tests.
  3. `entitlement.unavailable` collapsed into the generic inactive-subscription message → added the distinct error/message and assertion in the DB suite.
- **Standards review** (`ses_d5821796effe0BDzYp04jGo2c3`):
  1. `page_publications.failure_reason` and `page_publication_steps.last_error` were unbounded text (Rule 8) → added database `check()` constraints using `limits.ops.errorMaxChars`, regenerated the migration with header/backfill, updated schema/migration tests and docs.
  2. Duplicated purge-warning normalization in page/account handlers → extracted `warnIncompletePurge` in `apps/api/src/media/access.ts`, reused in both handlers and covered by a unit test.
  3. Required-step dispatch had an unsafe implicit cache-purge fallback → replaced with an exhaustive `Record<RequiredPublicationStep, RequiredStepRunner>` so a future kind fails typechecking.

#### 10. Approved deviations

- None approved.
- Unapproved gaps for follow-up: automatic retry/queue advancement currently depends on publication reads, retries or new publish requests rather than an independent scheduler; the full `pnpm verify` gate is not green because of the four `test:e2e` timeouts; real Postgres, deployed cache/redirect and D241 billing proof are unavailable locally.

#### 11. Open release dependencies and evidence links

- `O-S7-02-01` (T13.01): real billing schema/evaluator and D241 paid/unpaid fixture — blocks entitled/unsubscribed acceptance and first-profile performance.
- `O-S7-02-02` (T07.03): short-link provisioning and next-click redirect target switching — blocks required `short_links` confirmation in production.
- `O-S7-02-03` (T07.05): qualified destination-safety provider and per-hop evidence — blocks production external-web destination publication.
- `O-S7-02-04` (T07.01/T07.11): public route, deploy-versioned cache keys, source/UTM normalization, five-minute verification bound and Cloudflare HIT/MISS proof — blocks deployed public-path and cache evidence.
- `O-S7-02-05` (T07.09/T07.10): real share-image and sitemap executors — blocks async side-effect acceptance beyond fail-closed retry/alert wiring.
- `O-S7-02-06` (T08.09): creator Publish/Republish/Unpublish UI and two-account D241 flow.
- `O-S7-02-07` (T07.06/T07.11): suspension/lock owners must route through the same result-aware purge path.
- `O-S7-02-08`: missing `docs/canvas/SEO_and_sharing_1x.png` visual-review export.
- Gate evidence: `.scratch/spec-7-public-pages-and-links/verify-attempt-8.log`, `.scratch/spec-7-public-pages-and-links/mutation-security.log`, `.scratch/spec-7-public-pages-and-links/mutation-config.log`, `.scratch/spec-7-public-pages-and-links/ben-main-verification-af0f84b.log`.
- **Status (superseded by the 2026-12-25 addendum below):** the implementation slice was present but T07.02 was not accepted at the time of the first report.

### Addendum: T07.02 integration acceptance closure (2026-12-25)

This addendum supersedes the gaps recorded above in sections 4, 10 and 11 after integrating T07.02 on `spec7/integration` (`7caf293`), reconciling T07.01/T07.03, executing the real-Postgres acceptance suite locally and adding independent automatic advancement. Status: **closed** for the implementation slice; the listed release/dependency evidence remains explicitly open.

#### A1. Additional delivered behavior and entry points

- `apps/api/src/publish/ports.ts`: added `PublicationSchedulerPort { schedule({ userId, pageId, dueAt }) }`; `apps/api/src/publish/service.ts`: added `advanceOwnedPublication` and `ensurePublicationAdvanceScheduled` so publishes, retries, reads and delayed job events all schedule bounded follow-ups. Retry due times align to slices of the active attempt derived from `limits.publish.automaticBudgetSeconds` divided by `limits.ops.jobs.retries + 1` (15 s) and never pass `attemptDeadlineAt`; no literal threshold, polling cron or database sweep was added (D13).
- `apps/api/src/jobs/functions.ts`, `apps/api/src/jobs/ports.ts`: registered `splashh-advance-publication` on the delayed `publication/advance.requested` event with IDs-only data `{ userId, pageId }` (due time in `ts`, D119) and wired the `advancePublication` runner through `createJobPorts`. The exact `function_count` handshake is now **12** (six functions plus their SDK `onFailure` handlers; D146). `apps/api/src/index.ts` wires `publicationScheduler` through `inngest.send` with deterministic event ids per page and due time, and passes `advanceOwnedPublication` to the job ports. `apps/api/src/rpc/context.ts`, `src/rpc/publish-handlers.ts` and `src/server.ts` pass the scheduler port to the publish service.
- Inngest `advancePublication` retries incomplete required steps inside the budget, expires an attempt at/after its deadline, promotes and runs queued revisions (including chains), drains queued work after a terminal attempt and re-arms only while a publishing row remains. Neither a `pages.publication` read, manual `pages.retryPublish` nor a new `pages.publish` is required for B to recover/exhaust and for queued C to take control.
- Docs updated for every touched area: `apps/api/README.md`, `apps/api/AGENTS.md`, `apps/api/GLOSSARY.md`, `docs/ARCHITECTURE.md` §6.5 and `.scratch/stack-reconciliation/decisions_H.md` (new "T07.02 autonomous publication advancement" section, `O-S7-02-04` corrected for T07.01's shipped public route and T07.03's stale note corrected). No new runtime dependency was introduced.

#### A2. Context read, starting SHA and baseline

- Worktree `C:\Users\kunal\AppData\Local\Temp\opencode\splashh-t0702-accept` on branch `spec7/t0702-accept` branched from `spec7/integration` at `7caf293`; deps installed with `pnpm install --offline --frozen-lockfile`. Main checkout's uncommitted T07.05 work was left untouched.
- Portable PostgreSQL 18 (`127.0.0.1:55432`, `app`/`app`, `t0702_test`) supplied `TEST_DATABASE_URL=postgres://app:app@127.0.0.1:55432/t0702_test` for real-Postgres execution.
- Upstream state on integration: T07.01 public route (`d48b85b`/`7caf293`) and T07.03 real `ShortLinkProvisioner` (`67c8893`) are present, resolving `O-S7-02-02` for provisioning; T13.01 billing, T07.05 destination provider, T07.09/T07.10 executors, T08.09 publish UI and suspension/lock owners remain absent.

#### A3. Behaviors tested and real seams

- **Real Postgres 18 + Fastify + Clerk `apps/api/tests/publish.db.test.ts`: 1 file / 10 tests passed** (`C:\Users\kunal\AppData\Local\Temp\opencode\t0702-publish-db-7.log`). The eight original acceptance tests were fixed to the real Clerk `verifyRequest` auth hook, `upsertClerkUser` seeding, camelCase oRPC paths and exact enum step order; two new autonomous-advancement tests capture the scheduled `advancePublication` callback and invoke the real job port with no publication read, retry or new publish:
  1. B's first purge fails recoverably, C queues, one delayed follow-up advances B to `published` and starts/finishes C; both revisions publish in order with `page_published` emitted twice and no pending follow-up.
  2. Four purge failures exhaust B's 60-second budget; repeated scheduled follow-ups expire B (`automatic_budget_exhausted`), promote C and publish C within the same budget, with C's publication active and one `page_published` event.
- **Targeted unit suite (`apps/api/tests/jobs/{functions,ports,handshake.integration}.test.ts`, `apps/api/tests/publish/{canonical,destinations}.test.ts`, `apps/api/tests/cache/purge.test.ts`, `apps/api/tests/media/access.test.ts`): 7 files / 45 tests passed** (`C:\Users\kunal\AppData\Local\Temp\opencode\t0702-targeted-unit.log`), including the exact six-function registry and `function_count` 12 handshake and `advancePublication` job-port id/clock passing.
- Full `pnpm test:db` was not run because unrelated pre-existing Better Auth suites in that project are stale against Clerk; the targeted real-Postgres acceptance suite proves the T07.02 seams.

#### A4. Untested behavior with reasons

- D241 real paid/unpaid billing fixture remains unexecutable until T13.01 ships (`O-S7-02-01`); the DB suite injects an entitlement port double and production Publish fails closed with `FORBIDDEN`/`entitlement.unavailable`.
- Production destination safety (`O-S7-02-03`), share-image/sitemap executors (`O-S7-02-05`), T08.09 Publish/Republish/Unpublish UI (`O-S7-02-06`), suspension/lock owners (`O-S7-02-07`) and deployed Cloudflare cache/redirect/device evidence (`O-S7-02-04`) remain unavailable locally and open.
- Inngest Cloud/dev-server delayed delivery was not exercised end-to-end: the delayed scheduler and runner are proved through the injected port and real job port against Postgres, while Inngest's own event transport is tested by the exact handshake integration test.

#### A5. Assumptions and recorded decisions

- Retry slices are derived from approved config instead of inventing a product threshold: `limits.publish.automaticBudgetSeconds / (limits.ops.jobs.retries + 1)`, aligned to `attemptStartedAt` and capped at `attemptDeadlineAt`. Recorded in `.scratch/stack-reconciliation/decisions_H.md` as "T07.02 autonomous publication advancement (2026-12-25)".
- Delayed events carry only `{ userId, pageId }` with due time in `ts`; deterministic event ids deduplicate repeat scheduling in the same slice. No short cron, DB polling or in-memory timer (D13, D119, D146).

#### A6. Third-party fakes and limits

- Only upstream providers unavailable on integration are injected port doubles in `apps/api/tests/publish.db.test.ts` (entitlement, destination safety, cache/purge, asset readiness, async executors, scheduler). Every row, lock, fence and transaction runs against real PostgreSQL. Production continues to fail closed for omitted ports; no fake endpoint or stub was added.

#### A7. Mutation scores, survivors and disables

- Prior `pnpm mutation:config` **100.00%** and `pnpm mutation:security` **90.03%** remain valid for this slice (no source changes in `@saas/config`, `@saas/security`, `@saas/auth` or `@saas/errors` in the addendum; T07.01's reconciled integration run measured `mutation:security` 90.39%). `apps/api/src/publish` and `apps/api/src/jobs` are outside the Stryker scopes; no Stryker disables were added.

#### A8. Exact commands and outcomes

- `pnpm exec vitest run --project database apps/api/tests/publish.db.test.ts` with `TEST_DATABASE_URL=postgres://app:app@127.0.0.1:55432/t0702_test` → **1 file / 10 tests passed** (`t0702-publish-db-7.log`).
- Targeted unit suites listed in A3 → **7 files / 45 tests passed** (`t0702-targeted-unit.log`).
- First full `pnpm verify` (`t0702-verify-2.log`): 12 stages passed (`format:check`, `syncpack:lint`, `peers check`, `typecheck` 14/14, `lint`, `lint:urls`, `lint:structural`, `lint:boundaries` 724 modules, `lint:duplication` 0 clones, `knip`, `test` 173 files / 2247 tests, `build` 3/3 apps); `test:e2e` had **two 30-second runner timeouts** at `e2e/editor.spec.ts:587` (T06.03 keyboard, desktop + mobile; 391 passed, 10 skipped), matching the pre-existing baseline desktop timeout in an untouched spec.
- Under D63, one re-run was permitted for that proven runner timeout (not a red assertion): `pnpm verify` (`t0702-verify-3.log`) → **all 13 stages passed**, including `test:e2e` **393 passed, 10 skipped (5.4m)** and 2247 unit tests.

#### A9. Standards/spec review findings and resolutions

- Fixed `oxlint` `max-lines-per-function` in `publishPage` by extracting `resolveSubmittedPublication` and switched the scheduler test helper to `toSorted()`.
- Verified D13 (no polling/short cron), D119 (IDs-only payload), D146 (exact `function_count` 12 including `onFailure`), root package imports, config-derived thresholds and owner-scoped database queries.

#### A10. Approved deviations

- None approved. The release acceptance items that depend on absent upstream tickets remain explicitly unchecked and listed below.

#### A11. Open release dependencies and evidence links

- `O-S7-02-01` (T13.01): real billing schema/evaluator and D241 paid/unpaid fixture.
- `O-S7-02-02`: **resolved for provisioning by T07.03** (`ShortLinkProvisioner` wired in `apps/api/src/index.ts`); deployed next-click evidence remains under `O-S7-02-04`.
- `O-S7-02-03` (T07.05): qualified destination-safety provider and per-hop evidence.
- `O-S7-02-04` (T07.01/T07.03/T07.11): public route shipped; deployed HIT/MISS, t0/t0+4m/t0+5m, warmed-cache next-click switching, purge-outage and real-device/LCP evidence remain open.
- `O-S7-02-05` (T07.09/T07.10): real share-image and sitemap executors.
- `O-S7-02-06` (T08.09): creator Publish/Republish/Unpublish UI and two-account D241 flow.
- `O-S7-02-07` (T07.06/T07.11): suspension/lock owners must route through the same result-aware purge path.
- `O-S7-02-08`: missing `docs/canvas/SEO_and_sharing_1x.png`.
- Evidence: `C:\Users\kunal\AppData\Local\Temp\opencode\t0702-publish-db-7.log`, `t0702-targeted-unit.log`, `t0702-verify-2.log`, `t0702-verify-3.log`; prior run logs under `.scratch/spec-7-public-pages-and-links/`.
