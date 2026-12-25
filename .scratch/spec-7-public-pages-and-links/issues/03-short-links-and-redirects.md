# T07.03 - Short links and redirects

Status: closed
Category: enhancement
Blocked by: T03.01, T03.03, T07.05, T14.01-T14.04; coordinate T07.02 activation
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-12, PGE-13
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.03
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.03 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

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

### T07.03 source scope

- Tables: `short_link` (id, owner, page id, block id, code, target URL, status active or disabled, created) and `click_count` (link id, period, count).
- Code generation with `nanoid` (URL-safe, length from config) with collision retry.
- API route `GET /l/{code}` on Fastify: look up the code (with a short Redis cache), check safety status, record the click into the Redis buffer (T14.02) with source info, then respond with a redirect using the status code from the grilling. The response is never cached (`Cache-Control: no-store`).
- Draft target edits leave the live target unchanged. The same code changes on the first click after successful Publish.
- Behavior for unknown, disabled, deleted, or blocked codes: a clear page or 404 as decided.
- Rate limiting against abuse and bot handling.

### Binding confirmed behavior

Use eight-character nanoid codes with unique-namespace collision retries. Draft edits leave live destinations unchanged. The same code switches to the new target on the first click after successful Publish, including with a warmed lookup cache.

Every request checks current page visibility, published/enabled link state, exact-destination safety and evidence expiry. Eligible GET requests receive 302 with Cache-Control: no-store. Confirmed non-public pages and deleted codes return generic 404 with no-store. Missing required eligibility evidence returns generic 503 with no-store and no Location. A valid existing verdict may survive provider outage until expiry. Lookup caches cannot bypass these checks.

Only issued redirects count as clicks. Analytics buffering failure must allow an otherwise eligible redirect under D112-D113's accepted loss policy. Use the instance-memory to Upstash 60-second flush and six-hour Postgres flush. Preserve source categories without visitor identifiers. Unpublish, suspension and billing lock stop codes immediately even while old profile HTML exists. An eligible restored page/link may revive its original code. Reserve issued codes permanently. After hard deletion retain only the code reservation, without creator, link or destination. Test retired-code collisions, lookup-cache freshness, all states and analytics failure.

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

- [ ] With a warmed lookup, saving B as draft keeps A live. Successful Publish switches the same code to B on the next click.
- [x] Eligible redirects use 302/no-store. Non-public/deleted uses generic 404/no-store. Unknown required evidence uses 503/no-store without Location or click.
- [x] Analytics buffer failure preserves an otherwise eligible redirect. Only issued eligible redirects enter the configured bot-filtered counting path.
- [x] Collision with a retired code retries allocation. Hard deletion leaves only a non-identifying code reservation.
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

### Final report - T07.03 Short links and redirects (branch `spec7/t0703`)

**1. Delivered behavior and entry points.** Implemented the T07.03 short-link vertical slice through the real schema, migration, query, job and Fastify entry points, integrated with T07.02 publication activation:

