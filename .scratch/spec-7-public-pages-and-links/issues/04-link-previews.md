# T07.04 - Link previews

Status: closed
Category: enhancement
Blocked by: T02.05 and T06.11
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-14
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.04
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.04 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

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

### T07.04 source scope

- API `links.preview(url)`, rate limited, using `fetchUserUrl` only (HTTPS, private addresses rejected after DNS resolution and on every redirect, at most 3 redirects, response size cap, timeout).
- Parse with `cheerio`: Open Graph title and image, then `<title>`, then favicon.
- Fetch the preview image through the asset pipeline (T06.11) so it is resized and scanned, or skip it as decided.
- Cache results in Redis for a short time and expose a refresh action.
- Failure fallback: the creator keeps typing the title manually.
- Never render fetched HTML in the dashboard.

### Binding confirmed behavior

Fetch only when a creator commits a valid eligible HTTPS URL through blur, Enter or Save. Typing and pasting alone send no request. Manual Refresh uses the same guarded endpoint. Keep fetched suggestions separate from overrides. Ignore results for an edited-away URL and preserve manual titles/images and existing previews on failure. Images pass through T06.11 or are omitted.

Cache successful metadata for one hour. Manual refresh bypasses that cache subject to one job per minute per creator/destination and 30 jobs per creator per rolling hour. Automatic work has a separate 60-job per creator rolling-hour ceiling. Count dispatched failures. Cache hits and coalesced requests consume no additional outbound-job allowance. Preserve editing/saving and show retry availability at limits. Safety has its own budget.

Honor robots rules for the named fetcher before each page request and redirect hop. Confirmed robots 404/410 means absent. Exclusion, denial, throttling, timeout or server error without fresh permission skips the optional preview. Cache permission for at most one hour, honoring shorter HTTP freshness and existing Age. Successful revalidation can renew permission. Old copies and errors cannot. All robots and page work shares the guarded eight-second deadline, two-MiB budget and three-hop limit. Extend the security package API as needed for guarded per-hop policy. Mandatory safety inspection follows its separate policy.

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

- [ ] Editor typing/paste alone sends zero requests. Commit/refresh uses the real endpoint, and late results/manual overrides remain safe.
- [ ] Guarded real-server fixtures cover private/mixed DNS, hop validation, HTTPS/443, credential refusal, shared time/size/hop budgets and graceful failures.
- [ ] Robots permission applies per hop with one-hour maximum including inherited Age, shorter freshness and successful revalidation. Failure cannot renew old permission.
- [ ] One-hour metadata cache and separate manual/automatic rolling quotas count failures and exempt cache hits/coalesced work. Asset-pipeline failure preserves editing.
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

### Final report � T07.04 (2026-12-25)

#### 1. Delivered behavior and entry points

