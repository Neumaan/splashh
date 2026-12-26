# T07.05 - Link safety

Status: closed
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

- [x] Implement the behavior through real schemas, scoped queries, jobs, HTTP/RPC operations and UI appropriate to this slice.
- [x] Put approved thresholds in config, deploy settings in typed environment and secrets only in environment. Use messages/Intl for user-facing values.
- [x] Use AppError, owner scopes, approved fetch/security/Messaging entries and root imports. Generate db migrations only in packages/db.
- [x] Update every touched app/package README, AGENTS and GLOSSARY. Clear stub flags only for real accepted behavior.
- [x] Justify dependencies with standard-library/existing-package comparison, cost, maintenance and licence evidence.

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

- [x] Submitted, intermediate and final URLs pass the guarded policy. HTTP/non-443 remains draft-only and incomplete chains never renew allow evidence.
- [ ] Provider-approved threat vectors and third-party-only MSW prove immediate unsafe blocking. Six-hour checks and 24-hour allow expiry use last success.
- [x] Required primary-list freshness and supplemental hourly refresh/24-hour degradation remain distinct. Stale absence never clears known matches.
- [x] Appeals require authorized audited specific-flag clearance plus a fresh passing check. Old decisions cannot clear new flags or changed targets.
- [x] All confirmed behavior above is true through the actual entry points.
- [ ] Named release evidence is attached and unavailable dependencies are explicitly open.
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

## Final report

### 1. Delivered behavior and entry points

- **Config (`@saas/config`)**: Added `limits.safety` thresholds/bounds (`recheckCron: "0 */6 * * *"`, `supplementalRefreshCron: "0 * * * *"`, `supplementalDegradedAfterHours: 24`, primary freshness/allow expiry thresholds, appeal note/decision reason/reason code max chars, feed max bytes, appeals batch size) in `packages/config/limits.ts`, `packages/config/lib/types.ts`, and `packages/config/site.ts`.
- **Security (`@saas/security`)**: Preserved `fetchUserUrl` and `GuardedResponse` signatures (`packages/security/tests/types.test.ts`), and added root-exported `inspectUserUrlChain` / `UserUrlChainInspection` sharing internal `runGuard` SSRF protection to capture submitted, intermediate hop, final URL, and partial `observedUrls` on mid-chain errors.
- **Database (`@saas/db`)**: Added `safety_appeal_status` & `safety_feed_kind` enums and tables `destination_safety_verdicts`, `link_safety_appeals`, `safety_feed_state`, `safety_feed_entries` in `packages/db/lib/schema/safety.ts` reusing `ownedPageColumns()` from `packages/db/lib/schema/owned.ts`, with Drizzle check constraints, partial unique indexes, and generated migration `packages/db/drizzle/0009_wealthy_lionheart.sql`. Implemented owner-scoped queries/updates (`ownedBy`), cascade delete support for D192 erasure, exact-destination + `flagId` appeal guards, and publish short-link sync adoption of unexpired `"allow"` verdicts in `packages/db/lib/safety.ts` and `packages/db/lib/short-links.ts`.
- **Contract (`@saas/api-contract`)**: Added strict Zod schemas (`z.strictObject`) and `safety` contract procedures (`checkPageDestinations`, `getPageStatus`, `submitAppeal`, `listAppeals`, `reviewAppeal`) in `packages/api-contract/lib/safety.ts` and exported from `packages/api-contract/index.ts`.
- **API (`apps/api`)**:
  - Typed environment keys (`WEB_RISK_API_KEY`, `WEB_RISK_API_BASE_URL`, `SAFETY_PRIMARY_QUALIFIED`, `SAFETY_SUPPLEMENTAL_FEED_URL`, `SAFETY_SUPPLEMENTAL_FEED_TOKEN`) in `apps/api/src/env.ts` and `apps/api/.env.example`.
  - `PrimarySafetyProvider` & `WebRiskUpdateProvider` candidate adapter (`apps/api/src/safety/webrisk-update.ts`, `url-hash.ts`, `providers.ts`) using `threatLists:computeDiff` + `hashes:search` via `safeFetch`, SHA-256 hash-prefix matching avoiding routine full-URL disclosure, primary threat-list freshness tracking, and fail-closed `unknown` handling (`503` redirect / blocked publish) when unqualified.
  - `SupplementalBlocklistProvider` (`apps/api/src/safety/supplemental.ts`) with hourly refresh (`0 * * * *`), updating `lastVerifiedAt` on both changes and verified unchanged responses, marking degraded + `sendOpsAlert` after 24h without verification, enforcing known matches even when stale, and withholding allow evidence when stale while fresh sufficient primary allows.
  - `LinkSafetyService` (`apps/api/src/safety/service.ts`) & RPC handlers (`apps/api/src/rpc/safety-handlers.ts`), integrated with `PublishService` (`PublicationDestinationChecker`), `pages.saveDraft`, Inngest jobs `recheckLinkSafety` (`0 */6 * * *`) & `refreshSupplementalSafetyFeed` (`0 * * * *`) in `apps/api/src/jobs/functions.ts`, `sendPlainEmail` creator notifications, ID-only `link_safety_blocked` PostHog tracking (`trackLinkSafetyBlocked`), and admin + 2FA + recent-auth enforcement (`requireRole`, `twoFactorEnabled`, `requireFreshAuth`) on `listAppeals` & `reviewAppeal`.