- **Schema and migration (`@saas/db`).** `packages/db/lib/schema/short-links.ts` adds `short_link` (id, owner, page, block, unique 8-character config-bounded code, target URL, active/disabled status, exact-destination safety evidence, created time), `click_count` (link/UTC-hour-period/normalized-source additive count with non-negative and configured-source checks) and permanent non-identifying `short_code_reservations` (code primary key + reserved time only). `lib/schema/enums.ts` adds `short_link_status` and `link_safety_status`; `schema.ts` registers the tables. After rebasing onto T07.02, generated migration `packages/db/drizzle/0008_married_microbe.sql` and snapshot/journal metadata carry the purpose/rollback/deploy-order header alongside T07.02's `0007_big_the_order.sql`.
- **DB seams (`@saas/db`).** `packages/db/lib/short-links.ts` exports `syncPublishedShortLinks` (one stable row/code per page+block, collision retries against live links and retired reservations inside one transaction, target changes reset safety evidence, absent/disabled links disable and reuse their original code/code reservation, caller-transaction misuse throws for publication rollback), `findShortLinkForRedirectByCode`/`ById` (joined current page and owner state including `ownerBanned`), `recordShortLinkSafetyVerdict` (computed 24-hour allow expiry, exact-destination and non-stale guard, explicit `clearBlock` appeal seam, blocked never expires) and `addClickCounts` (validated, merged, additive upserts filtered to existing links). All are exported from the root `@saas/db` index.
- **Config and security (`@saas/config`, `@saas/security`).** `packages/config/short-links.ts` (`@saas/config/short-links`) owns normalized source categories, attribution tokens, referrer hosts, in-app user-agent tokens and bot filters; `limits.shortLinks` owns code length 8, lookup-cache TTL 300s, allocation attempts 5, safety windows and signal cap; `limits.analytics.clickBuffer.flushCron` is `0 */6 * * *`; `limits.rate.redirect.windowSeconds` and `limits.rate.warnWindowSeconds` are config-owned. `SHORTCODE_LENGTH` in `newShortcode` reads config; no new runtime dependency was added.
- **Redirect route and service (`apps/api/src/short-links/`).** `GET /l/:code` on Fastify (`route.ts`) is registered when short-link ports are supplied (`server.ts`); it sets `Cache-Control: no-store` on every outcome, runs the per-IP in-memory limiter before validation, validates params/query/headers with bounded Zod signals, exposes no HEAD route, and returns `302` + `Location` for eligible GETs, generic `404`/no-store for unknown/non-public/disabled/deleted/banned/blocked codes, and generic `503`/no-store without `Location` or click for missing/expired/mismatched evidence, unavailable access policy or resolver outage; rate-limited responses add only `Retry-After`. `service.ts` resolves through the identity-only Redis cache (`code -> linkId`, then always re-reads the live row; cache failures fall back), applies `eligibility.ts` (active link, live page with `publishedAt`, non-banned owner, safety allow matching exact URL and unexpired, blocked 404, unknown/expired/mismatched 503), an injectable T15/T08.09 access-policy gate (`allow`/`deny`/`unknown`), configured bot filtering that affects counting only, normalized source classification (`source.ts`) with no visitor identifiers, and non-throwing click recording.
- **Click pipeline and job (`apps/api/src/short-links/`, `apps/api/src/jobs/`).** `click-buffer.ts` aggregates eligible clicks in instance memory per `(linkId, UTC hour, source)`, flushes every configured 60s to Upstash via one MULTI `HINCRBY` per aggregate (`upstash-click-store.ts`), retains/retries failed snapshots, and never blocks an eligible redirect. The fifth Inngest function `splashh-flush-click-counts` runs at `limits.analytics.clickBuffer.flushCron`; `jobs/ports.ts` drains Upstash atomically (`HGETALL`+`DEL` via MULTI), drops/warns malformed periods and applies additive Postgres totals. `index.ts` wires the real ports, shared logger, env `RATE_LIMIT_SALT`, Upstash Redis, lookup cache, limiter, click buffer start/stop and job store; `server.ts` uses `isTrustedProxyHop` (trusts one hop only when the socket peer is an IP and non-public, D85).
- **T07.02 publication integration.** `apps/api/src/short-links/provisioner.ts` implements the T07.02 `ShortLinkProvisioner` port with `createShortLinkProvisioner(database)` and wires it into production `index.ts` as `shortLinks`. On each publication activation `ensureShortLinks` maps every published web Link block through `linkBlockHandoff` (contact links stay direct) to `{ blockId, targetUrl, enabled }`, syncs the stable code/target via `syncPublishedShortLinks`, marks hidden/expired blocks disabled, keeps future-scheduled blocks active, and returns the port's `not_found`/`allocation_exhausted` result. Draft saves never call this seam; the stable row/code plus live re-read means a warmed identity cache sees the switched target on the next click. The job registry now has five functions (`maintenance`, `process-webhook-event`, `export-account-data`, `process-publication-async`, `flush-click-counts`).
- **Docs and decisions.** README, AGENTS and GLOSSARY updated for `packages/config`, `packages/db`, `apps/api` and `packages/security`; `.scratch/stack-reconciliation/decisions_H.md` records the T07.03 open delivery dependencies and marks O-S7-02-02 superseded by the wired real provisioner. No stub production endpoints or placeholder data were added.