- **Contract** (`packages/api-contract/lib/links.ts`, `index.ts`): authenticated `links.preview` procedure with strict `automatic`/`refresh` input (trimmed URL bounded by `limits.content.destinationChars`) and a separate `ready`/`unavailable` suggestion output (nullable title bounded by `limits.text.linkTitle`, optional asset-backed image with a URL bounded by `limits.content.destinationChars`). Exports the pure `isEligibleLinkPreviewDestination` HTTPS/credential/default-port predicate shared by the editor and API.
- **Policy** (`packages/config/limits.ts`, `lib/types.ts`): added `limits.linkPreview = { metadataCacheSeconds: 3600, robotsPermissionSeconds: 3600, manualPerMinutePerDestination: 1, manualPerHourPerCreator: 30, automaticPerHourPerCreator: 60, timeoutMs: 8000, maxBytesMib: 2, maxRedirects: 3 }`.
- **Security** (`packages/security/lib/ssrf.ts`, `index.ts`): `createGuardedSession` with a per-hop `beforeHop` policy hook, a capability-scoped `GuardedPolicySession` for policy fetches (no caller-facing bypass), shared deadline/cumulative byte/hop budgets, manual redirects with 304 treated as a cache validation result, and a shared pinned `ky` transport. `fetchUserUrl` and `assertSafeUrl` are unchanged.
- **API link previews** (`apps/api/src/links/{service,robots,parse,store}.ts`, `src/rpc/links-handlers.ts`, mounted in `router.ts`/`context.ts`/`server.ts`): one guarded session covers robots, page, image and redirect work. Robots permission is fetched with the named fetcher, cached at most one hour with HTTP freshness/`Age`/revalidation semantics, and checked before every page request and redirect hop. Cheerio extracts Open Graph title/image, then `<title>`, then favicon; only bounded plain text and a resolved image URL leave the parser. Successful metadata is cached per owner/destination in Redis for one hour; manual refresh bypasses the metadata cache under separate manual/automatic rolling allowances; cache hits and coalesced requests consume no allowance; dispatched failures count; quota denials map to `RateLimitedError` with retry timing.
- **Fetched images** (`apps/api/src/media/ingest-fetched.ts`, `src/media/store-processed.ts`): preview images pass through the real T06.11 pipeline (reservation, byte/format checks, resize/strip, WebP variants, private storage, owner-scoped confirmation) and are omitted on any failure. Original/variant storage is shared with `media.confirmUpload`; a concurrent-ready confirmation is preserved instead of deleting live objects.
- **Editor UI** (`apps/web/src/editor/link-preview.ts`, `link-fields.tsx`, `link-block-inspector.tsx`, `block-inspector.tsx`, `block-registry.ts`, `block-registration.ts`, `pages/editor.tsx`): the Link inspector fetches only on destination blur/Enter or explicit Refresh through the `LinkPreviewPort`, keeps suggestions separate from manual overrides, ignores stale/edited-away results, preserves manual fields and existing previews on failure, shows localized retry availability at limits, disables in read-only mode, and never renders fetched HTML. `useStableEditorScrollAnchoring` in `EditorWorkspace` prevents asynchronous inspector updates from moving a control between pointer down and pointer up.
- **E2E** (`e2e/editor.spec.ts`, `e2e/support/web-harness.ts`): desktop and mobile T07.04 flows exercise commit/refresh, suggestion separation and non-blocking editing.
- **Docs**: updated `README.md`, `AGENTS.md` and `GLOSSARY.md` for `apps/api`, `apps/web`, `packages/api-contract`, `packages/config` and `packages/security`.

#### 2. Context read, starting SHA and baseline

- Read root `AGENTS.md`, the Spec 7 spec and this ticket, the confirmed Spec 7 decisions in `.scratch/stack-reconciliation/decisions_H.md`, `docs/ARCHITECTURE.md`, and the `README.md`, `AGENTS.md` and `GLOSSARY.md` of every touched app/package.
- `docs/canvas/INDEX.md` maps no T07.04-specific export; the editor Link-block export (`Page_editor__full_page_customization__1x.png`) is the visual base, and actual rendered behavior was reviewed through the Playwright editor flow.
- Starting checkout: branch `spec7/t0704` from `ben-main`, SHA `6d4066653fd82e57465f0ec7a4c70ff8d8257fc5`; environment Node 26 / pnpm 12.8.1.
- Baseline `pnpm verify` (`.scratch/spec-7-public-pages-and-links/t0704-verify-baseline.log`): unit gate passed `156` files / `2083` tests; `test:e2e` had 24 environment/pre-existing failures with 345 passed, 10 skipped.
- Verified upstream state: T06.11 media pipeline and T06.03 editor seams exist and were integrated; no new runtime dependency was added (`cheerio ^1.2.0` was already present).

#### 3. Behaviors tested and real seams

- **Executed unit tests** (final gate: `165` files / `2201` tests passed):
  - `packages/api-contract/tests/links.test.ts` � strict input modes/bounds, eligible-HTTPS predicate, separate suggestion output.
  - `packages/security/tests/guarded-session.test.ts`, `transport.test.ts`, `types.test.ts`, `tests/repo.test.ts` � per-hop policy hook, scoped policy session, shared deadline/byte/hop budgets across robots/page/redirect work, redirect revalidation, 304 handling, block events without URLs, pinned transport and named headers.
  - `apps/api/tests/links/service.test.ts` (20 tests) � robots policy before page/hops and across origins, 404/410 absent, freshness/Age/304 renewal, no-store, throttling/denial/timeout skips, cache per owner, manual/automatic allowances, failure counting, coalescing, quota denials with retry, non-HTML/oversized/empty refusals, image omission on pipeline/access failure, and shared budgets across robots/page/image requests.
  - `apps/api/tests/links/robots.test.ts`, `parse.test.ts`, `store.test.ts` � robots grouping/matching/freshness (including fast-check consistency and unparsable `Expires`), Open Graph/title/favicon extraction and bounds, Redis metadata/robots round-trips and atomic quota-script arguments/decisions.
  - `apps/api/tests/links/preview-handlers.test.ts` � HTTP RPC authentication, strict input, cache behavior, refresh/limit mapping and unavailable outcomes.
  - `apps/api/tests/links/guard-fixtures.test.ts` � real local servers for private/mixed DNS, redirect-hop validation, HTTPS/443/credential refusal, shared time/size/hop budgets and graceful connection failures.
  - `apps/web/tests/link-preview.test.tsx`, `link-fields.test.tsx`, `block-registry.test.ts` � zero requests while typing/pasting, blur/Enter/Refresh behavior, suggestion separation, stale-result handling, failure preservation, retry availability, read-only disabling, no fetched-HTML rendering, and non-blocking local saving.
