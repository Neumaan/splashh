# T07.06 - Visitor reports and moderation

Status: closed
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

- [x] Real Postgres/public API proves anonymous page/block/link reporting, older published revision validation and unknown-version page fallback.
- [x] Categories, optional email, 2000-character boundary, bot controls, five attempts per trusted IP rolling-hour and 429 retry information pass.
- [x] Original submission retry adds no count. Append-only follow-up references apply only to the same unresolved target within the first-submission 24-hour window. Other cases remain distinct.
- [x] Admin/2FA refusal applies on every operator request. Authorized audited review/enforcement works before intake launches. Merges retain evidence/deadlines.
- [x] Each submission expires at the earliest approved deadline. Follow-ups, retries, reopen and merges never extend it. D192 erases identifying unresolved evidence and audit copies.
- [x] All confirmed behavior above is true through the actual entry points.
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

**Owner completion decision (2026-12-27).** The T07.06 implementation slice is accepted as **code-complete with release acceptance open**, matching the T07.01/T07.03-T07.07 closure pattern. `Status: closed` records implementation closure only; the two unchecked acceptance items above (named deployed/provider/device release evidence, and a green full `pnpm verify` plus final gate record) remain explicitly open. The implementation was committed in `bb961c6` and merged into `spec-7` in `96c4e57`; this closure pass refactored duplicated live-page filters/helpers, fixed missing report catalog copy, added real-Postgres/API/marketing acceptance tests and updated the touched package docs without changing the confirmed product policy.

### Final report - T07.06 Visitor reports and moderation (branch `spec-7`, implementation `bb961c6`, integrated `96c4e57`)

**1. Delivered behavior and entry points.**