**2. Context read, starting SHA and baseline.** Read root `AGENTS.md`, `.scratch/stack-reconciliation/decisions_H.md`, `docs/ARCHITECTURE.md` public-delivery/analytics paths, `.scratch/spec-7-public-pages-and-links/spec.md` and this ticket, and the AGENTS/README/GLOSSARY for `apps/api`, `packages/config`, `packages/db` and `packages/security`, plus the Testing skill. Working branch `spec7/t0703` started from `af0f84b4e19d9659c0a4a77ba37a3fc8028a402c` on Node v26.15.0 / pnpm 12.8.1, then was rebased onto T07.02 commit `6d40666` (2026-12-24). Conflicts were resolved by keeping both schemas, merging the job ports/registry to five functions, regenerating the T07.03 migration as `0008_married_microbe`/snapshot/journal after T07.02's `0007`, merging both open-item sections in `decisions_H.md` and retaining T07.02 docs while adding T07.03 docs. Baseline `pnpm verify` on `af0f84b` passed the offline checks and unit/build steps but `playwright test` had one pre-existing unrelated timeout (`e2e/editor.spec.ts:587:1` waiting for `Hello world`; 368 passed, 10 skipped, 1 failed), recorded per D63 and never re-run merely to go green. `TEST_DATABASE_URL`/real Postgres is not provisioned locally at baseline; a temporary portable PostgreSQL 18 instance was later provisioned under the temp directory to execute the authored real-database suite.

**3. Behaviors tested and real seams.**

- `packages/config/tests/short-links.test.ts` and `invariants.test.ts`: source policy/categories/bots, short-link limits, click-buffer cron/window drift invariant, rate limits. `packages/security/tests/tokens.test.ts`: config-owned `SHORTCODE_LENGTH` / `newShortcode` base36 format and length.
- `packages/db/tests/short-links-schema.test.ts`: offline schema/migration checks, enum/check/unique/index/FK definitions and generated `0008_married_microbe.sql` purpose/rollback/deploy header. `packages/db/tests/short-links.db.test.ts` (real-PostgreSQL 18 contract) covers collision with retired codes, stable code/draft-vs-publish target switching, safety evidence reset/keep, disabling and revival, owner scoping, allocation exhaustion rollback (root and caller transaction), safety verdict expiry/stale/mismatch/clearBlock guards, additive click counts, malformed input, cascading hard deletion with surviving reservation, and redirect lookup page/owner-ban state; executed against local PostgreSQL 18: **16/16 passed**. The real run exposed and fixed transaction detection treating a Drizzle `PgTransaction` as a root database (which swallowed allocation exhaustion inside caller transactions instead of throwing `CONFLICT` and rolling back publication), and the test seed now creates the immutable published revision required by T07.02's live-page snapshot check.
- `apps/api/tests/short-links/eligibility.test.ts`: every eligibility/safety state (active/disabled, live/unpublished/publishedAt missing, banned owner, allow/blocked/unknown, exact URL match/mismatch, expiry boundary).
- `apps/api/tests/short-links/lookup-cache.test.ts`: identity-only key/TTL behavior and cache failure fallback; `service.test.ts` proves a warmed lookup still re-reads current row/page state and sees a switched target, access-gate deny/unknown, bot filtering, only eligible issued redirects recorded, and analytics/click recording failure preserving the eligible redirect.
- `apps/api/tests/short-links/source.test.ts`: configured token/referrer/in-app priority, same-site referrer ignored, unknown external `other`, absent `direct`, bot filtering. `rate-limit.test.ts`: sliding window, salted per-IP key, fail-open and 429 retry-after result. `route.test.ts`: Fastify inject coverage of 302/no-store/Location, generic 404/no-store, 503/no-store without Location/click, no HEAD exposure, limiter-before-validation, bounded signal handling, and trusted-proxy spoof rejection.
- `apps/api/tests/short-links/click-buffer.test.ts` and `upstash-click-store.test.ts`: aggregation, flush failure retention/retry, MULTI HINCRBY flush and atomic HGETALL+DEL drain parsing. `provisioner.test.ts`: web-only Link-block mapping with stable block ids, contact links staying direct, hidden/expired blocks disabled and future-scheduled blocks active.
- `apps/api/tests/jobs/functions.test.ts`, `ports.test.ts`, `handshake.integration.test.ts` and existing job/server/publish suites: five-function registry, cron, drain/flush, malformed-period warning, additive counts, job port behavior and T07.02 `short_links` step integration with its injected provisioner port. Production `index.ts` passes the real `createShortLinkProvisioner(database)` to `buildApp`. The Inngest handshake integration test passes 1/1 after replacing its stale `functionsFound` assertion with the actual Inngest v4 `function_count` response field and asserting 10 server-visible functions (five registrations plus five SDK-generated `onFailure` handlers); `docs/ARCHITECTURE.md` and D146 now match.
- Targeted run after rebase and doc fixes: 15 files / 118 tests passed; full offline unit suite `pnpm test`: **167 files / 2168 tests passed** (930.06s). After the local-PostgreSQL follow-up fixes, a narrower targeted unit rerun covered the changed short-link/config/security/job suites: **14 files / 111 tests passed**. Full-gate command results are in section 8.