- **Real Postgres acceptance suite written** (`apps/api/tests/links/link-previews.db.test.ts`, 3 tests): fetched-image ingestion as an owned ready asset, storage-failure cleanup, and owner storage-quota bounds through the real media helpers. Not executed locally (section 4).
- **Real seams exercised**: contract procedures through Fastify RPC, service orchestration with injected store/transport ports, the security guarded session, cheerio parser, shared T06.11 media helpers, and the real editor UI through Playwright.

#### 4. Untested behavior with reasons

- `apps/api/tests/links/link-previews.db.test.ts` was **not executed locally**: this machine has no PostgreSQL service, Docker/Podman or `TEST_DATABASE_URL`. It typechecks and is wired into the database project; its scenarios remain unproven here (`O-S7-04-02`).
- Real Upstash Redis is unavailable locally (port 8079 closed), so the Redis store is verified against the `LinkPreviewRedisPort` test double only; the atomic Lua script, real TTLs, deployed cache/quota behavior and cross-instance coalescing are unproven (`O-S7-04-01`). In-flight coalescing is process-local, so simultaneous requests on separate API instances can both dispatch and consume allowance.
- Real R2 media storage is not provisioned locally; fetched-image ingestion and signed preview access use injected storage doubles and the shared T06.11 unit pipeline, not deployed R2 (`O-S7-04-03`).
- Deployed/device visual review and production network behavior (robots responses from real origins, real redirect chains, provider capacity) are unavailable locally; the Playwright T07.04 flows run against the local harness fixture.
- Full `pnpm verify` is not green because of one WebKit embed-preview failure unrelated to this slice (section 8); no embed or marketing application code was changed here.

#### 5. Assumptions and recorded decisions

- Applied the confirmed Spec 7 policy in `decisions_H.md` (commit-only fetching, separate suggestions, one-hour caches, separate manual/automatic rolling allowances, failure counting, robots-per-hop permission, shared 8 s/2 MiB/3-hop budgets, separate mandatory-safety budget).
- The editor has no explicit field-level Save control: local persistence is immediate/autosave and never issues a preview request. Destination commit is therefore blur or Enter, plus explicit Refresh � the commit triggers that exist in the real UI. Publish/backup actions are not destination commits.
- Preview titles reuse the approved `limits.text.linkTitle` (80); no separate title cap was invented. The signed preview image URL is bounded by the existing `limits.content.destinationChars` (2048).
- The security package keeps module defaults mirroring the confirmed 3-hop/2 MiB/8 s bounds; the service always passes `limits.linkPreview` explicitly so product policy still comes from config.
- An unparsable `Expires` header is treated as stale per RFC 9111; a 304 without new freshness headers cannot renew an expired `Expires`-only record.
- Open items `O-S7-04-01` through `O-S7-04-04` were recorded in `.scratch/stack-reconciliation/decisions_H.md`.

#### 6. Third-party fakes and limits

- Test doubles exist only for unavailable third parties and injected ports: the Redis client port, media storage, guarded resolver/transport, Inngest-independent service store, Playwright's intercepted `links.preview` route, and Clerk-authenticated session lookups in `preview-handlers.test.ts`.
- `service.test.ts` and `preview-handlers.test.ts` use the repository's existing `vi.mock("@saas/db")` pattern for T06.11 media helpers and auth DB lookups. This is a known deviation from the ticket's avoid-internal-mocks wording: orchestration is isolated through injected store/transport ports, and the unexecuted real-Postgres suite owns the DB behavior. It is recorded in section 10 rather than silently accepted.
- Production code contains no stubs, mocks, fake endpoints or TODOs; unavailable infrastructure fails closed (preview returns `unavailable` or a sanitized rate-limit error).

#### 7. Mutation scores, survivors and disables