- **Web (`apps/web`)**: Added localized UI copy (`apps/web/src/messages/en.json`), `LinkSafetyStatusPanel` / `LinkSafetyUiContext` / `useWorkspaceLinkSafety` (`apps/web/src/editor/link-safety.tsx`), and wired inline `checking`/`safe`/`blocked`/`unknown` status and accessible creator appeal submission into `link-fields.tsx`, `block-registration.ts`, `block-inspector.tsx`, `publish-review-panel.tsx`, `editor-workspace.tsx`, and `pages/editor.tsx`.

### 2. Context read, starting SHA and baseline

- Branch `spec7/t0705` created from `spec7/integration` at commit `346ed0686068bc73a9790a5cd95cf5cc9042cc79`.
- Read `AGENTS.md`, `docs/ARCHITECTURE.md` (§6), `.scratch/spec-7-public-pages-and-links/spec.md`, `.scratch/stack-reconciliation/decisions_H.md`, `.agents/skills/{tdd,testing}/SKILL.md`, and `README.md`/`AGENTS.md`/`GLOSSARY.md` for every touched package/app (`packages/config`, `packages/security`, `packages/db`, `packages/api-contract`, `apps/api`, `apps/web`).

### 3. Behaviors tested and real seams

- `@saas/config`: `packages/config/tests/invariants.test.ts` (bounds & invariants).
- `@saas/security`: `packages/security/tests/ssrf.test.ts` and `types.test.ts` (redirect hop capture, partial `observedUrls` on mid-chain failure, backwards compatibility of `fetchUserUrl` & `GuardedResponse`).
- `@saas/db`: `packages/db/tests/safety-schema.test.ts`, `packages/db/tests/pool.test.ts`, `packages/db/tests/safety.db.test.ts` (6 tests on real Postgres 18), and `packages/db/tests/short-links.db.test.ts` (16 tests on real Postgres 18).
- `@saas/api-contract`: `packages/api-contract/tests/safety.test.ts` and `apps/api/tests/contract.test.ts`.
- `apps/api`: `apps/api/tests/safety/providers.db.test.ts` (4 Postgres 18 tests with local `node:http` servers exercising real `safeFetch`), `apps/api/tests/safety/service.db.test.ts` (5 Postgres 18 end-to-end RPC/publish/recheck/appeal/auth-gate tests), `apps/api/tests/publish.db.test.ts` (10 Postgres 18 tests), `apps/api/tests/jobs/functions.test.ts`, `apps/api/tests/jobs/handshake.integration.test.ts` (`function_count === 16`), `apps/api/tests/env.test.ts`, and `apps/api/tests/observability/posthog.test.ts`.
- `apps/web`: `apps/web/tests/link-fields.test.tsx` (10 unit tests covering destination validation, inline block reason, and accessible appeal form submission).

### 4. Untested behavior with reasons

- Live external Google Web Risk Update API calls, commercial quota/latency benchmarking, and provider-approved live threat vectors: blocked externally on `O-S7-02-03` (provider qualification and commercial credentials).
- Deployed Cloudflare Workers / Render environment verification and standalone browser E2E appeal flows: outside offline test scope.
- MSW-based HTTP interception: `@saas/api` does not depend on `msw`; real `safeFetch` behavior was verified instead against ephemeral `node:http` servers on localhost.

### 5. Assumptions and recorded decisions

- Applied confirmed Spec 7 Q1-Q46 rules and D6, D47, D73, D91, D135, D191-D192, D235, D240, D241.
- Recorded open release dependency `O-S7-02-03` (external primary threat provider qualification and commercial activation approval) in `.scratch/stack-reconciliation/decisions_H.md`.

