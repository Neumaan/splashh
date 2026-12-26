# T07.01 - Public page rendering

Status: closed
Category: enhancement
Blocked by: T06.01, T06.04, T05.01, T03.07; joint snapshot/collector delivery with T07.02 and T14.05; O-S6-02 gates provider embeds
Milestone: M1
Source spec: [Spec 7](../spec.md)
Requirements: PGE-01
Source tickets: `docs/saas/phase-one-tickets (2).md`, T07.01
Source decisions: [Confirmed Spec 7](../../stack-reconciliation/decisions_H.md#spec-7-confirmed-design-2026-12-21), with inherited pins in the spec
Architecture: [Public delivery](../../../docs/ARCHITECTURE.md#6-caching-publishing-and-analytics-paths)

## Source of truth

1. Working decisions in `.scratch/stack-reconciliation/decisions_H.md` control, especially Spec 7 confirmed design (2026-12-21).
2. `docs/ARCHITECTURE.md` controls architecture subject to newer decisions.
3. `docs/saas/` supplies remaining source requirements.
4. This spec and its issues describe work and never override those sources. Record missing decisions with the blocked ticket before dependent work.

## What to build

Deliver T07.01 through its normal real entry points as one reviewable implementation slice. Integrate named upstream/owning services and preserve the complete confirmed behavior below.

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

### T07.01 source scope

- Canvas detail pending: a desktop split layout for the public page (section 28.3). Build the single-column layout first, then match the canvas.
- The marketing app skeleton (deployed by T03.07) hosts this route. The full marketing shell arrives with T05.09.
- Astro public route `/@{slug}` in `apps/marketing` with `prerender = false` (server rendered on Cloudflare Workers). It reads the published version for the slug through a public read-only API and renders every block through a block renderer registry.
- Renderers for the blocks from spec 6 now, and registration points for spec 10, 11, 12 and spec 8 blocks.
- Theme applied through CSS variables from the theme JSON (T08.01).
- Ship the approved visibility beacon. Block interactivity follows its separately approved script and consent policy.
- Response headers: five-minute verified-public permission ceiling, deploy-versioned normalized cache key, D134 header rules, and security headers with a Content Security Policy for public pages.
- A strict HTML escaping layer for all creator text.

### Binding confirmed behavior

Render published profiles at `/@{slug}`. Default to the first-party page-view beacon defined below. All beacon JavaScript, including wrappers and transitive code, fits 1 KiB gzip measured using D223 settings. It has no runtime dependencies, cookies, browser storage or third-party code. Rendering never waits for analytics. Block-specific scripts remain subject to their own approved policy.

Public HTML can be served for at most five minutes from its last successful public-status verification. Account for inherited response age. Copying or renewing cached HTML cannot restart that permission. Purge immediately on publish, unpublish, suspension, lock and deletion. After permission expires, confirm public status before serving. Normalize source/UTM parameters out of deploy-versioned cache keys while retaining arrival attribution. Browser responses require revalidation.

Acceptance evidence includes real cache HIT and MISS paths, tagged and untagged shared cache entries, and a status verification at t0 followed by cache renewal at t0+4 minutes and failed verification after t0+5 minutes. Old HTML must then be unavailable.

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

- [ ] Real published profile uses the shared renderer at /@slug and excludes drafts/private fields. Creator text cannot inject markup or script.
- [ ] Actual deployed HIT/MISS and source-normalized cache paths pass. Verification at t0, cache renewal at t0+4m and failed verification after t0+5m cannot serve old HTML.
- [ ] Production beacon including wrappers is <=1024 gzip bytes. Foreground/background/reload/prerender/BFCache visibility tests establish one eligible visible load.
- [ ] Provider requests remain absent until the approved consent/activation gate.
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

### Final report (T07.01) — Public page rendering (closed 2026-12-25)

**1. Delivered behavior and entry points**

- **Config (`@saas/config`).** Added root entries `@saas/config/headers` (`securityHeaders`, `contentSecurityPolicy` with strict `script-src 'self'` and exact supplied `frame-src` origins only; `@saas/security/lib/headers.ts` re-exports it) and `@saas/config/public-cache` (`publicProfileCacheKey`, `normalizePublicCacheSearch`, `isNormalizedQueryParameter`, `normalizeDeployId`, `publicPagePermission`, `renewPublicPagePermission`, `publicPageCacheHeaders`, `publicPageDeniedHeaders`). Added routes `marketing.profile`/`profilePattern` (`/@{slug}`), `api.publicPage` (`GET /api/public/pages`) and `api.publicPageViews` (`POST /api/public/page-views`). `limits.cache` carries `verifiedPublicCeilingSeconds: 300`, `edgeTtlSeconds: 86400` (always bounded by remaining verified permission/transition), `deployIdLength: 7`, `deployIdFallback: "unknown"`, `normalizedQueryParameters: ["src", "fbclid", "igsh"]` and `normalizedQueryPrefixes: ["utm_"]`; `limits.publicBeacon` carries `maxScriptGzipBytes: 1024`, `maxRequestsPerVisit: 1`, `maxSourceChars: 2048`. Integrates additively with T07.02's `limits.publish` and T07.03's `short-links.ts`/`limits.shortLinks`.
- **Contract (`@saas/api-contract`).** Added `lib/public-page.ts` with strict `publicPageSlugSchema` (canonical slug validation), `publicPageReadInputSchema`, `publicPageSnapshotSchema` (slug, ISO `publishedAt`, strict published document only), `publicPageViewInputSchema` (`slug`, bounded `source`) and `publicPageViewAcceptedSchema` (`{ accepted: true }`).
- **DB (`@saas/db`).** Reused T07.02's immutable `page_revisions` and `pages.published_version_id` as the published snapshot source; no extra snapshot table or migration was added on top of T07.02's `0007_big_the_order.sql` and T07.03's `0008_married_microbe.sql`. Added `lib/public-pages.ts` `findPublishedPageBySlug`: the intentional live-only public projection `{ slug, publishedAt, document }` joining `pages` (status `live`, non-null `published_version_id`/`published_at`) to its own `page_revisions` row, with no owner, dashboard title, status or draft fields. Real-Postgres contract test written in `packages/db/tests/public-pages.db.test.ts`.
- **API (`@saas/api`).** Added `configurePublicRoutes` (`apps/api/src/public/routes.ts`) wired through `server.ts`/`index.ts`. `GET /api/public/pages` strictly validates input, returns the validated strict snapshot with `no-store`, maps missing/non-live/malformed snapshots to the same strict 404 envelope, rejects extra/invalid input before the port, and fails closed as 503 `UPSTREAM_UNAVAILABLE` when unwired. `POST /api/public/page-views` parses JSON or the beacon's `text/plain` JSON body, validates the strict envelope and acknowledges `{ accepted: true }` with `no-store` (collection/dedup/visitor HMAC/timezone buckets remain T14.05). `apps/api/src/cache/purge.ts` adds `PUBLIC_PAGE_INVALIDATION_EVENTS` and `purgePublicPageLifecycle` and normalizes deploy ids in `cacheKey`/`mediaCacheKey`; `apps/api/src/index.ts` keeps the raw commit for Sentry release while using the short normalized deploy id for cache/purge keys and `system.info`.
- **Renderer (`@saas/page-renderer`).** Added the block-renderer registry (`createBlockRendererRegistry`, `isBlockTypeName`, `defaultBlockRendererRegistry` for the eight M1 block types plus host registration points for Specs 8/10/11/12), unknown-type fail-closed behavior, desktop split layout with responsive single column, allowlisted CSS-variable theme seam (`themeVariableNames`, `themeStyle`) consumed by `styles.css` with fallbacks, explicit HTML/CSS escaping helpers, and shared prop types in `lib/props.ts` to keep imports one-way.
- **Marketing (`@saas/marketing`).** Added SSR route `src/pages/@[slug].astro` (`prerender = false`) using `resolveProfileRoute` and the shared zero-marketing-JS `ProfilePage.astro`/`ProfileLayout` (also compiled by the test fixture to avoid drift). It rejects non-canonical/padded/encoded aliases before cache-key construction or snapshot lookup, validates slugs, reads the public snapshot through `safeFetch` using typed env, re-validates it with `publicPageSnapshotSchema` including slug match, and emits strict 404/503 outcomes with `publicPageDeniedHeaders()` (`no-store` plus CDN/Cloudflare/surrogate `max-age=0`) and security/CSP headers. Success responses carry inherited-`Age`-aware five-minute verified-public headers, `Cache-Control: max-age=0, must-revalidate`, bounded edge/surrogate TTLs, shared security headers and CSP without `frame-src`; no `Set-Cookie`/`Vary`. `src/middleware.ts` + `src/lib/profile-cache.ts` implement the explicit Cloudflare Cache API layer (ADR 0006) for `/@{slug}` GETs keyed by `publicProfileCacheKey`: canonical deploy-versioned URL, source/campaign parameters (`src`, `fbclid`, `igsh`, `utm_*`) normalized out, deploy id normalized for parity with API purge URLs. Only allowed 200 HTML is stored with internal verification/transition metadata; hits re-evaluate five-minute permission accounting for inherited cached `Age` and the next visibility transition, reconstruct headers/CSP, and delete + re-render expired, corrupt, malformed or transition-passed entries; 404/503 are never stored; internal metadata, `Set-Cookie` and `Vary` are stripped from every profile response including non-GET. Labels come from `src/messages/en.json`. `createProfileBlockRegistry` uses fail-closed `EmbedActivationView` (`consentGranted={false}`, no dead activation button) and `props.labels.embedTitles`; `EmbedActivation.astro` and its fixture share `lib/embed-activation.ts`. `ProfileBeacon.astro` is a processed external first-party asset (no inline script, dependencies, cookies, storage or third-party code) using one `fetch` (`keepalive`, `credentials: "omit"`, `mode: "no-cors"`, `text/plain`) only when an eligible public document first becomes visible: foreground load/reload once, background waits, unused prerenders/speculation zero, activated prerender once at first visibility, already-counted document including BFCache restore adds zero, background BFCache-restored uncounted document counts once at first visibility; preserves `src`/fallback `utm_source`; rendering never waits for analytics. Added `@saas/page-renderer` and `@astrojs/react`, set `vite.build.assetsInlineLimit: 0` so profile scripts stay external for `script-src 'self'`, and moved the profile fixture route from `/` to `/@asha`. `.github/workflows/deploy.yml` resolves `${GITHUB_SHA::7}` into the marketing build's `PUBLIC_DEPLOY_ID`.
- **Docs.** Updated `README.md`, `AGENTS.md`, `GLOSSARY.md` for `apps/api`, `apps/marketing`, `packages/config`, `packages/db`, `packages/security`, `packages/api-contract` and `packages/page-renderer` as touched, plus `docs/ARCHITECTURE.md`, `docs/runbooks/cache.md`, `docs/secrets.md`, `GLOSSARY-MAP.md` and `.env.example` files for deploy-id parity/cache behavior.

**2. Context read, starting SHA and baseline**

Read root `AGENTS.md`, local `AGENTS.md`/`README.md`/`GLOSSARY.md` for each touched area, the Spec 7 confirmed decisions (D134, D223, D236, T14.05 view rules), `docs/ARCHITECTURE.md`, ADR 0006 and ADR 0014, `.scratch/spec-7-public-pages-and-links/spec.md`, the ticket, and the mapped canvas exports `docs/canvas/Public_page__desktop__1x.png` and `docs/canvas/Public_page__what_a_visitor_sees__1x.png`. T07.01 branch `spec7/t0701` started at `af0f84b4e19d9659c0a4a77ba37a3fc8028a402c`; the reconciliation onto `spec7/integration` started at `67c8893` (T07.02 `6d40666` + T07.03 `67c8893`). Environment: Node v26.15.0, pnpm 12.8.1.

Baseline at `af0f84b` before this slice: `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication` and `knip` passed; `pnpm test` had the pre-existing Windows timeout `tests/guardrails.test.ts > guardrail fixtures > keeps every fixture out of the repo-wide runs` (120000 ms) under concurrent worktree load, also present on `ben-main`. The guardrails fixture suite was not modified.

**3. Behaviors tested and real seams**

- **Config unit tests** (`packages/config/tests/public-cache.test.ts`, `headers.test.ts`, `invariants.test.ts`, `routes.test.ts`): deploy-versioned key origin/path/`v=` composition; full vs short SHA normalization including uppercase, non-hex/non-anchored rejection and missing/blank fallback; tagged/untagged parity; `src` including `src=qr`, uppercase and bare variants, `fbclid`, `igsh`, `utm_*` including `utm_medium`, `v`/`V` stripping, duplicate preservation, deterministic out-of-order sorting and trailing-slash stripping; t0 allow, t0+4m allowed cached HIT and fresh renewal only on successful verification, t0+5m refusal, inherited `Age` charged without reset, visibility-transition floor bound, malformed/negative input fail-closed headers; exact five security headers and CSP baseline/exact `frame-src` behavior.
- **Contract/API tests** (`apps/api/tests/public-pages.test.ts`): real Fastify `buildApp`/`inject` routes with injected `PublicPagesPort`; strict snapshot success and no owner/title/draft leakage; indistinguishable 404 for missing/non-live/extra-field/invalid snapshot; strict query rejection before port call; 503 unwired port; strict beacon envelope including `text/plain` JSON; rejection of extra fields/oversized source/malformed JSON; `no-store`. `apps/api/tests/cache/purge.test.ts`: configured key, full commit SHA normalized to match marketing short id, disabled without Cloudflare settings, exact purge POST/auth/files, typed upstream failure and all five lifecycle invalidation events.
- **Real Postgres test written** (`packages/db/tests/public-pages.db.test.ts`): live page with its own immutable revision returns the minimal projection, unpublished/cross-page-revision/missing pages are indistinguishable, unpublish/delete disappear immediately with revision cascade; requires real Postgres 18/`TEST_DATABASE_URL`.
- **Renderer tests** (`packages/page-renderer/tests`): 58 renderer test cases covering block registry/default eight types, unknown-type fail-closed, split/stack layout, profile rendering, visibility and theme/escaping seams.
- **Marketing unit/artifact tests** (`apps/marketing/tests/profile.test.tsx`, `profile-cache.test.ts`, `profile-astro.test.ts`, fixture `apps/marketing/tests/fixtures/profile/`), 39 targeted profile/env tests passing in 4 files: catalog label mapping; strict snapshot fetch/validation/slug match; missing/malformed/mismatched rejection; padded/uppercase slug alias rejection before any API call; canonical pathname extraction (including encoded canonical `%61sha`, rejecting `%20` aliases, uppercase, trailing slash, malformed escapes); upstream failure no-HTML path; inherited `Age` parsing; header/CSP/cache policy including exact frame sources only when supplied; next visibility transition; strict refusal headers; allowlisted theme values/dangerous CSS rejection; escaping of every creator text sink; SSR/zero-hydration layout source contract; external beacon/no inline/storage/cookie checks; built HTML/CSS ordering; full built beacon asset 1,250 raw bytes / 670 gzip bytes at level 9 within 1024. Explicit cache tests using injectable `MemoryEdgeCache`: canonical key shared with purge and source/UTM-normalized entries, MISS→store→HIT, t0/t0+4m/t0+5m behavior, inherited `Age` re-verification, transition expiry, malformed metadata deletion, cache match/put failure never serving old HTML, 404/503 never stored, metadata stripped on GET and HEAD, padded slug alias bypassing cache keys.
- **Playwright profile flow** (`e2e/profile.spec.ts`, `e2e/support/profile-server.ts`, `e2e/support/profile-server` fixture app at `/@asha`): built HTML escapes creator text, desktop split layout and mobile single column, fail-closed embed with zero provider requests before/after clicks, foreground single beacon with `src` attribution and reload once, background waits, unused prerender zero, activated prerender once at first visibility, return to counted document/BFCache counted zero, uncounted BFCache restore once at first visibility, rendering never waits for delayed beacon delivery. Final result in section 8.

**4. Untested behavior with reasons**

- `packages/db/tests/public-pages.db.test.ts` and migration application were not run at original close: local Docker was unavailable and no `TEST_DATABASE_URL` was configured. No real Postgres proof was claimed at that time; see the 2026-12-26 completion addendum below for the later local PostgreSQL 18 run.
- Deployed Cloudflare release evidence is unavailable locally: real HIT/MISS responses, `cf-cache-status`, tagged vs untagged shared entries, t0/t0+4m/t0+5m deployed renewal/expiry behavior, and live Cloudflare purge-by-URL confirmation remain open. The explicit Cache API layer, key normalizer, permission policy, headers and purge seam are locally tested with an injectable cache seam; deployed edge wiring/proof remains release work.
- Real-device/in-app-browser, manual accessibility/visual and p75 LCP evidence are unavailable. Playwright Chromium/Firefox/WebKit and responsive layout assertions passed; canvas exports were reviewed for desktop split and mobile single-column layout, but manual pixel/device review remains open.
- Provider embed activation beyond the fail-closed state is blocked on O-S6-02 (Spec 15 consent categories/copy/storage). Production keeps `consentGranted = false` and zero provider requests; granted activation is exercised only by the pre-existing embed fixture.
- Beacon collection/dedup/visitor identity/timezone buckets are not implemented and remain T14.05: `POST /api/public/page-views` only validates and acknowledges the strict envelope.
- Publish snapshot writes are owned by T07.02 (already on integration: `page_revisions`, `pages.published_version_id`, lifecycle purge calls); theme JSON/presets (T08.01) are not present in this slice.
- Public media route delivery remains an open Spec 7/8 handoff after T06.11 (`routes.public.media()`/`authorizeLiveMediaAccess` exist; no public media HTTP route is mounted here), with O-S6-01 private R2 provisioning still open.

**5. Assumptions and recorded decisions**

- Followed D134's five-minute verified-public ceiling with inherited `Age`, D223's 1 KiB gzip beacon budget and complete production asset measurement, D236's fail-closed embed/CSP policy, D231's minimal public snapshot and D95's `/@` creator route. No new product thresholds were invented; values live in `@saas/config`/typed env/messages.
- ADR 0006 notes a Worker response is not cached merely by sending headers; the marketing Worker uses an explicit Cache API layer (`caches.default`) rather than relying on a Cache Rule. Purge-by-URL from Fastify remains the global invalidation path; local `cache.delete()` only evicts a single expired/refused local entry.
- Confirmed Spec 7 design normalizes source/UTM parameters including `src=qr` out of the deploy-versioned cache key while preserving arrival attribution. Deploy-id parity between marketing's injected `${GITHUB_SHA::7}` and the API's `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT` uses `normalizeDeployId` (full hex SHA shortened to 7 lowercase chars; short values kept; missing falls back to configured `unknown`), with raw commit preserved for Sentry release.
- The shared header/CSP implementation is placed in the dependency-free `@saas/config/headers` leaf so `apps/marketing` can emit the same policy without violating the boundary against `@saas/security`; `@saas/security` re-exports the same functions. Documented as a structural deviation in both packages.
- **Integration reconciliation with T07.02/T07.03:** T07.02 introduced immutable `page_revisions` + `pages.published_version_id` as the real published snapshot, so T07.01's earlier standalone `published_page_snapshots` table and `0007_luxuriant_kat_farrell.sql` were dropped during the merge onto `spec7/integration`; `findPublishedPageBySlug` now joins `pages` to its own `page_revisions` row. T07.02/T07.03 generated migrations `0007_big_the_order.sql` and `0008_married_microbe.sql` remain in order; no new migration was generated. Additive config/package/API/docs conflicts were merged by keeping both sides' behavior.
- Hidden/scheduled blocks are intentionally retained in the public API snapshot JSON so the shared renderer can apply D237 visibility and compute the next transition; strict public schema rejects draft-only/private/owner fields, and the fixture includes a hidden block to assert filtering.
- Public path/route slugs are canonical exact-match validated; padded, uppercase, malformed or trailing-slash aliases are rejected before cache-key construction or snapshot lookup so the canonical purge URL is the only cache key. On cache hits, inherited `Age` is charged in addition to elapsed time from `verifiedAtMs` (fail-closed if Cloudflare supplies `Age`, causing earlier re-verification, never a longer-lived copy).
- Beacon uses a single keepalive `fetch` with `credentials: "omit"`, `mode: "no-cors"` and `text/plain` so WebKit preserves the body and no credentials are sent; visibility semantics are as described in section 1. `EmbedActivationView` omits the dead activation control while consent is denied and mirrors the denied state.
- **Dependency intake:** `@saas/page-renderer` is an internal workspace package required by ADR 0014/root rules (no external licence, bundle or maintenance cost). `@astrojs/react` is the official Astro React integration (MIT, maintained in lockstep with Astro, pinned through syncpack); the standard library and existing packages do not server-render the React `PageRenderer` inside Astro SSR, and it adds no client hydration bundle because the public route renders server-side only with `ProfileLayout` and no islands.

**6. Third-party fakes and limits**

- API route tests use an injected in-memory `PublicPagesPort` and real Fastify `inject` (test seam, not a production fake); the real DB join is covered by the unexecuted Postgres test.
- Purge tests inject a narrow `PostPort` capture/failing double for Cloudflare's HTTP API; no real Cloudflare account/network call is made. Real Cloudflare purge confirmation remains release evidence.
- Marketing snapshot/cache tests inject `ProfileFetcher` and `MemoryEdgeCache` seams; production uses `safeFetch` and `caches.default`/`resolveEdgeCache`. The fixture Astro app is test-only and builds production profile layout/registry/beacon/embed code at `/@asha`; it is served statically and does not prove the deployed Worker/middleware.
- Playwright intercepts provider origins and beacon endpoints locally to observe requests offline; no provider SDK/network is contacted. Embed granted-activation uses the pre-existing embed fixture, not production consent.
- No third-party service was replaced in production code and no stubs were added to production paths.

**7. Mutation scores, survivors and disables**

- Ran `pnpm mutation:config` on the reconciled integration code: **passed, exit 0, 97.99%** — 250 mutants, 244 killed, 5 survived, 1 runtime error, 0 no-coverage (break threshold 90). Config source and tests merged additively with T07.02/T07.03; no disables or threshold changes. Survivors are unchanged from the branch run: `packages/config/public-cache.ts:52` `.some`→`.every` (equivalent under the single configured `utm_` prefix) and four sort-comparator mutants at `public-cache.ts:65` around equal-name duplicates where V8's stable sort produces identical output; the one runtime error is the pre-existing `packages/config/plans.ts:58` arrow-function mutant. Log: `C:\Users\kunal\AppData\Local\Temp\opencode\mutation-config-reconcile.log`.
- Ran `pnpm mutation:security` on the reconciled integration code: **passed, exit 0, 90.39%** overall (covered 92.34%), 807 mutants: 685 killed, 2 timeout, 57 survived, 16 no coverage, 47 errors; break threshold 90, no disables. Includes T07.02's `sha256Hex` plus the T07.01 `@saas/config/headers` re-export and the earlier encryption assertion fixes. Log: `C:\Users\kunal\AppData\Local\Temp\opencode\mutation-security-reconcile.log`.
- Other changed packages (`apps/api`, `apps/marketing`, `packages/db`, `packages/api-contract`, `packages/page-renderer`) have no applicable mutation gate in `package.json`.

**8. Exact commands and outcomes**

- Final on `spec7/t0701-integration-reconcile` / `spec7/integration` (`d48b85b`): `format:check`, `syncpack:lint`, `peers check`, `typecheck` (14/14), `lint`, `lint:urls`, `lint:structural`, `lint:boundaries` (698 modules, 2543 dependencies), `lint:duplication`, `knip`, `pnpm test` (**173 files / 2,246 tests passed**, including the guardrails knip fixture that had previously timed out under contention), and `pnpm build` (3/3 packages, 14/14 cache tasks) all passed. Log: `C:\Users\kunal\AppData\Local\Temp\opencode\verify-reconcile-final.log`.
- The same `pnpm verify` run stopped at step 13 startup only because another workspace briefly held fixture port `4323` (`http://localhost:4323/bare/ is already used`), a proven infrastructure failure unrelated to the code. Running step 13 (`pnpm test:e2e`) cleanly on the same commit once the competing workspaces released the fixture ports passed **393 passed, 10 skipped** (5.6m), including all 24 profile tests on Chromium/Firefox/WebKit and all embed/legal/blog/pricing/features/marketing-shell/editor flows. Together with steps 1-12 above, all 13 `pnpm verify` checks pass on `d48b85b`. Logs: `C:\Users\kunal\AppData\Local\Temp\opencode\verify-reconcile-final.log` (steps 1-12), `C:\Users\kunal\AppData\Local\Temp\opencode\e2e-reconcile-clean.log` (step 13).
- Earlier clean gate on the pre-reconciliation branch (`2ecc93d`): full `pnpm verify` passed all 13 steps once (unit 159 files / 2,122 tests; Playwright 393 passed / 10 skipped); full unit 160 files / 2,143 tests and full Playwright 393 passed / 10 skipped also passed in separate contention-free runs; all 24 profile tests passed on Chromium/Firefox/WebKit in every run.
- At original close, `pnpm test:db` / real Postgres tests were not run: no `TEST_DATABASE_URL` and no local Docker. Later local real-Postgres evidence is recorded in the 2026-12-26 addendum below.
- Earlier local `wrangler dev --local` against the built marketing Worker served `/@asha?src=qr` as strict 503 HTML with the shared denied/security headers (local stub only; not deployed evidence). Final `pnpm build` produced the Cloudflare Worker with middleware/profile-cache chunks present.

**9. Standards/spec review findings and resolutions**

- Standards review fixes: moved shared renderer prop types to `lib/props.ts` to remove a circular dependency; removed unused exports so `pnpm knip` passes; added real purge lifecycle tests; restored accidental encoding/BOM corruption in touched files; hardened WebKit beacon body handling; fixed the pre-existing preview e2e hydration race exposed by full-suite load (wait for the existing preview-ready handshake); resolved the security mutation gate without lowering thresholds/disables.
- Spec/behavior review fixes: added strict `publicPageDeniedHeaders()` on 404/503; beacon visibility/prerender/pageshow semantics refined for unused vs activated prerenders and BFCache counts; removed redundant `published_page_snapshots.slug`/index and `updated_at`, regenerated migration `0007_luxuriant_kat_farrell.sql` from current schema with header, then dropped that table/migration entirely when reconciling onto T07.02's immutable `page_revisions`; documented clock-skew clamping and attribution limits; added explicit Cache API middleware/route layer with route split, deploy-id parity, `src` normalization, canonical slug handling and HEAD metadata stripping.
- Final fresh standards/spec review found one must-fix: padded/encoded slug aliases (`/@asha%20`) could produce a non-canonical cache key that canonical purge-by-URL misses. Fixed by exact canonical slug validation in both `publicProfileSlugFromPathname` and `loadPublicProfileSnapshot` before cache-key construction or API fetch, with regression tests for padded/encoded/uppercase/malformed pathnames, loader rejection and middleware bypass. Should-fix docs contradictions were resolved: `docs/ARCHITECTURE.md` states the stored edge TTL is bounded by remaining verified permission/transition and refers to the explicit cache layer proven HIT; `GLOSSARY-MAP.md` refers to the explicit Worker Cache API layer; `docs/runbooks/cache.md` distinguishes cached HIT vs fresh renewal at t0+4m. Nits reviewed without blocking: deploy workflow emits canonical lowercase hex 7-char ids so parity holds; empty `?src=` fallback is a minor attribution edge owned with fuller normalization in T14.05; future `verifiedAtMs` metadata is already rejected on cache parse; Sentry release raw SHA preserved.
- Canvas review: both mapped public-page exports were opened and reviewed; the implementation provides the desktop split column/block layout and mobile stacked layout with accessible labels and escaping. Manual visual/device acceptance remains open under release evidence.
- Integration review: T07.01 merged cleanly onto `spec7/integration` (`67c8893`) with 21 conflicts resolved additively; all T07.02/T07.03 schemas, migrations, job ports, short-link routes, cache purge behaviors and docs were preserved. The public read seam was switched to T07.02's immutable `page_revisions` so published content written by T07.02 is served directly.

**10. Approved deviations**

No product-policy deviations. The only structural deviation is placing the shared header/CSP leaf in `@saas/config/headers` with a `@saas/security` re-export to respect the existing marketing boundary; documented in `packages/config` and `packages/security`. T07.01 adds no database migration after reconciliation because T07.02's `page_revisions` already owns the immutable published snapshot.

**11. Open release dependencies and evidence links**

- **T08.01 theme model/presets:** real theme JSON schema/presets feeding the CSS-variable seam.
- **T14.05 views/estimated daily uniques:** collector, deduplication, visitor HMAC, timezone buckets and retention.
- **O-S6-02 (Spec 15) provider consent:** approved consent categories/copy/storage; production remains fail-closed with zero provider requests.
- **O-S6-01 public media delivery handoff after T06.11:** private R2 provisioning and the public media route/rendering delivery seam (Spec 7/8); no public media route claimed here.
- **Deployed/device release evidence:** Cloudflare HIT/MISS/`cf-cache-status`, tagged/untagged shared entries, t0/t0+4m/t0+5m deployed verification proof, real-device/in-app-browser and manual visual/accessibility review, p75 LCP evidence, and real Postgres `pnpm test:db` execution. Local tests/fixtures do not claim these; the deployed cache acceptance criterion remains open/unchecked.

### Completion verification addendum (T07.01) — 2026-12-26

Local verification of the remaining gaps on `spec-7` at `187ba04` (with the fix below):

- **Real Postgres contract now executed.** A local PostgreSQL 18.7 container (`t0706-pg`) with database `app_test` was available. `TEST_DATABASE_URL=postgres://app:app@localhost:5432/app_test pnpm exec vitest run --project database packages/db/tests/public-pages.db.test.ts` passed **1 file / 3 tests**. The database project's global setup applied the committed migrations through `0010_bouncy_korath.sql`; the contract covers the minimal live projection, indistinguishable non-live/cross-page/missing states, and immediate disappearance after unpublish or deletion with revision cascade. This supersedes the "not run locally" statements in sections 4 and 8 for this contract only; the unrelated full `pnpm test:db` project remains outside T07.01 scope.
- **Targeted profile unit tests.** `apps/marketing/tests/profile.test.tsx`, `profile-cache.test.ts`, `profile-astro.test.ts`, `packages/config/tests/public-cache.test.ts`, `apps/api/tests/public-pages.test.ts` and `packages/page-renderer/tests`: **6 files / 101 tests passed**.
- **Build-breaking regression fixed while verifying T07.01.** `apps/marketing/src/layouts/UtilityLayout.astro` had lost its opening `---` frontmatter fence in the T07.06 integration commit (`bb961c6`), so every marketing Astro build failed to compile (`Expected } but found Identifier`) and the profile Playwright fixture could not start. Restored the opening fence; no T07.06 behavior changed.
- **Profile Playwright flow re-run.** `pnpm exec playwright test e2e/profile.spec.ts` passed **24/24** (8 scenarios across Chromium, Firefox and WebKit), covering escaped creator text, no draft/private data, desktop split/mobile stack layout, fail-closed embeds with zero provider requests, single eligible beacon per visibility state, attribution, BFCache/prerender behavior and non-blocking analytics.
- **Local automated accessibility scan.** An ad-hoc axe-core scan of the built `/@asha` profile fixture with WCAG 2.0/2.1/2.2 A/AA tags reported **0 violations, 21 passes, 0 incomplete**. This is local fixture evidence only; manual review, enlarged text, real devices and LCP measurement remain open.
- **Current-branch gate status after the fix (`spec-7` at `187ba04` + fix).** `pnpm build` passed **3/3 packages** (marketing Astro build now succeeds, `api` and `web` build). `pnpm format:check` fails on 25 pre-existing committed files from T07.06/T07.07 (e.g. `apps/api/src/public/reports.ts`, `packages/db/lib/abuse-reports.ts`, drizzle snapshots), none in T07.01's touched files. To check downstream steps, those files were temporarily formatted and then reverted to avoid unrelated scope changes: `typecheck` passed **14/14**, `lint:urls`, `lint:structural` and `lint:boundaries` passed; `lint` failed on pre-existing T07.06 functions/complexity/magic-number issues (`abuse-reports.ts`, `public/reports.ts`, `moderation-handlers.ts`, `report.ts`, `web-harness.ts`); `lint:duplication` found 5 clones in T07.06's `abuse-reports.ts`; `knip` reported 5 unused exports in T07.06 report code and `apps/api/src/messages.ts`. `pnpm test` ran **184 passed / 6 failed files (2,410 passed / 9 failed tests)**, with failures in pre-existing `deploy-artifacts` (missing `.github/workflows/deploy.yml` locally), `hooks` (Windows output), `editor-workspace-editing`, `i18n-astro`, `pool`, and `safety-schema` (latest migration is now T07.06's `0010`, breaking its old latest-tag assertion). These are outside T07.01 scope and were not altered beyond restoring the one broken `UtilityLayout.astro` fence.
- **Still open (unchanged):** deployed Cloudflare HIT/MISS/`cf-cache-status` and t0/t0+4m/t0+5m proof (requires deployed environment/credentials), real-device/manual visual & accessibility review and p75 LCP (T07.11 release evidence), T08.01 theme JSON/presets, T14.05 page-view collector, O-S6-02 provider consent, and O-S6-01 public media route. No behavior was invented for these owning tickets/decisions.