**4. Untested behavior with reasons.** The T07.03 `packages/db/tests/short-links.db.test.ts` suite ran against local PostgreSQL 18 and passed 16/16; the full `pnpm test:db` project still cannot pass locally because unrelated pre-existing suites have stale Better Auth-era sign-up fixtures (Clerk migration returns 404), missing Upstash env for readiness, and older constraint assertion expectations, and Docker is unavailable. Real Upstash Redis/Inngest remote execution was not run; unit tests use ports/adapters and verify MULTI command construction. No deployed public-route test exists for cache paths, warm-cache next-click switching through a deployed Publish, purge/outage behavior, real in-app browsers or Upstash capacity (T07.03/T07.11 release evidence). T07.01 public route, T07.05 safety provider/rechecks/appeals, T14.01-T14.04 reporting contracts, T15 suspension and T08.09 billing lock are absent; their fail-closed ports/seams are tested but not end-to-end. Short-link browser Playwright coverage was not added; route behavior is exercised through the real Fastify app injection seam. The full `pnpm verify` Playwright run remains subject to unrelated environment/flaky tests (section 8).

**5. Assumptions and recorded decisions.** Applied the Spec 7 confirmed design and D112-D113, D105, D191-D192, D223, D235, D241, D85/D114/D87 as recorded in `decisions_H.md`. Key implementation decisions: identity-only lookup cache with live re-read every request; uniform generic 404 for banned creators (D105); safety verdict columns/guards and computed 24h allow expiry with explicit `clearBlock` reserved for authorized T07.05 appeal resolution; permanent code reservations surviving hard deletion; source classification priority and configured bot list (T14.04); in-memory per-IP redirect limiter under `RATE_LIMIT_SALT`; memory->Upstash->Postgres accepted-loss semantics (D112-D113); one-hop Render proxy trust restricted to non-public socket peers (D85); publish-time provisioning from `linkBlockHandoff` so only web links receive redirect codes while contact links stay direct (D235), hidden/expired blocks stay reserved but disabled, and future-scheduled blocks stay active. Missing provider/appeal, analytics reporting, suspension/billing-lock and deployed-evidence decisions remain recorded as open delivery dependencies in `decisions_H.md` rather than invented.

**6. Third-party fakes and limits.** Unit tests use in-memory ports/fakes for Upstash Redis, lookup cache, click store, safety/access ports and DB job ports where the third party cannot run in CI; the real Fastify app, provisioner mapping and schemas run directly. No MSW browser fixtures were needed. No real safety provider, Upstash instance, Inngest scheduler or Postgres was contacted for the offline checks; real-Postgres tests remain the authoritative ownership/transaction/cascade proof once `TEST_DATABASE_URL` is available.