- **Config (`@saas/config`).** `packages/config/limits.ts` and `packages/config/lib/types.ts` own the confirmed visitor-report policy: categories `phishing-malware`, `scam-spam`, `impersonation`, `harassment`, `prohibited-content`, `other`; outcomes `no_action`, `link_disabled`, `page_suspended`; 2,000-character details cap; five attempts per trusted IP per rolling hour; 24-hour follow-up window; 90-day receipt retention; 30-day resolution retention; 72-hour operator upcoming-expiry marker; operator reason/destination/contact/token caps and honeypot field name. `packages/config/routes.ts` owns `routes.marketing.report(slug?)` (`/report?slug=...`) plus `routes.api.publicReports()` (`/api/public/reports`) and `routes.api.publicReportToken()` (`/api/public/reports/token`).
- **Contract (`@saas/api-contract`).** `packages/api-contract/lib/abuse-reports.ts` (re-exported at the package root) defines strict `publicReportTokenSchema`, bounded `publicReportInputSchema` (slug, category, optional details/email, optional page/block/link target, optional revision id, separate reported destination, optional follow-up reference, honeypot/timing/Turnstile fields), `publicReportAckSchema`, and the strict `moderation.*` operator schemas for `list`, `review`, `reopen`, `merge`, `erase` and `purgeExpired`. All bounds and vocabularies come from `limits.abuseReports`; no server behavior lives in the contract.
- **Database (`@saas/db`).** Generated migration `packages/db/drizzle/0010_bouncy_korath.sql` (journal entry in the generated meta; not hand-edited) adds `abuse_cases`, `abuse_reports`, `abuse_report_decisions`, non-identifying `abuse_report_totals`, `page_suspensions`, their seven enums, checks, indexes and cascades. `packages/db/lib/schema/abuse-reports.ts` mirrors the schema and `packages/db/lib/live-pages.ts` shares the live published/suspension predicates with `public-pages.ts`. `packages/db/lib/abuse-reports.ts` supplies: live-only `findReportablePageBySlug`; `findPublishedRevisionForReport` accepting only a verified published revision of the same page; idempotent `submitAbuseReport` (advisory lock on the submission-token hash, retry returns the stored acknowledgement, no extra row or total); append-only follow-up grouping only to the same unresolved page/target within 24 hours of the case's first submission; earliest-deadline `expires_at` (90 days from receipt capped by resolution+30 days and creator hard-deletion deadline); operator listing with `upcomingExpiry`; `resolveAbuseCase` with audited actor/time/decision/reason and real `link_disabled` (disable only the reported block's short link) or `page_suspended` (active `page_suspensions` row that hides public reads/redirects) enforcement; `reopenAbuseCase` and `mergeAbuseCases` preserving original rows and deadlines; `eraseAbuseCase`, `scrubExpiredAbuseReports`/`purgeExpiredAbuseReports`, and D192 `eraseAbuseReportsForOwnerInTransaction`/`eraseAbuseReportsForOwner` wired into account-deletion lifecycle (evidence/contact/text/hashes cleared, audit case links nulled, merged children promoted, non-identifying totals kept).
- **Security (`@saas/security`).** `deriveHmacToken` provides deterministic purpose-separated base64url HMAC follow-up references whose stored form is only a SHA-256 hash; existing honeypot, timing-token, Turnstile verification, rate-limit-key and fail-open primitives are reused through the package root.
- **API (`apps/api`).** `apps/api/src/public/reports.ts` and `report-rate-limit.ts` register `GET /api/public/reports/token` (mints strict challenge only for live reportable pages) and `POST /api/public/reports` (strict JSON and native `application/x-www-form-urlencoded` forms): honeypot/timing/optional Turnstile controls, five-attempt rolling-hour limiter keyed on the single trusted Render proxy IP (429 with `retryAfter`/`retry-after`; limiter failure fails open with a warning log), shared email validation, server-side page/revision/target validation against the rendered published revision, verified older published revisions, version-unknown whole-page fallback only when the revision is unverifiable, separately preserved reported destination, idempotent submission-token retry and raced-submission re-read, and no-script HTML acknowledgement/error documents for form mode. `apps/api/src/rpc/moderation-handlers.ts` mounts the real `/api/rpc/moderation/{list,review,reopen,merge,erase,purgeExpired}` operator entry points; every request passes `requireActiveSession` + `requireRole` (`abuseReport` read/review/erase), so anonymous callers, creators and admins without enrolled 2FA are refused, and every action is audited with actor/time/decision/reason only. `src/index.ts` wires the real Postgres port, limiter, timing secret and optional Turnstile secret.
- **Marketing (`apps/marketing`).** `src/pages/report.astro` (`prerender = false`) resolves `/report?slug=...` through `resolveReportPage` in `src/lib/report.ts`: strict public profile snapshot then API challenge via `safeFetch`, strict `no-store` 404/503 states when unavailable, and CSP `form-action` for the configured API origin. `src/components/ReportPage.astro` renders static zero-script SSR markup inside `UtilityLayout`: native POST form with hidden snapshot/challenge fields, honeypot, target select (whole page/block/individual link from the rendered document), configured categories, 2,000-character details, optional email and follow-up guidance; explicit no-form not-found/unavailable states. `src/components/ReportControl.astro` renders the catalog-backed “Report this page” link in the `ProfileLayout` footer slot outside the creator-rendered surface so creator CSS cannot hide it. `src/messages/en.json` provides all `report.*` catalog keys, including the approved prohibited-content policy copy.
- **Closure maintenance.** Removed duplicate live-page filter SQL by sharing `packages/db/lib/live-pages.ts`; split large API/db helpers to satisfy lint/complexity limits; fixed missing `report.*` catalog keys that silently fell back in `ReportPage.astro`; removed unused exports/imports; added the isolated `tests/fixtures/report` Astro app, built-artifact/component tests and footer-control assertion; added `deriveHmacToken` unit cover; documented all touched packages under Rule 11; formatted touched and pre-existing failed files (including a formatting-only `0010_snapshot.json` change); added the knip ignore for the Astro-only report helper. No runtime dependency was added (`package.json`/lockfile unchanged), so existing packages and the standard library cover the slice.

**2. Context read, starting SHA and baseline.**