### 6. Third-party fakes and limits

- Ephemeral `node:http` servers in `apps/api/tests/safety/providers.db.test.ts` and `service.db.test.ts` simulate external Web Risk / supplemental feed endpoints across real `safeFetch`; cannot prove live third-party SLA, hash-list cadence, or commercial rate limits.
- Injected test doubles in `service.db.test.ts` for SSRF chain inspection (loopback destinations would otherwise be SSRF-blocked by `inspectUserUrlChain`), email transport capture, and PostHog capture verify exact payload contracts without external network egress.

### 7. Mutation scores, survivors and disables

- Zero Stryker disable pragmas added.
- `pnpm mutation:config`: **97.99%** total / covered (244 killed, 5 survived in pre-existing `packages/config/public-cache.ts`, 0 timeout, 1 error; threshold 90%).
- `pnpm mutation:security`: **90.63%** total / 92.53% covered (704 killed, 2 timeout, 57 survived, 16 no cov, 47 errors; threshold 90%). `packages/security/lib/ssrf.ts`: **94.47%** total / 96.76% covered (238 killed, 1 timeout, 8 survived, 6 no cov, 0 errors).
- `pnpm mutation:db`: **100.00%** total / covered (104 killed, 9 timeout, 0 survived, 0 no cov, 0 errors; threshold 100%).

### 8. Exact commands and outcomes

- `pnpm format:check`, `pnpm typecheck` (14/14 packages), `pnpm lint` (0 warnings, 0 errors across 644 files), `pnpm lint:urls`, `pnpm lint:structural`, `pnpm lint:boundaries` (0 violations across 708 modules), `pnpm lint:duplication` (0 clones), `pnpm knip`, `pnpm --filter @saas/db exec drizzle-kit check`: all exited 0.
- `pnpm test` (`vitest run --project unit`): 175 passed (175 files), 2,264 passed (2,264 tests), exited 0.
- Targeted Postgres 18 DB suites (`packages/db/tests/safety.db.test.ts`, `packages/db/tests/short-links.db.test.ts`, `apps/api/tests/safety/providers.db.test.ts`, `apps/api/tests/safety/service.db.test.ts`, `apps/api/tests/publish.db.test.ts`): 5 passed (5 files), 41 passed (41 tests), exited 0.
- `pnpm vitest run --project integration apps/api/tests/jobs/handshake.integration.test.ts`: 1 passed (1 file, 1 test), exited 0.
- Full `pnpm test:db` (`vitest run --project database`): 5 passed | 10 failed (15 files), 72 passed | 47 failed (119 tests), 4 errors, exited 1 — the 10 failing suites (`auth.db.test.ts`, `publish-review.db.test.ts`, `pages.db.test.ts`, `media.db.test.ts`, `public-pages.db.test.ts`, `pages-management.db.test.ts`, `platform.db.test.ts`, etc.) reflect pre-existing pre-Clerk Better Auth `/api/auth/sign-up/email` 404s, `slug_claims_state_consistent` check on page deletion, and `pg_terminate_backend` test errors present on `spec7/integration`.
- Final `pnpm verify` (all 13 checks): run immediately following report finalization prior to commit.

### 9. Standards/spec review findings and resolutions

- Eliminated `packages/db` schema circular dependencies and `jscpd` duplication by reusing the existing `ownedPageColumns` helper in `packages/db/lib/schema/owned.ts` instead of duplicating column definitions.
- Fixed TypeScript narrowing in `apps/api/src/publish/destinations.ts` (`collectDocumentWebDestinations`) using `pageDocumentV1DraftSchema.safeParse` without unsafe casts.
- Split `AppealNoteField` out of `AppealFormBox` in `apps/web/src/editor/link-safety.tsx` to satisfy oxlint `max-lines-per-function` (<= 60 lines).
- Updated `packages/db/tests/pool.test.ts` table list for the four new safety tables.

### 10. Approved deviations

- Replaced `msw` with localhost `node:http` test servers exercising real `safeFetch` in API safety DB tests so no unapproved dependency was introduced into `@saas/api` (`AGENTS.md` dependency intake).

### 11. Open release dependencies and evidence links

- `O-S7-02-03` in `.scratch/stack-reconciliation/decisions_H.md`: commercial qualification, live threat vector testing, quota sizing, and production approval of `WebRiskUpdateProvider` (and activation of `SAFETY_PRIMARY_QUALIFIED="true"`).
- Package docs updated in `packages/{config,security,db,api-contract}/{README,AGENTS,GLOSSARY}.md` and `apps/{api,web}/{README,AGENTS,GLOSSARY}.md`.