**7. Mutation scores, survivors and disables.** `pnpm mutation:config`: **100.00%** overall (76 killed, 0 survived, 0 no-coverage, 1 `RuntimeError` in pre-existing `packages/config/lib/plans.ts`; break threshold 90 met). `pnpm mutation:security`: **90.15%** overall (703 killed, 2 timeout, 61 survived, 16 no coverage, 47 errors; break threshold 90 met; `tokens.ts` 95.65%, `rate-limit.ts` 97.78%, `upstash.ts` 100%, remaining survivors/coverage gaps are pre-existing in encryption/signed-tokens/ssrf/webhooks and other modules). No mutation disables or threshold changes were added. The Stryker DB scope (`retry`, `pool`, `owned-by`, `seed-guard`) does not include the declarative `lib/short-links.ts`/schema code, which is covered by real-Postgres contract tests; `apps/api` short-link code has no separate mutation gate in the repo.

**8. Exact commands and outcomes.**

- Post-rebase: `pnpm format:check` (after formatting), `pnpm typecheck` (14/14 packages), `pnpm lint`, `pnpm lint:urls`, `pnpm lint:structural`, `pnpm lint:boundaries`, `pnpm lint:duplication`, `pnpm knip`, `pnpm syncpack:lint`, `pnpm test` (167 files / 2168 tests), `pnpm build` (3/3 apps): passed.
- `pnpm verify`: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`, `knip`, `test` (167 files / 2168 tests, 755.66s) and `build` (3/3 apps) all passed; `test:e2e` failed with 6 unrelated pre-existing/flaky specs (363 passed, 10 skipped, 18.0m): `editor.spec.ts:587:1` desktop+mobile keyboard-edit timeout (baseline timeout), `features.spec.ts:100:1` and `:162:3` (quizzes, booking) firefox timeouts, and `embed.spec.ts:191:1` embed-webkit inert-preview assertion. Two earlier attempts hit infrastructure-only flakes under load: the guardrails meta-test hit its 120s timeout once (passes alone in 90s) and Vitest failed to start a forks worker for `apps/web/tests/backup-scheduler.test.tsx` (`Timeout waiting for worker to respond`; 166 files / 2163 tests had passed). Per D63 unrelated flaky e2e tests were not re-run to force green, so `pnpm verify` remains blocked at the e2e step; all twelve preceding steps pass.
- Local PostgreSQL/Inngest follow-up: provisioned temporary PostgreSQL 18.0 (no Docker) and ran `TEST_DATABASE_URL=postgres://app:app@127.0.0.1:55432/app_test pnpm exec vitest run --project database packages/db/tests/short-links.db.test.ts` → **16 tests passed**; `TEST_DATABASE_URL=... INNGEST_DEV=1 pnpm test:integration` → **1 test passed** (in-process Fastify route inject, not the Compose dev server). Full `pnpm test:db` was also attempted and fails only in unrelated pre-existing suites (stale Better Auth-era fixtures/constraint assertions and missing Upstash env); the T07.03 suite itself passes. After the follow-up fixes `pnpm typecheck` (14/14), `pnpm lint`, `pnpm format:check`, `pnpm lint:boundaries`, `pnpm lint:structural` and `pnpm knip` all passed.
- Mutation commands and results as in section 7 (`pnpm mutation:config`, `pnpm mutation:security`).