Read root `AGENTS.md`, `.scratch/stack-reconciliation/decisions_H.md` (Spec 7 confirmed visitor-report policy and open delivery dependencies), `docs/ARCHITECTURE.md` public-delivery/caching paths, `.scratch/spec-7-public-pages-and-links/spec.md`, this ticket, the Testing skill, and `README.md`/`AGENTS.md`/`GLOSSARY.md` for `apps/api`, `apps/marketing`, `packages/api-contract`, `packages/auth`, `packages/config`, `packages/db` and `packages/security`. Closure ran on `spec-7` starting at `908afce` on Node v26.15.0 / pnpm 12.8.1 with local PostgreSQL 18 (`app_test` on `localhost:5432`, committed migrations `0000`-`0010` applied by the database global setup). T07.06 implementation was already integrated at `bb961c6` (merged `96c4e57`). Baseline checks at `908afce` found pre-existing T07.06 format/lint/knip/duplication findings, missing report catalog keys and the checkout-wide `tests/deploy-artifacts.test.ts` failure because `.github/workflows/deploy.yml` is absent; the T07.06 findings were fixed in this closure, while the missing workflow and the known T06.03 Playwright timeouts remain outside T07.06.

**3. Behaviors tested and real seams.**

- `packages/db/tests/abuse-reports.db.test.ts` (**13 tests**, real PostgreSQL 18 via `@saas/db` root exports): case/ack creation with 90-day expiry and idempotent retry without incrementing totals; creator hard-deletion deadline cap and concurrent retry serialization; follow-up grouping within 24 hours only for the same open unresolved page/target, distinct cases otherwise and after resolution/erasure; `link_disabled` only disables the reported block link, `page_suspended` hides the page from public reads/redirects, invalid transitions refused, audited decisions recorded, reopen/merge never extend deadlines; merges preserve submissions/deadlines/follow-up grouping; expiry scrubbing at each row's own deadline with case anonymization only when no unscrubbed reports remain; D192 open-case erasure with no identifying evidence or audit case copies; owner erasure only for the deleting creator with merged-child promotion and retained non-identifying totals; account deletion tightening deadlines and hard-delete erasure; public reportable page lookup excluding non-live/banned/suspended pages; older published revision validation for the same page and rejection of non-published publication rows.
- `apps/api/tests/public-reports.db.test.ts` (**15 tests**, real Fastify `buildApp`/inject + real Postgres port + real contract/security helpers; only the limiter check port and Turnstile network transport are injected doubles): token endpoint mint/no-store/strict query/unknown page/unwired 503; JSON submission at the 2,000-character boundary with stored evidence and deterministic follow-up reference; rejection of oversize details, bad email, unknown fields, invalid categories, empty tokens and malformed JSON without writes; honeypot/timing/Turnstile refusals before page lookup; receipt deadline capped by creator deletion deadline; urlencoded native form acknowledgement/error HTML documents with empty optional fields dropped; retry returns identical acknowledgement with no second row; raced submit failure re-reads stored ack; follow-up append within window; current/older published revision and page/block/link target validation; unknown revision whole-page fallback only; failure of link target on unknown revision and unknown page; five-attempt trusted-proxy rolling-hour rate limit (hashed key, 429 `retryAfter` + `retry-after` header, independent IP, window reset, single trusted hop, spoofed header ignored); limiter exception fails open with warning and still accepts.
- `apps/api/tests/moderation.db.test.ts` (**6 tests**, real Fastify RPC router + real auth/session/role path + real Postgres): anonymous, creator and admin-without-2FA refusal on every operator RPC; admin-with-2FA list including 72-hour `upcomingExpiry` marker and status filtering; audited `link_disabled` disabling only the reported block link; audited `page_suspended` making the page disappear from public lookup; reopen/merge not extending deadlines or dropping evidence; RPC erase of an unresolved case and deadline purge.
- Marketing: `apps/marketing/tests/report.test.ts` (helper helpers/categories/target numbering/config endpoints/catalog-key coverage and snapshot-then-token resolution/outcome mapping), `apps/marketing/tests/report-astro.test.ts` (**3 tests**, isolated Astro build of the production `ReportPage.astro` fixture verifying zero-script native form, hidden snapshot/challenge fields, configured categories, targets, details/email maxlengths, follow-up copy, prohibited-content policy copy, and explicit no-form/noindex not-found and unavailable states), `apps/marketing/tests/profile-astro.test.ts` (footer `data-report-control` link outside `.spr-page`), `apps/marketing/tests/i18n-astro.test.ts` (production page allowlist includes `report.astro`). Targeted final run: **7 files / 114 tests passed** across the marketing report/profile/i18n tests plus `packages/security/tests/hmac.test.ts`, `packages/auth/tests/roles.test.ts` and `packages/config/tests/routes.test.ts`.
- Security: 5 new `deriveHmacToken` tests in `packages/security/tests/hmac.test.ts` (known out-of-band base64url literal, determinism, purpose separation, value/secret binding, URL-safe no padding) — 29 tests in that file; the final targeted run with auth/config tests was **3 files / 86 tests passed** before the marketing files were combined above.
- Final real-Postgres targeted run after all edits: **3 files / 34 tests passed** (`packages/db/tests/abuse-reports.db.test.ts`, `apps/api/tests/public-reports.db.test.ts`, `apps/api/tests/moderation.db.test.ts`).
- Real seams exercised: PostgreSQL 18 transactions/constraints/advisory locks, actual Fastify routes and oRPC router/context/guards, real Clerk-backed session path via test auth harness, real Astro production components built through fixture apps, real `node:crypto` HMAC, config-owned values and package-root imports.