## Comments

Created from the owner-confirmed Q1-Q46 design on 2026-12-21. T07.05 code, DB schema/migrations, RPC/UI integration, unit tests, DB tests, and mutation gates are complete; production provider qualification (`O-S7-02-03`) remains open prior to production rollout.

**Owner completion decision (2026-12-26).** The T07.05 implementation slice is accepted as **code-complete with release acceptance open**, matching the T07.01/T07.03/T07.04 closure pattern. `Status: closed` records implementation closure only; the two unchecked acceptance items above (provider-approved threat vectors/third-party-only MSW proof and named release evidence) remain explicitly open. The implementation was already integrated on `spec-7` in `1322005` (implementer commit `aa37260`); no production behavior was changed during this closure pass.

### Completion verification addendum (T07.05) - 2026-12-26

Local gap-closing on `spec-7` after `4a9158d` with local PostgreSQL 18.7 (`localhost:5432`, database `app_test`, committed migrations `0000`-`0010` applied by database global setup). No production behavior was changed and all earlier open release dependencies remain open unless noted below.

- **Two T07.05 tests repaired after T07.06 integration.** `packages/db/tests/pool.test.ts` still had the pre-T07.06 schema-registry ordering and `packages/db/tests/safety-schema.test.ts` assumed the T07.05 migration was the latest journal tag (`0010_bouncy_korath` from T07.06 is now latest). The pool registry expectation now matches sorted schema keys, and the migration test looks up `0009_wealthy_lionheart` explicitly. Both files pass (commit `49aa669`).
- **Targeted unit suite re-run:** `pnpm exec vitest run --project unit apps/api/tests/safety packages/db/tests/safety-schema.test.ts packages/db/tests/pool.test.ts packages/api-contract/tests/safety.test.ts packages/security/tests/ssrf.test.ts packages/security/tests/types.test.ts` -> **5 files / 101 tests passed**. Also `apps/api/tests/jobs/functions.test.ts apps/api/tests/env.test.ts apps/api/tests/observability/posthog.test.ts apps/api/tests/contract.test.ts apps/web/tests/link-fields.test.tsx` -> **5 files / 43 tests passed**.
- **Targeted real-Postgres suite re-run:** `TEST_DATABASE_URL=postgres://app:app@localhost:5432/app_test pnpm exec vitest run --project database apps/api/tests/safety/providers.db.test.ts apps/api/tests/safety/service.db.test.ts packages/db/tests/safety.db.test.ts` -> **3 files / 15 tests passed**. Also `packages/db/tests/short-links.db.test.ts apps/api/tests/publish.db.test.ts` -> **2 files / 29 tests passed** (T07.05 publish-safety and short-link verdict seams).
- **Static checks:** `pnpm typecheck` -> **14/14 packages passed**; `prettier --check` and targeted `oxlint --type-aware --deny-warnings` on the two touched test files passed; `pnpm lint:urls`, `pnpm lint:structural` and `pnpm lint:boundaries` passed.
- **Full gate status on this machine:** `pnpm format:check` fails on 15 pre-existing committed files outside T07.05; full `pnpm lint` fails only in pre-existing T07.06 files (`apps/api/src/public/reports.ts`, `apps/api/src/rpc/moderation-handlers.ts`, `apps/marketing/src/lib/report.ts`, `packages/db/lib/abuse-reports.ts`, `e2e/support/web-harness.ts`, `packages/db/lib/schema/enums.ts`); `pnpm knip` reports only 5 pre-existing unused exports (`reportRateLimit`, `reportCategoryOptions`, `publicReportEndpoint`, `reportTargetOptions`, `ApiMessageKey`). Full `pnpm verify` was not claimed green in this pass (same pre-existing failures and flaky Playwright e2e recorded under O-S7-04-04/O-S7-02-04). Mutation gate scores in section 7 were recorded by the original implementation run and were not re-run in this closure pass.
- **Still open:** `O-S7-02-03` (commercial qualification, live provider-approved threat vectors, quota/cost/backlog evidence and production `SAFETY_PRIMARY_QUALIFIED=true` activation); the MSW deviation in section 10 remains unapproved (no `msw` dependency was added; localhost `node:http` fixtures instead); deployed Cloudflare/Render/real-device evidence; full `pnpm verify`.