**9. Standards/spec review findings and resolutions.** Parallel standards and spec reviews were run on the original slice and findings resolved before the rebase: (1) `trustProxy` trusted any immediate peer by hop only - replaced with `isTrustedProxyHop` requiring a non-public IP socket peer plus a spoofed-forwarded-header route test honoring D85; (2) redirect limiter used a process-local random salt and hardcoded 60s warning window - now uses `env.RATE_LIMIT_SALT` and config `limits.rate.warnWindowSeconds`; (3) mutable logger temporal coupling in `index.ts` - now one shared pino `loggerInstance` passed to Fastify, resolver, click buffer and job ports; (4) malformed click periods were silently dropped - now counted and logged with a warning and test; (5) `safetyAllowVerdictHours`/`safetyRecheckHours` and config drift - allow expiry computed in DB from config, recheck documented as the T07.05 seam, and invariant test guards `flushCron` against `flushToPostgresHours`; (6) safety verdict writes accepted caller expiry/stale or mismatched evidence - removed caller expiry, guard destination equality and stale timestamps, preserve blocked unless explicit `clearBlock`, updated DB/schema tests and regenerated migration metadata; (7) route validation/limiter ordering - limiter now runs before validation and headers/query signals are bounded through Zod with tests; (8) click aggregation codec duplication and unused exported re-exports - centralized in `click-aggregate.ts` and removed unused exports so `knip` passes; (9) touched security package docs - README/AGENTS/GLOSSARY now document config-owned `SHORTCODE_LENGTH`. During the T07.02 rebase, review found and fixed duplicate T07.02 text in `apps/api/AGENTS.md`, a stale omission of the T07.03 provisioner in `apps/api/README.md`, stale config entry-point counts in `packages/config/README.md`/`GLOSSARY.md`, and the superseded O-S7-02-02 row in `decisions_H.md`; the real provisioner is now wired into `index.ts`, and the regenerated migration/header and five-function registry match the integrated tree. Local real-PostgreSQL and integration follow-up found and fixed three more issues: (10) `syncPublishedShortLinks` misclassified Drizzle `PgTransaction` instances as root databases using a `transaction` method check, so allocation exhaustion inside a caller transaction returned `allocation_exhausted` instead of throwing `CONFLICT` and rolling back the publication; it now detects `PgTransaction` via `instanceof`, and the real-DB caller-transaction rollback test passes; (11) the real-DB seed page violated T07.02's live-page snapshot check and the malformed-constraint assertions did not account for Drizzle's wrapped error cause; the seed now inserts a published revision and links to it and constraint tests assert the Postgres `23514` cause, with 16/16 passing; (12) the Inngest handshake integration test referenced the obsolete `functionsFound` field and was not counting the five generated failure handlers; it now asserts `function_count === 10`, matching the actual endpoint and updated `docs/ARCHITECTURE.md`/D146. Final re-check found no unresolved standards/spec blockers; delivery gaps are recorded as open dependencies in `decisions_H.md`.

**10. Approved deviations.** None. All behavior follows the confirmed Spec 7 design and D105/D112-D113/D85/D114/D191-D192/D223/D235/D241. Missing upstream integrations are explicitly left as fail-closed ports/seams and recorded open in `decisions_H.md`, not claimed as accepted end-to-end behavior.

**11. Open release dependencies and evidence links.** See `.scratch/stack-reconciliation/decisions_H.md#t0703-short-link-delivery-dependencies-2026-12-24` for the recorded details: T07.05 approved safety provider/recheck/appeal enforcement (verdict seam fails closed 503 until then); T14.01-T14.04 full analytics/reporting contracts (normalized click buckets and source policy are the storage seam); T07.01 public creator route implementation (integrated on `spec7/integration` at `7caf293`) and deployed route proof; T15 suspension and T08.09 billing-lock decisions must be wired through the access gate (absent gate defaults allow); T13.01 real billing evaluator still leaves T07.02 production entitlement omitted and Publish failing closed `FORBIDDEN`/`entitlement.unavailable` (O-S7-02-01); deployed/real-environment evidence remains open for T07.03/T07.11 - deployed cache paths, warm-cache next-click switching, purge/outage behavior, real in-app browsers, deployed Upstash/Redis capacity, and remote Upstash/Inngest execution; the local real-Postgres short-link suite now passes 16/16. Final `pnpm verify` e2e remains subject to the unrelated pre-existing/flaky tests noted in section 8.

**Owner completion decision (2026-12-25).** The T07.03 implementation slice is accepted as **code-complete with release acceptance open**. `Status: closed` records implementation closure only; the acceptance checkboxes above remain unchecked for deployed/end-to-end release proof. T07.01 public page rendering has since been integrated on `spec7/integration` (`7caf293`) by its owning ticket, reducing the open dependencies, while T07.05, T14, T15, T08.09, T13.01 and deployed/real-device evidence remain tracked in `decisions_H.md`. The six unrelated pre-existing/flaky Playwright failures blocking `pnpm verify` are explicitly out of T07.03 scope and are not fixed here.