**4. Untested behavior with reasons.**

- Deployed Cloudflare Worker cache HIT/MISS/purge and deployed `/report`/`/@slug` browser behavior: no Cloudflare deployment account or deployed Worker is available locally; local Astro builds and Worker tests are the executable proof (open under `O-S7-02-04`/T07.11).
- Real Turnstile challenge verification and timing-provider behavior against Cloudflare: `TURNSTILE_SECRET_KEY` is not provisioned locally and real provider network calls are not made; API tests inject the `TurnstileFetcher` network transport and verify missing/reject/network-fail branches. Real Turnstile sitekey/secret, browser widget behavior and provider acceptance remain release evidence.
- Full browser Playwright submission of the marketing `/report` form to the deployed API: the production Astro component is compiled and tested as a built artifact, and the API is tested through real HTTP injection with real Postgres, but no Playwright harness serves the real `/report` route end to end against a live API. A real-device/in-app-browser/cross-engine submission flow remains release evidence.
- Full operator admin queue/experience and broader T15 controls: only the minimum audited operator RPC/enforcement path is in T07.06; T15.04 admin UI/experience, any legal-preservation basis, and broader Spec 15 policy remain out of scope/open. No automatic takedown from volume exists.
- T14.01-T14.04 reporting/analytics surfaces for report volume/outcomes: non-identifying operational totals exist in the schema, but collection/reporting UI/contracts and the event catalog surfaces remain open dependencies.
- Limiter capacity/cross-instance behavior in deployed Upstash Redis: tests use the real limiter wrapper with an in-memory rolling-window check port (`LimiterCheck`); no remote Redis/Upstash was contacted, so deployed concurrency/capacity and fail-open telemetry under Redis outage remain release evidence. Local share of the limiter is proven through Fastify requests and keys.
- Legal preservation holds and D192 billing/suppression exceptions beyond non-identifying totals: no applicable Spec 15 legal-preservation decision exists; not invented. Owner erasure preserves only non-identifying operational totals and minimal audit decisions as required.

**5. Assumptions and recorded decisions.**