- `pnpm mutation:security` (`.scratch/spec-7-public-pages-and-links/t0704-mutation-security-final.log`): **91.30% total / 92.94% covered**, break threshold 90 passed (820 killed, 9 timeouts, 63 survived, 16 no coverage, 47 errors).
  - `lib/ssrf.ts`: **95.83% total / 97.46% covered** (337 killed, 8 timeouts, 9 survived, 6 no coverage). Survivors are equivalent or defensive: `bareHostname` bracket mutations are equivalent under `URL` normalization; empty-hostname and no-usable-address throws are unreachable after earlier validation; header-key `toUpperCase` is equivalent because undici already lower-cases names; optional actor/link event-field conditionals are observably equivalent. No-coverage mutants sit on the same defensive branches.
- `pnpm mutation:config` (`.scratch/spec-7-public-pages-and-links/t0704-mutation-config.log`): **100.00%** (76 killed, 1 pre-existing `plans.ts` load error), threshold 90 passed.
- No Stryker disables were added; the security config keeps `ignoreStatic: false` and the 90 break threshold.

#### 8. Exact commands and outcomes

- Baseline: `pnpm verify` ? unit `156` files / `2083` tests passed; `test:e2e` 345 passed, 24 failed, 10 skipped (`.scratch/spec-7-public-pages-and-links/t0704-verify-baseline.log`).
- Targeted after review fixes: `pnpm exec vitest run --project unit packages/api-contract/tests/links.test.ts packages/security/tests/guarded-session.test.ts packages/security/tests/transport.test.ts packages/security/tests/types.test.ts apps/api/tests/links/service.test.ts apps/api/tests/links/parse.test.ts apps/api/tests/links/robots.test.ts apps/api/tests/links/store.test.ts apps/api/tests/links/preview-handlers.test.ts apps/api/tests/links/guard-fixtures.test.ts apps/web/tests/link-preview.test.tsx apps/api/tests/media/media-handlers.test.ts` ? 12 files, 164 tests passed.
- `pnpm mutation:security` ? 91.30%, threshold 90 passed (17m47s).
- `pnpm mutation:config` ? 100.00%, threshold 90 passed (59s).
- Final `pnpm verify` (`.scratch/spec-7-public-pages-and-links/t0704-verify-final.log`):
  - Passed: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14 projects), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries` (731 modules, 2590 dependencies), `lint:duplication` (0 clones), `knip`, `test` (`165` files / `2201` tests), `build` (14 packages).
  - Failed: `test:e2e` � 370 passed, 1 failed, 10 skipped (7.1m). Failure: `[embed-webkit] e2e/embed.spec.ts:191` inert embed placeholder not found; unrelated to this slice and not present in the editor/T07.04 flows, which passed on desktop and mobile.
- `pnpm test:db` was not run: no local PostgreSQL service, Docker or `TEST_DATABASE_URL` is available.

#### 9. Standards/spec review findings and resolutions

- **Spec review** (`ses_d52a0fdb5ffesJj7It39u486o0`):
  1. No explicit Save-triggered commit path ? confirmed the editor has no field-level Save control; commit is blur/Enter plus Refresh and local saving never fetches (documented in section 5).
  2. Preview image fetch used a second guarded session ? the page, its robots work and the image now share one guarded session/budget; service tests assert the decreasing byte budget across robots/page/image requests.
  3. Missing closure report ? this report.
  4. Lua retry math after a limit decrease ? fixed the `ZRANGE` index to `count - limit`; unparsable `Expires` is now stale; parser falls back to `<title>` when `og:title` normalizes empty and to the favicon when `og:image` resolves to an unusable scheme (tests added).
  5. Process-local coalescing ? kept, recorded as `O-S7-04-01`.
- **Standards review** (`ses_d52a05c34ffet86UFHOLrUhSPv`):
  1. Hardcoded HTTPS/credential/port eligibility in the editor (with an unreachable `port === "443"` branch) ? moved to the shared pure `isEligibleLinkPreviewDestination` in `@saas/api-contract`, used by web and API.
  2. Exported `bypassBeforeHop` escape hatch and duplicated guarded transport ? replaced with the capability-scoped `GuardedPolicySession` handed only to `beforeHop`, and factored the shared pinned request/error mapping.
  3. Duplicated object-store/confirm logic for fetched images ? extracted `storeProcessedImageObjects`, reused by uploads and fetched ingestion; concurrent-ready confirmation is preserved and the `"link-preview"` filename constant has one owner.
  4. Output image URL unbounded ? bounded by `limits.content.destinationChars`; docs wording corrected.
  5. Internal `vi.mock("@saas/db")` in link tests ? documented residual (section 6/10) with real-Postgres ownership in the DB suite.
  6. Repeated HTML accept literal ? replaced with a `PAGE_ACCEPT` constant; robots-matcher pattern/path cost is bounded by the 2 MiB page cap and documented.

#### 10. Approved deviations

- None approved.
- Unapproved gaps for follow-up: internal `vi.mock("@saas/db")` in two unit suites (DB behavior owned by the unexecuted real-Postgres suite); process-local coalescing; the final gate is not green because of the unrelated WebKit embed failure; real Redis/Postgres/R2 and deployed/device evidence remain unavailable.

#### 11. Open release dependencies and evidence links

- `O-S7-04-01`: real Upstash Redis/deployed cache, quota script, TTL and cross-instance coalescing proof.
- `O-S7-04-02`: real Postgres execution of `apps/api/tests/links/link-previews.db.test.ts`.
- `O-S7-04-03`: deployed R2 media storage and signed preview access proof.
- `O-S7-04-04`: final gate/WebKit embed failure, deployed/device visual review and production network behavior.
- Gate evidence: `.scratch/spec-7-public-pages-and-links/t0704-verify-baseline.log`, `t0704-verify-final.log`, `t0704-mutation-security-final.log`, `t0704-mutation-config.log`.
- **Status:** the implementation slice is complete and exercised through its real entry points, but T07.04 is not accepted: real-Postgres execution, deployed Redis/R2/cache/quota evidence, cross-instance coalescing and deployed/device proof remain open, and the full `pnpm verify` gate failed on one unrelated WebKit e2e test.

**Owner completion decision (2026-12-26).** The T07.04 implementation slice is accepted as **code-complete with release acceptance open**, matching the T07.01/T07.03 closure pattern. `Status: closed` records implementation closure only; the acceptance checkboxes above remain unchecked for deployed/real-environment proof. The implementation was already integrated on `spec-7` in `664344a` (implementer commit `5781cdb`); no production behavior was changed during this closure pass.

### Completion verification addendum (T07.04) — 2026-12-26

Local gap-closing on `spec-7` at `00d53d8`. No production behavior was changed and all earlier deployed release dependencies remain open unless noted below.

- **Real-Postgres contract now executed.** With local PostgreSQL 18.7 running (`localhost:5432`, `app_test`, committed migrations `0000`–`0010` applied by database global setup), `TEST_DATABASE_URL=postgres://app:app@localhost:5432/app_test pnpm exec vitest run --project database apps/api/tests/links/link-previews.db.test.ts` passed **1 file / 3 tests** (owned preview-image ingestion as a ready media asset, storage-failure cleanup, and owner-scoped quota/access bounds). This resolves the local execution part of `O-S7-04-02`; earlier report wording that the suite was unexecuted is superseded by this run. The full `pnpm test:db` project was not re-run in this pass.
- **Targeted T07.04 unit suite re-run** passed **13 files / 200 tests** (`packages/api-contract/tests/links.test.ts`, `packages/security/tests/{guarded-session,transport,types}.test.ts`, `apps/api/tests/links`, `apps/web/tests/{link-preview,link-fields,block-registry}.test.ts(x)`, `packages/config/tests/invariants.test.ts`).
- **Static checks.** `pnpm typecheck` passed **14/14 packages**; targeted `oxlint --type-aware --deny-warnings` on the T07.04 touched paths passed; `pnpm lint:urls`, `pnpm lint:structural` and `pnpm lint:boundaries` passed.
- **Formatting fixed for T07.04-touched files.** `prettier --write packages/security/index.ts packages/security/GLOSSARY.md` removed formatting drift in the two files T07.04 touched. Full `pnpm format:check` still fails on 15 pre-existing files outside this slice (T07.06/T07.07 and other existing files); full `pnpm lint` fails only in pre-existing T07.06 files (`apps/api/src/public/reports.ts`, `apps/api/src/rpc/moderation-handlers.ts`, `apps/marketing/src/lib/report.ts`, `packages/db/lib/abuse-reports.ts`, `e2e/support/web-harness.ts`); `pnpm knip` reports only 5 pre-existing unused exports (`reportRateLimit`, `reportCategoryOptions`, `publicReportEndpoint`, `reportTargetOptions`, `ApiMessageKey`). Full `pnpm verify` was not claimed green in this pass.
- **Still open:** `O-S7-04-01` (deployed Upstash Redis/cache, atomic quota Lua script, TTLs and cross-instance coalescing), `O-S7-04-03` (deployed R2 media storage and signed preview access), and `O-S7-04-04` (full `pnpm verify` plus deployed/device visual and production network proof). `O-S7-04-02` is resolved locally by the 3-test real-Postgres pass above; deployed real-environment evidence remains part of the open release set.