Applied the confirmed Spec 7 design in `decisions_H.md` (categories, 2,000-character cap, shared email validation, optional contact only for follow-up, five attempts/trusted IP/rolling hour, verified old revisions, version-unknown whole-page fallback, separate reported destination, retry idempotency, append-only 24-hour follow-up grouping to unresolved same target, audited operator merge preserving evidence/deadlines, earliest-deadline retention, 30-day resolution deadline, creator hard-deletion deadline, D192 erasure, non-identifying totals) and D191/D192/D105/D84/D112-D113/D223/D235/D241 constraints. Config-owned implementation bounds (e.g. token/honeypot/operator-list/reason caps) were retained as recorded config policy; no new product threshold was invented during closure. The trusted proxy hop is the existing D85 single Render hop (`trustProxy: isTrustedProxyHop`), so `request.ip` is the limiter identity; retries consume the rolling-hour attempt budget while not creating rows or incrementing operational totals. The operator RPC route paths are the mounted Fastify paths `/api/rpc/moderation/...` (contract procedure paths `/moderation/reports/*` are mapped by the router). The public form is rendered only when both the strict public snapshot and API-issued challenge are available; unavailable/failed challenge returns a no-form 503 state. No stub flags needed clearing (all touched packages already `stub: false`); no new runtime dependency was added.

**6. Third-party fakes and limits.**

No production endpoint or internal service is mocked. Real dependencies: PostgreSQL 18 (`app_test` local container), Fastify app/router, oRPC contract handlers, `@saas/auth` session/role guards (with the repository's real test auth harness), `@saas/security` crypto/rate-limit/timing/honeypot/ Turnstile helpers, `safeFetch`-backed marketing snapshot/token fetcher (tests inject `ProfileFetcher` responses for network isolation), real Astro builds of production components in isolated fixture apps. Third-party/infrastructure doubles used only at the unavailable external boundary: the public-report `LimiterCheck` sliding-window store (in-memory test port instead of remote Upstash) and the Turnstile `TurnstileFetcher` transport (deterministic provider response instead of live Cloudflare network). DB tests use real Postgres transactions; no DB mocks. Playwright was not used to submit the report form (see section 4).

**7. Mutation scores, survivors and disables.**

No Stryker disables or threshold changes were added in this closure. Applicable gates run on `spec-7` after the closure changes:

- `pnpm mutation:security` → **passed, 91.85% total / 93.50% covered** (825 killed, 9 timeout, 58 survived, 16 no coverage, 47 runtime errors; break threshold 90). `packages/security/lib/hmac.ts` scored **93.94%** (31 killed, 2 survived, 0 no coverage). The two `hmac.ts` survivors are: (a) `const UTF8 = "utf8"` → `""` (effectively equivalent under Node's default UTF-8 encoding argument), and (b) `const HEX_ONLY = /^[0-9a-f]+$/i` → `/[0-9a-f]+$/i` (removing the start anchor is a genuine survivor; existing tests reject non-hex suffixes but do not exercise a non-hex prefix before a valid hex suffix). The gate passes at 91.85% ≥ 90%; the genuine `HEX_ONLY` survivor is recorded for follow-up rather than weakening production code. (Other `security` survivors are pre-existing across bot/encryption/ip/ssrf/webhooks/etc. and unchanged by T07.06.)
- `pnpm mutation:auth` → **passed, 100.00%** (173 killed, 0 survived; `guards.ts` and `password-policy.ts`; break threshold 100). `requireRole` 2FA refusal behavior is covered; no survivors.
- `pnpm mutation:config` → **passed, 97.99%** (244 killed, 5 survived, 1 error; break threshold 90). The five survivors are pre-existing `public-cache.ts:65` comparator-ordering mutants (cache-key normalization, unchanged by T07.06) and one `plans.ts` module-load runtime error (3 killed); `packages/config/limits.ts`/`routes.ts` changes are policy constants/builders with no surviving T07.06 mutant.
- `pnpm mutation:db` → **passed, 100.00%** (104 killed, 9 timeout, 0 survived, 0 no coverage; break threshold 100). The repository's `packages/db` Stryker target mutates `retry.ts`, `pool.ts`, `owned-by.ts` and `seed-guard.ts` only; `packages/db/lib/abuse-reports.ts` and deletion/rate-limit code are not in the db mutation target and are covered by the real-Postgres suite above. `packages/errors` was unchanged, so no error-package mutation gate applies.

**8. Exact commands and outcomes.**

Run on `spec-7` after `908afce` on Node v26.15.0 / pnpm 12.8.1 (closure changes uncommitted at verification time):

- `pnpm format:check` → **passed** (all matched files use Prettier code style).
- `pnpm syncpack:lint` → **passed** (no issues found); `pnpm peers check` → **passed** (no peer dependency issues).
- `pnpm typecheck` → **passed, 14/14 tasks**.
- `pnpm lint` → **passed** (exit 0, `oxlint --type-aware --deny-warnings .`).
- `pnpm lint:urls` → **passed**; `pnpm lint:structural` → **passed**; `pnpm lint:boundaries` → **passed (798 modules, 3051 dependencies)**; `pnpm lint:duplication` → **passed (0 clones)**; `pnpm knip` → **passed (exit 0; 5 pre-existing configuration hints)**.
- `pnpm test` → **failed: 1 file failed / 190 passed (191), 2438 passed / 2 failed tests (2440)**; both failures are the pre-existing `tests/deploy-artifacts.test.ts` cases (`ENOENT .github/workflows/deploy.yml` absent from this checkout). No T07.06/touched test failed in the full run.
- Final targeted run after all edits: `pnpm exec vitest run packages/security/tests/hmac.test.ts packages/auth/tests/roles.test.ts packages/config/tests/routes.test.ts apps/marketing/tests/report.test.ts apps/marketing/tests/report-astro.test.ts apps/marketing/tests/profile-astro.test.ts apps/marketing/tests/i18n-astro.test.ts` → **7 files / 114 tests passed**.
- Final real-Postgres run: `TEST_DATABASE_URL=postgres://app:app@localhost:5432/app_test pnpm exec vitest run --project database packages/db/tests/abuse-reports.db.test.ts apps/api/tests/public-reports.db.test.ts apps/api/tests/moderation.db.test.ts` → **3 files / 34 tests passed**.
- `pnpm build` → **passed, 3/3 tasks** (Astro build emitted one existing invalid `_headers` rule warning; build succeeded).
- `pnpm test:e2e` → **failed: 393 passed, 2 failed, 10 skipped (405 tests, 19.5m)**; both failures are the same pre-existing/environment-dependent T06.03 keyboard-registration Playwright timeout on desktop and mobile (`e2e/editor.spec.ts:588`), unrelated to T07.06 and not re-run (per D63).
- `pnpm mutation:security` → **passed, 91.85%** (825 killed, 9 timeout, 58 survived, 16 no coverage, 47 errors; break 90); `pnpm mutation:auth` → **passed, 100.00%** (173 killed, 0 survived); `pnpm mutation:config` → **passed, 97.99%** (244 killed, 5 survived, 1 error; break 90); `pnpm mutation:db` → **passed, 100.00%** (104 killed, 9 timeout, 0 survived).
- `pnpm verify` as the single full command is **not claimed green** because its `test` step fails on the missing `.github/workflows/deploy.yml` tests and its `test:e2e` step fails on the two pre-existing T06.03 timeouts; every other gate step passed individually as listed above.

**9. Standards/spec review findings and resolutions.**

Closure review of the integrated T07.06 tree found and resolved the following:

1. **Duplicate live-page filter SQL** in `public-pages.ts` and `abuse-reports.ts` risked drift and triggered duplication lint when combined with T07.06; extracted `activePageSuspensionFilter`, `livePublishedRevisionJoin` and `livePublishedPageFilter` into `packages/db/lib/live-pages.ts` and re-exported through `@saas/db`, with both public page and report lookups sharing them.
2. **Formatting/lint/knip failures in T07.06 files** (including large functions/complexity in reports/moderation helpers and unused exports `ApiMessageKey`/`reportRateLimit`): refactored reports/moderation/marketing helpers, removed dead exports, added no-magic-number/max-lines test-file lint allowances per repository style, and added the `apps/marketing/src/lib/report.ts` exports ignore because Astro consumes it and Knip cannot follow `.astro` imports.
3. **Missing `report.*` catalog keys**: `ReportPage.astro` referenced keys absent from `apps/marketing/src/messages/en.json` and silently rendered the fallback “Information is currently unavailable.” Added the missing catalog entries including the approved prohibited-content policy copy, switched the component to the existing policy key, and added a catalog-key regression test that fails on any missing referenced `report.*` key.
4. **Report route page allowlist and footer-control proof**: added `report.astro` to `i18n-astro.test.ts`'s production page set, and added the built `profile-astro.test.ts` assertion that `data-report-control` renders after `.spr-page` with the configured `/report?slug=asha` link.
5. **Report component artifact coverage**: added isolated `tests/fixtures/report` Astro app and `report-astro.test.ts` to compile the production component and assert the zero-script native form fields/limits/categories/no-form states; no production route moved into fixture code.
6. **Incorrect documented operator paths**: README/AGENTS references to `/moderation/reports/*` were corrected to the mounted `/api/rpc/moderation/{list,review,reopen,merge,erase,purgeExpired}` paths; contract procedure route paths stay in the contract.
7. **`deriveHmacToken` had no direct unit tests**: added five tests with an out-of-band literal, determinism, purpose/value/secret separation and URL-safe encoding.
8. **Pre-existing formatting drift**: ran Prettier on touched files and kept the formatting-only `packages/db/drizzle/meta/0010_snapshot.json` diff (HEAD version failed `prettier --check`; no generated schema semantics changed). No hand edits to generated migrations.
9. **No new runtime dependency**: verified `package.json`/lockfile unchanged; no dependency justification was required for this closure beyond reusing existing packages. **Known residual**: `hmac.ts` `HEX_ONLY` start-anchor survivor, full deployed/provider/browser evidence, and full gate pre-existing failures are recorded rather than hidden.

**10. Approved deviations.**

None approved. Local limitations/records carried forward, none changing the delivered local T07.06 behavior:

- The `hmac.ts` `HEX_ONLY` start-anchor mutation survivor remains (gate passes at 91.85%; add a non-hex-prefix test or fix regex in a follow-up security hardening change if desired).
- `packages/db` Stryker coverage remains limited to `retry.ts`, `pool.ts`, `owned-by.ts` and `seed-guard.ts`; T07.06 db behavior is covered by real-Postgres tests rather than Stryker.
- The Playwright report form flow is not implemented; local proof is the built Astro component fixture plus real Fastify/Postgres API tests.
- Public report intake is wired in the production API when env secrets exist, while the full operator UI/queue is T15.04; the minimum audited operator RPC/enforcement workflow is present and guarded, and intake launch/UI rollout remains a release dependency.
- Full `pnpm verify` remains non-green on the two unrelated pre-existing failure groups recorded in section 8.

**11. Open release dependencies and evidence links.**

See `.scratch/stack-reconciliation/decisions_H.md#t0706-visitor-reports-and-moderation-delivery-dependencies-2026-12-27` and the local completion verification addendum below. Open items: deployed Cloudflare HIT/MISS/purge and deployment proof (`O-S7-02-04`/T07.01/T07.11); real Turnstile provider verification and timing-provider/browser evidence; provider/device/cross-engine report submission proof (real marketing `/report` to live API); T14.01-T14.04 report volume/reporting surfaces; T15.04 full admin queue/experience and any legal-preservation decision; deployed Upstash/Redis limiter capacity/cross-instance proof; full `pnpm verify`/Playwright environment where the missing deploy workflow and T06.03 timeouts remain. Local evidence attached in this ticket: real-Postgres/API suites (34 tests), marketing built-artifact/helper/template suites (7 files / 114 tests with security/auth/config checks), focused Hmac/role/config tests, mutation logs/scores in section 7, and exact command outcomes in section 8.
