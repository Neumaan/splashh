# 01: Spec 2 — Core packages

Status: ready-for-agent
Category: enhancement
**Blocked by:** Spec 1 (closed, commit `8442647`). Everything else is in the spec.
**Milestone:** M0
**Source spec:** `.scratch/spec-2-core-packages/spec.md`
**Source tickets:** `docs/saas/phase-one-tickets.md` §7 (T02.01–T02.07)
**Source decisions:** `.scratch/stack-reconciliation/decisions.md` — the 44 Spec 2 decisions in force: D76–D82, D84–D87, D89, D91, D93, D95–D106, D108–D118, D156–D162; plus D119, D123 and D140 for the config values they place in `@saas/config`, and the inherited pins D8, D22, D28, D38–D48, D60, D66–D73, D93, D104, D111, D132, D136–D139, D150
**Architecture:** `docs/ARCHITECTURE.md` §3, §4, §7, §8 (the only architecture document)

---

## Source of truth (read before anything else)

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** For each question, the recorded answer is the one in force. Where a ticket and a decision disagree, the decision wins; where the decision log is silent, the ticket's scope item stays exactly as written.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** §3, §4, §7.2 and §8 carry the settled decisions in readable form. It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. `docs/saas/architecture (4).md` is a source document, not "the architecture doc"; `docs/ARCHITECTURE.md` is.
4. **This ticket and its spec describe the work.** They never override 1–3. If they appear to, the higher source is right and this ticket has a bug: record it and fix it.

The Spec 2 frontier in `decisions.md` is empty. This ticket records only the answers in force; `decisions.md` is the source if a detail is missing here.

---

## What to build

Encode every settled Spec 2 decision as a typed, testable value in the shared packages, and prove it with pure tests plus the guardrail harness Spec 1 seeded.

When this ticket is done:

- `@saas/config` exposes five root entries — `site`, `plans`, `routes`, `limits`, `defaults` — with all values from the decision log, validated by `as const satisfies` and Vitest invariants. Changing the product name changes interface, emails and metadata with no other code change.
- Each app validates its environment at boot; a missing required key stops startup and prints only its name. Optional keys turn their feature off. `.env.example` and the schemas cannot drift.
- `@saas/errors` owns one closed `ErrorCode` union and one code→status→meaning→retryable table, the `details` shapes and the corrected SQLSTATE map. No driver text reaches a client.
- `@saas/security` adds sensitive-field encryption, the form timing token and structured SSRF-block logging. The existing `fetchUserUrl` guard is confirmed against every acceptance case.
- Rate-limit and bot-protection primitives exist as functions: the HMAC-salted key builder, sliding-window wrapper, 429 result, fail-open behaviour, honeypot/timing-token pair and Turnstile verifier. No Fastify hook is mounted here.
- The role contract is a closed `creator | admin` union with the capability matrix, plus the shapes of `requireRole` and `requireOwner`. No Better Auth wiring, no database, no admin endpoint.
- `tests/guardrails/` gains the six fixtures for the rules this spec introduces, and each is observed failing.

This is one ticket because all seven source tickets are the same deliverable seen from different angles: the typed vocabulary the rest of the product imports. Splitting them would let a half-built config ship while every other package still hardcodes values. The work is also a hard dependency chain — config first, then environment/errors/security, then rate limits and roles, then the proof — so separate tickets would buy no parallelism.

This ticket builds **no product feature**. No application code, no database schema, no mounted HTTP route, no UI.

---

## Why this ticket exists

Spec 1 made the repository safe for agents to work in. It did not give them anything to build against. Every product-facing rule still lives in prose: "no hardcoded URL", "rate limits come from config", "errors use the shared vocabulary", "crypto comes from `@saas/security`".

- `@saas/config` is `export {}` with `stub: true`. There is no single place to change a name, domain, plan, route or limit.
- `@saas/errors` and `@saas/security` have real but incomplete implementations: the closed code table, 413/415, `details` shapes and corrected SQLSTATE map are missing, as are encryption, the timing token and the SSRF block log.
- Three `.env.example` files exist but nothing validates them; a missing key is discovered at the first failed request.
- Rate-limit, bot and role rules are decisions without functions, so the first public write route in Spec 4 would invent its own.

A decision that exists only in a document is a decision the next agent will re-make. This ticket turns the 44 settled decisions into typed values with tests.

---

## Before you write anything: gather context (mandatory)

Do not start implementing from this ticket alone. Work through this list in order and keep notes.

1. **Load the `tdd` skill** and drive every slice red → green → refactor. Load the `testing` skill before writing any test. Load `code-review` over the finished diff. If your agent setup names these differently, follow the local convention and say why in your report.
2. **Read the decisions that bind this ticket** in `.scratch/stack-reconciliation/decisions.md`:
   - Spec 2: D76, D77, D78, D79, D80, D81, D82, D84, D85, D86, D87, D89, D91, D93, D95–D106, D108–D118, D156–D162.
   - Inherited: D8 (no package build step), D22 (`errors` is a leaf), D28 (`ky` only), D38 (strictness in the base config), D39 (deep modules), D43 (root export targets), D45 (static budgets), D46/D48 (property and type tests), D60 (Node 26), D66/D93 (guardrail harness grows here), D67 (`stub` until real), D69 (README contract), D73 (MSW only), D104 (closed ast-grep set), D111 (URL scanner only), D132/D147 (transport stays in the API), D135 (flag split), D136, D138, D139, D150.
3. **Read `AGENTS.md` at the repo root.** It carries the map, the 15 rules, the pins and the working rules.
4. **Read `docs/ARCHITECTURE.md` §3, §4, §7.2 and §8.** When it is silent, read the relevant source under `docs/saas/`.
5. **Read the full spec** at `.scratch/spec-2-core-packages/spec.md`. It is the authoritative detail: current state, all seven tickets, the decision table, the four test seams, the 12 phases, the traps and the precedence.
6. **Read the local `README.md`, `AGENTS.md` and `GLOSSARY.md`** of every app and package you touch. They are short. Note that `packages/errors/GLOSSARY.md` and `packages/security/GLOSSARY.md` already describe the target design (error registry, Seal/Open/Key ring) ahead of the code — they are not evidence it exists.
7. **Run the baseline** and record the output:
   - `git status` and `git log --oneline -5`
   - `node --version` and `pnpm --version`
   - `pnpm verify`
   - `pnpm mutation` if the machine allows

**Stop-and-ask rule.** If a requirement is unclear, or a decision belongs to the owner, record it in `.scratch/stack-reconciliation/decisions.md` as an open item with the ticket ID it blocks and stop. Never hard-code a guess. If two documents disagree, apply the precedence at the top of this ticket. The Spec 2 frontier is empty, so a new question is a genuine gap, not a re-litigation.

---

## What is already done (do not rebuild)

Verify each item before assuming it is done; the repo moves. If something here is missing, say so in your report rather than silently rebuilding it.

| Area              | Already in place (from Spec 1)                                                                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace         | pnpm 12.8.1, Node `>=26`, 13-step `pnpm verify`, Lefthook, Renovate, `.npmrc`, `tests/guardrails/` with fixtures and a meta-test                                                                                                                            |
| `@saas/config`    | Empty `index.ts` (`export {}`), one `exports` entry, `stub: true`, three doc files. **No entries, no values, no tests**                                                                                                                                     |
| `@saas/errors`    | `AppError` + subclasses, `assertFound`, `safeFetch` (ky, 8 s, GET-only retries), `safeTry`, `pgCode`, `sanitizeDatabaseError`; `errors.test.ts`, `properties.test.ts`, `types.test.ts`. `ky` is its only runtime dep. `stub: true`                          |
| `@saas/security`  | `isPublicAddress`, full `fetchUserUrl` guard, `assertSafeUrl`, `SsrfError`/`SsrfReason`, HMAC `safeEqual`/`verifyWebhookSignature`, `newToken`, `newShortcode`, security headers; eight test files, `expect-type`, fast-check, Stryker at 90%. `stub: true` |
| `@saas/auth`      | Only `isPreviewHost` plus three test files; `stub: true`. The manifest already declares config, db, Upstash and Better Auth, none wired                                                                                                                     |
| Other packages    | `api-contract` strict-objects test; `db` retry test; `email`, `ui` and apps are shells. All have the three docs and the two `AGENTS.md` headings                                                                                                            |
| Environment       | `apps/{api,web,marketing}/.env.example` exist. The API example names `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEYS`/`SENSITIVE_DATA_KEY_ID`, Resend and Dodo keys. Nothing validates them                                                                         |
| Guardrail harness | Fixtures for lint, format, types, boundaries, URLs, structural rules (including `hand-crypto.ts` and `literal-route.tsx`), duplication, knip, peers, docs; eight ast-grep rules including `no-hand-written-crypto` and `no-literal-route`                   |
| Docs              | `docs/ARCHITECTURE.md` §3/§4/§7.2/§8 already restate the settled decisions; `docs/adr/` holds ADRs 0001–0009 plus the template                                                                                                                              |

**Not yet present:** `src/env.ts` in any app, `docs/secrets.md`, any config entry, `codes.ts`, encryption, timing token, SSRF block log, rate-limit code, Redis shim, role model, and four of the six new guardrail fixtures. All eight product packages (and the template) still carry `stub: true`.

---

## What remains (the work)

Every item below is in scope. Work in the order given in **Execution order**; each phase must leave `pnpm verify` green.

### T02.01 — `@saas/config`

**Requirement:** LOC-01, BIL-02.

- [x] Create the five root entries (`site`, `plans`, `routes`, `limits`, `defaults`) and private `lib/`; expand `exports` to the five root subpaths. Targets stay root files (D43). Clear `stub` when the invariants pass.
- [x] Write `site.ts` with D95/D108/D156–D158: `Splashh`, canonical `https://splashh.me`, `app.`/`api.`, `www` redirect, `support@splashh.me`, no social links, tagline `"Everything you are, in one place."`, sender name `Splashh` for both mail types, default `en`, supported `["en"]`. All are config values.
- [x] Write `plans.ts`: plan key and display name (`pro` / `Pro`, title-cased key from D75), intervals, the two Dodo product-id env names (`DODO_PRODUCT_ID_PRO_MONTHLY` / `DODO_PRODUCT_ID_PRO_YEARLY`), D76/D97/D98/D109/D115 quotas and a pure `entitlementsFor(planId)`. Prices and interval values live here; the displayed price, interval and tax/FX label copy is resolved through the message layer, with Spec 5 owning the translated strings. Hard block at the write, warn at 80%, UTC month reset; subscribers = active + pending, marketing mail only, versions per page, quizzes and event types per creator.
- [x] Write `routes.ts`: typed builders by surface only for routes whose files exist; `reservedSlugs` for unbuilt names; D96 slug rules and reserved list, matched exactly and case-insensitively; `/@{slug}` is the public namespace.
- [x] Write `limits.ts`: every numeric family — rate limits per route, per-IP ceilings, `limits.budget` (250K/75K/75K/50K/50K, alerts 70/90) plus `limits.budget.inngest` (50,000/month, alerts 70/90, revisit 25,000/month, D119), `limits.analytics.clickBuffer` (60 s / 6 h), `limits.ops` retention and alert thresholds (`webhook_events` 30 days, `audit_log` 2 years, 70/90 alerts; D123/D140), upload sizes, block counts, text lengths, new-account sending, pause thresholds, grace period, export time and `/l/:code` max. Reminder timing is in `defaults.ts` (D77), not here. Settled values from D160/D161/D162 plus D119/D123/D140; quotas stay in `plans.ts`.
- [x] Write `defaults.ts`: double opt-in, one 12-hour reminder, 8-hour confirmation TTL, timing-token bounds, badge on and removable with its link from `site.ts`, analytics retention (lifetime, `null`, D98) and the D135 static product flags.
- [x] Add the D135 flag split: static product flags in `defaults.ts`; runtime switches belong to the Spec 3 `settings` table, which this ticket does not create.
- [x] Add Vitest invariants: unique paths, leading slash, no trailing slash except `/`, reserved names disjoint from route segments, positive integers, unique plan ids, lowercase URL-safe slugs. Assert concrete expected values, not just "all unique".
- [x] Add the route-file-on-disk test (marketing routes → `apps/marketing/src/pages/**`, app routes → route modules).
- [x] Add the product-name test: change the name in a fixture copy of `site.ts`, build, grep the built output for old and new name. Do not assert on source text.
- [x] Keep config a leaf: no workspace imports, no Node APIs, no runtime validator.

### T02.02 — Typed environment and secrets

- [x] Add `src/env.ts` per app with `@t3-oss/env-core`, `emptyStringAsUndefined: true`, API unprefixed / marketing `PUBLIC_` / web `VITE_`.
- [x] Required API keys: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENSITIVE_DATA_KEYS`, `SENSITIVE_DATA_KEY_ID`, `RATE_LIMIT_SALT`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `DODO_PAYMENTS_WEBHOOK_KEY`; `SENTRY_DSN` required in production.
- [x] Optional keys that disable their feature: Google client id/secret, `DODO_PAYMENTS_API_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`/`DODO_PRODUCT_ID_PRO_YEARLY` (optional at M0, required when Spec 13 mounts checkout), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (D159). The R2 and Cloudflare names are the ticket's engineering shape (no product decision fixes them) and each appears in `docs/secrets.md`. Absent Turnstile keys mean Turnstile is off; fail-closed applies only when enabled.
- [x] Make the API fail at boot on a missing required key, printing only the key name. Never log a value. `/health` reports booleans, never values.
- [x] Add the `.env.example` parity test per app: every schema key appears, every variable has a one-line description, no committed secret value.
- [x] Write `docs/secrets.md`: inventory, owner, rotation cadence, leak response. Do not add a hosted sync service or a rotation ADR. Keep gitleaks as the only scanner.
- [x] Add tests for missing, malformed, valid and empty-string environments at each app's schema seam; never mutate real `process.env`.
- [x] Keep `no-raw-process-env`. Inject the environment object into schema factories in tests.

### T02.03 — `@saas/errors`

- [x] Replace the union/status switch with one table in `lib/codes.ts`: closed codes `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `UPSTREAM_UNAVAILABLE`, `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `INTERNAL`; code → status → meaning → retryable.
- [x] Correct SQLSTATE: `23505`→409, `23503`→409, `23502`/`23514`→400, `23P01`→409, `40001`/`40P01`→503 retry, `57P01`→503 with exactly one retry. `lib/sqlstate.ts` currently maps `23503` to bad request.
- [x] Add `details` types: validation `{ fields: [{ path, code }] }`, quota `{ dimension, limit, used, resetsAt }`, rate limit `{ retryAfter }`, upstream `{ provider, retryable }`. No driver text or raw values.
- [x] Keep the envelope shape as types/helpers here with `x-request-id`; do not add a Fastify reply mapper. Transport mapping stays in `apps/api` (D132, D147).
- [x] Keep `assertFound`, `safeTry`, `safeFetch` and their `expect-type` assertions; add a type assertion for the closed `ErrorCode` union. Test each code, each SQLSTATE mapping and `safeFetch`'s retry-only-GET rule. Keep the package a leaf with `ky` only.

### T02.04 — `@saas/security` utilities

- [x] Add the encryption module behind a root export: AES-256-GCM, HKDF-SHA256 purpose keys from a 32-byte master, envelope `sp1.<keyId>.<purpose>.<iv>.<tag>.<ct>`, AAD `userId:field:purpose`, key ring `SENSITIVE_DATA_KEYS` + `SENSITIVE_DATA_KEY_ID`, lazy re-encrypt on read, typed `DecryptionError`.
- [x] Add the ADR for the encryption design from the decision log. Do not redesign it. Keys are passed in by the caller; the package never reads `process.env`.
- [x] Add tamper, wrong AAD, wrong key, wrong purpose and truncation tests, plus round-trip property tests. Keep the 90% Stryker gate.
- [x] Add signed token helpers for the ticket's later consumers — booking links, unsubscribe, confirmation and lead-magnet downloads — carrying payload, expiry, purpose, signature and a unique `jti`. Verify a token fails after expiry, with a wrong purpose or if altered. Single-use enforcement (a used-id store) belongs to Specs 4/9/12; Spec 2 supplies and tests the unique id. This is separate from the form timing token.
- [x] Add the signed timing-token helper with 2 s minimum fill and 30 min maximum age, bounds from `defaults.ts`, signing key injected by the caller.
- [x] Add the structured SSRF block log at every rejection reason: `{ reason, host, resolvedIp, actorId?, linkId?, requestId }`, never a URL or body. Sentry gets a breadcrumb.
- [x] Add a clear user agent and named protocol constants (HTTP status bounds, redirect bounds, byte cap) to the guarded fetch.
- [x] Verify random helpers are exported from the root entry; add `randomInt` if missing. Keep HMAC, `timingSafeEqual`, tokens and nanoid short codes intact.

### T02.05 — SSRF verification

**Requirement:** PGE-14.

- [x] Run every acceptance case against the existing guard: `http://`, `127.0.0.1`, `169.254.169.254`, `[::1]`, a hostname resolving to private; public→private redirect; fourth redirect; oversized response; DNS rebinding. Add only what is missing.
- [x] Assert a block log contains no URL or response body, and that `fetchUserUrl` remains the only path to a user-supplied URL. No allowlist.
- [x] Update `packages/security/README.md` and `GLOSSARY.md`.

### T02.06 — Rate limiting and bot protection

**Requirement:** PLT-03.

- [x] Build the key builder: route + HMAC-SHA256 of IP or email under `RATE_LIMIT_SALT`, truncated, + user/email/creator id + form id. No raw IP or email in Redis or Postgres. All four primitives — key builder, sliding-window wrapper, fail-open wrapper and 429 result — live in `@saas/security`, whose `AGENTS.md` already owns rate-limit primitives.
- [x] Build the sliding-window wrapper around `@upstash/ratelimit`, reading every ceiling and window from `limits.ts`. No Fastify dependency.
- [x] Build the fail-open wrapper: Redis error → Sentry error + throttled warning → allow the request.
- [x] Build the 429 result with `Retry-After` seconds and `RATE_LIMITED`, generic message, no `X-RateLimit-*` headers.
- [x] Build the honeypot, timing-token and Turnstile-verifier helpers using `safeFetch`. The form call sites are sign-up, signup forms, booking, quiz and contact; Turnstile is on dashboard sign-up/sign-in/reset, fail-open on siteverify network error/timeout (2–3 s) and fail-closed on a missing or invalid token. No captcha on creator pages, no Cloudflare edge rate rule and no Bot Fight Mode. The Turnstile verifier imports `safeFetch` from `@saas/errors`; confirm the boundary rule and record the dependency in the PR (D54).
- [x] Add `redis:7-alpine` plus `serverless-redis-http` (fallback `uprest` if Lua scripts fail) to `docker-compose.yml`, digest pinned, dev and CI only. Point `UPSTASH_REDIS_REST_URL` at it locally and in CI.
- [ ] Add Redis integration tests for window boundaries, key isolation and absence of raw identity data. Add the abuse/flood script under `scripts/`. (Flood script done; Redis tests blocked — O-S2-01.)
- [x] Leave the Fastify `preHandler` to Spec 4 and `/api/auth/*` to Better Auth's `rateLimit.storage`. Do not double-count.

### T02.07 — Role checks

- [x] Define the closed `creator | admin` union and the D118 capability matrix as pure data with a permission check over (role, resource, action), including the D105 banned-creator 404. Put them in `packages/auth/roles.ts`, a root entry exported as `@saas/auth/roles`, importing nothing, so `apps/web` can read it without pulling Better Auth or the database; `index.ts` keeps the Node-only configuration.
- [x] Define the signatures of `requireRole` and `requireOwner` and unit-test every role × resource × action combination, including negatives (creator → admin action, admin → another creator's data without an override).
- [x] Do not open a database connection, import Better Auth or mount an admin route. Record in `packages/auth/AGENTS.md` that the real helpers land there in Spec 4; this ticket fixes the contract only.

### Cross-cutting

- [x] Add the six new guardrail fixtures from spec §6.9 (`no-hand-written-crypto`, `no-literal-route`, config invariants, env parity, unscoped query, real-package import smoke) with per-tool excludes. Two ast-grep rules and their fixtures already exist from Spec 1 — verify, do not duplicate.
- [x] Observe each fixture failing on the broken case and passing on the clean one; the meta-test passes the fixture path directly.
- [x] Update every touched package's `README.md`, `AGENTS.md` and `GLOSSARY.md`; add `## Config keys` where env is read.
- [x] Clear `stub` flags only where acceptance passes. Justify each new runtime dependency in the PR (D54): why not the standard library or an existing package, bundle cost, maintenance signal.
- [x] Run `pnpm verify` and `pnpm mutation`; record the final report below.

---

## Decisions that bind this ticket

These are not suggestions. The "Action" column is what this ticket must do.

| ID          | Decision                                                                           | Action                                                      |
| ----------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| D76         | Quotas 5,000 / 20,000 / 20 / 10 / 50, CSS+embeds+fonts on, 1 seat, pages unlimited | `plans.ts`; hard block, warn 80%, UTC reset                 |
| D77         | Double opt-in, one 12-hour reminder, 8-hour confirmation TTL                       | `defaults.ts`                                               |
| D78         | Five config root entries, `lib/` implementation, no barrel                         | Shape the package                                           |
| D79         | Typed route builders; route-on-disk test                                           | Only declare routes whose files exist                       |
| D80         | `as const satisfies` + invariants; no runtime validator                            | Validate config without a dependency                        |
| D81         | Per-app `env.ts`, prefixes, fail-fast, `.env.example` parity                       | Build the three schemas                                     |
| D82         | Platform-native secrets + `docs/secrets.md`                                        | No hosted sync, no rotation ADR                             |
| D84         | Roles creator + admin; `requireRole` in `packages/auth`                            | Contract now; implementation Spec 4                         |
| D85         | Rate limits API-only, salted key                                                   | Functions only; hook is Spec 4 (D131)                       |
| D86         | Better Auth owns `/api/auth/*`; our functions own public forms                     | Both strict and burst values in config                      |
| D87         | 429 + `Retry-After`, fail-open, budget in config                                   | Clicks use the three-tier buffer; PAYG before beta if tight |
| D89 / D100  | Sensitive-field encryption, approved                                               | Implement as written; add the ADR                           |
| D91         | Salted keys; structured SSRF log; no allowlist                                     | No raw IP in Redis or logs                                  |
| D93         | The guardrail harness grows in Spec 2                                              | Extend `tests/guardrails/`                                  |
| D95         | Apex canonical, `/@{slug}`, `www` 301, no second domain                            | URLs from `site.ts` and `routes.ts`                         |
| D96         | Slug 3–30, `a-z0-9-`; brand/impersonation/system reserved list                     | Exact, case-insensitive matching                            |
| D97         | $5/mo, $48/yr, inclusive FX, tax-inclusive, two product ids                        | Config labels, not code                                     |
| D98         | No custom domains; lifetime retention; per-creator limits                          | Keep domain fields out                                      |
| D99         | Timing token 2 s / 30 min                                                          | Honeypot stays                                              |
| D101        | No Cloudflare edge rate rule                                                       | API stays unproxied                                         |
| D102        | Turnstile fail-open on network error, closed on bad token                          | Sign-up, sign-in, reset                                     |
| D103        | Error registry table, 413/415, details shapes, `x-request-id`                      | Transport stays in `apps/api`                               |
| D104        | Final guardrail fixture list                                                       | Skip number and quota lint rules                            |
| D105        | Banned creator 404, cache purged                                                   | Record in the role matrix                                   |
| D106        | `serverless-redis-http` first, digest pinned                                       | Dev and CI only                                             |
| D108        | `site.ts` values                                                                   | Only these plus D156–D158                                   |
| D109        | `teamSeats: 1`, no team feature                                                    | No invitation code                                          |
| D110        | gitleaks is the secret scanner                                                     | No new tool                                                 |
| D111        | `lint:urls` is the only URL check                                                  | No second rule                                              |
| D112        | Clicks in memory → Upstash (60 s) → Postgres (6 h)                                 | Config holds the intervals                                  |
| D113        | `limits.analytics.clickBuffer`                                                     | Two knobs, fixed tiers                                      |
| D114        | Per-IP ceilings and store choice in config                                         | Burst protection, not the product limit                     |
| D115        | Custom domains out of phase one                                                    | No field in `plans.ts`, no UI                               |
| D116        | 250K/75K/75K/50K/50K, alerts 70/90                                                 | `limits.budget`                                             |
| D117        | Badge on and removable                                                             | `defaults.showBranding`, `defaults.brandingRemovable`       |
| D118        | Full creator/admin capability matrix                                               | Pure contract now; Spec 4 wiring                            |
| D131        | Rate-limit `preHandler` deferred to Spec 4                                         | No Fastify dependency here                                  |
| D132 / D147 | oRPC error channel and browser-safe contract                                       | Transport mapping in `apps/api`                             |
| D135        | Static flags in config; runtime switches in `settings`                             | Config half in `defaults.ts`; no table here                 |
| D136        | No separate keep-warm cron Worker                                                  | Do not build one                                            |
| D138        | Real test Postgres; unit and DB suites separable                                   | Not created here; Spec 3                                    |
| D139        | `ownedBy` helpers; unscoped-query test                                             | Fixture table proves the test can fail                      |
| D144        | Resend, Dodo and env-name corrections                                              | Use the names in this ticket                                |
| D150        | GitHub Free private governance                                                     | No effect on this ticket's code                             |
| D156        | Tagline `"Everything you are, in one place."`                                      | Config value in `site.ts`                                   |
| D157        | Sender name `Splashh` for both mail types                                          | Config value in `site.ts`                                   |
| D158        | Default `en`, supported `["en"]`                                                   | Config values in `site.ts`                                  |
| D159        | `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`, optional                            | Absent → off; fail-closed only when enabled                 |
| D160        | 5/10/2 MiB uploads, 100 blocks/page, text 60/80/160/40                             | Config values in `limits.ts`                                |
| D161        | 50 emails/day first 7 days; pause ≥10% bounce over ≥100 sends                      | Config values in `limits.ts`                                |
| D162        | 14-day deletion grace; 1-hour export                                               | Config values in `limits.ts`                                |

Inherited pins: D8, D22, D28, D38–D48, D60, D66–D73, D93, D104, D111, D132, D136–D139, D150. The full consequence of each is in spec §6.1. Short version: no package build step, `errors` stays a leaf, `ky` is the only client, no `lib/` export targets, no mutation inside `verify`, no duplicate URL rule, no Fastify hook here, no invented product values.

---

## Acceptance criteria

- [x] `pnpm verify` passes.
- [x] `@saas/config` exposes the five root entries with all D76/D95–D98/D108/D119/D123/D140/D156–D162 values; no runtime dependency, no Node API, no workspace import, no invented values.
- [x] Changing the product name in `site.ts` changes interface, emails and metadata with no other code change, proven by a test that greps built output; the config-invariant and route-file-on-disk tests pass.
- [x] Every numeric-limit family named in T02.01 has a typed home in `limits.ts` with the D160/D161/D162 values, plus D119 `budget.inngest` and D123/D140 `ops` retention/thresholds; all changeable by config pull request.
- [x] Static product flags live in `@saas/config`; runtime switches stay in the Spec 3 `settings` table, which this ticket does not create.
- [x] Every app fails boot on a missing required env key, printing only the name; `.env.example` and the schema agree exactly per app, with a description and no committed secret value; Google, R2, Dodo API and product ids, Cloudflare and the two Turnstile keys are optional; `docs/secrets.md` exists.
- [x] `@saas/errors` has one closed code table with 413/415, the corrected SQLSTATE map, the four `details` shapes and pinned types; no driver text reaches a client; the package is still a leaf.
- [x] `@saas/security` encrypts/decrypts with the D89 envelope, rejects tamper/wrong AAD/wrong key/wrong purpose/truncation, issues signed tokens carrying a unique `jti` that fail on expiry/wrong purpose/tamper (single-use enforcement is the consumer's), issues timing tokens with 2 s/30 min bounds, logs SSRF blocks with exactly the D91 fields, sets a user agent and uses named protocol constants. No code outside the package imports `node:crypto`.
- [x] Every T02.05 SSRF acceptance case passes, including DNS rebinding and a public→private redirect; block logs contain no URL or body and `fetchUserUrl` is the only path to a user-supplied URL.
- [x] Rate-limit functions build salted keys, read every limit from config, return 429 + `Retry-After`, fail open with a Sentry error and a throttled warning. No Fastify hook is mounted and `/api/auth/*` is untouched.
- [ ] The Redis shim is dev/CI only, digest-pinned; window-boundary and key-isolation tests pass and no raw IP or email is visible in Redis. The flood script exists. (Shim and script done; integration tests blocked — O-S2-01.)
- [x] The bot helpers implement D99/D101/D102; no edge rule, no Bot Fight Mode, no captcha on creator pages.
- [x] The role contract is a closed `creator | admin` union with the D118 matrix, including the banned-creator 404, exported from `@saas/auth/roles` as pure data; every role × resource × action combination, including negatives, is unit-tested.
- [x] `tests/guardrails/` proves the six new fixtures fail on the broken case and pass on the clean one, with the fixtures excluded from the tools they test.
- [x] The real-package import smoke passes for config, errors and security through their root entries.
- [x] Every touched package's three docs are current; `stub` flags are cleared only where acceptance passes.
- [x] No product code, database schema, mounted route or UI has been added.
- [x] No conflict was resolved by guessing: `decisions.md` won, then `docs/ARCHITECTURE.md`, then `docs/saas/`, then this ticket.

---

## Test requirements (read the `testing` skill before writing any test)

### Seams

The seams are already agreed; do not ask again.

1. **Pure-data invariants (highest seam, existing).** One Vitest project drives config invariants, error-table mapping, role-matrix permissions and environment schemas through their public entries with injected data. No I/O, no mocks.
2. **Real-package import smoke (new).** `tests/repo.test.ts` imports `@saas/config`, `@saas/errors` and `@saas/security` through their root entries and asserts key public signatures. This proves the `exports` maps and the contract with no linter involved.
3. **The living guardrail harness (existing).** `tests/guardrails/` gains the six fixtures. One meta-test shape: broken fixture → non-zero and a message fragment; clean fixture → zero.
4. **Real transports at the boundary (existing, extended).** `fetchUserUrl`'s `Resolver`/`Transport` seams drive the SSRF cases including rebinding; the Redis shim drives window boundaries and key isolation; MSW handles only provider failure paths a sandbox cannot produce (D73). No fifth seam. The flood script is a manual proof, not a test that parses config.

### Before writing a test

- Write the behaviour down in plain English at the top of the test file: what it must do, what it must refuse, what happens when things go wrong.
- If the requirement is unclear, ask. Do not guess and then lock the guess in.
- Expected values must come from the requirement, a hand-worked example with the working in a comment, official docs, or a human-reviewed fixture. **Never** from running the code and pasting the output. Never compute the expectation with the function under test.

### What each test file must cover

- The happy path with realistic input and a full-result assertion.
- Every validation rule: missing, wrong type, too long, negative, empty, bad format.
- Boundary values: zero, one, the maximum, one above, empty array, large input, unicode.
- Permission and ownership: who is allowed, who is refused, and what the refusal looks like.
- Failure paths: expiry, wrong purpose, tamper, wrong key, Redis down, Turnstile timeout, malformed env.
- Side effects: the log was emitted with the exact D91 fields, the cache bucket key contains no raw identity, nothing extra happened.
- Repeat and concurrent calls: the same token twice, two rate-limit checks at once.
- State after failure: nothing was saved, sent or rewritten.

### TypeScript rules

- Strict compile; no `any`, no `@ts-ignore`, no `!` to make a test compile.
- Invalid input uses `as unknown as T` with a comment.
- Typed factories for test data; no large copied literals.
- `await` every promise.
- Check thrown errors by class and by code or message.
- Freeze time with `vi.useFakeTimers()`; never use the real clock for token expiry or rate-limit windows.
- Wait with `vi.waitFor` or by awaiting the real promise; no fixed sleeps.

### Banned patterns

No assertion-free tests; no `toBeDefined()`/`toBeTruthy()` as the only check; no bare `toThrow()`; no `try/catch` that swallows; no `skip`/`todo`/`only`; no changing an assertion to match wrong output; no loosening a check; no snapshot as the only logic check; no real internet; no fixed sleeps; no coverage-chasing; no re-implementing the production formula in the test.

### Mocks

- Never mock the function under test, internal modules, `@saas/*`, Drizzle or the database layer (D73).
- Redis uses a real shim (D106), never an in-memory fake. Postgres, when it appears, is real (D138).
- MSW is the only network double, Vitest only, with `onUnhandledRequest: "error"`; handlers are captured real responses, not hand-typed guesses. Use it only for third-party failure paths a sandbox cannot produce.
- The SSRF resolver and transport seams are the existing injection points, not `vi.mock`.

### Mutation testing

- Run Stryker on any TypeScript **production** file you change in `packages/security` and `packages/errors` if it is added to a gate; the repo gates are `auth` at 100% and `security` at 90%, and you do not change them.
- Read every survived mutant. Fix the test, not the threshold. Do not add `// Stryker disable` except for an equivalent mutant, with the narrowest form and the reason.
- If this ticket changes no production TypeScript under a gated package, say so explicitly in the report.

### What to assert for the guardrail fixtures

- The real command's exit code.
- The message fragment that names the rule.
- That the clean fixture exits zero.
- That the fixture is excluded from the repo-wide run.
- That the meta-test passes the fixture path directly, so the exclusion does not hide it.

### Final test report

Include: the behaviours tested in plain English; what was not tested and why; assumptions; any fakes and how closely they match; the Stryker score per changed file and the survivors handled; any disable comments; the exact command and result.

---

## Execution order

Follow this order. Do not skip a step because the change "looks small". Each of the 12 phases below is spec §8; the surrounding steps are the TDD loop.

0. **Gather context.** Complete the reading list and baseline commands above. Record the baseline `pnpm verify` result.
1. **Config foundation.** Create the five entries and `lib/`, move the D95/D108/D156–D158/D76/D97/D79/D96/D86/D114/D116/D160–D162/D77/D99/D117 values into them, state the D135 flag split, add the invariants, the route-on-disk test and the product-name grep test that builds and checks the output. Clear `stub` when the invariants pass.
2. **Public-entry smoke.** Extend `tests/repo.test.ts` to import the config entries and pin their signatures.
3. **Environment.** Add `src/env.ts` per app, the fail-fast boot, the `.env.example` parity tests (including the two optional Turnstile keys) and `docs/secrets.md`. Keep `no-raw-process-env`.
4. **Errors.** Replace the union and status switch with the one table, correct SQLSTATE, add `details` types and 413/415, pin the types. Transport mapping stays out.
5. **Security primitives.** Add encryption and its ADR, the timing token, the structured SSRF block log, the user agent, named protocol constants and any missing random helper. Extend property and type tests; keep the mutation gate.
6. **SSRF verification.** Run every T02.05 acceptance case against the existing guard; add only what is missing. Assert the block log has no URL/body and the guard is the only path. Update the security docs.
7. **Rate limiting and bot helpers.** Add the key builder, sliding-window wrapper, fail-open wrapper, 429 result, honeypot/timing-token and Turnstile helpers. No Fastify dependency.
8. **Redis test backend.** Add the shim to `docker-compose.yml`, point `UPSTASH_REDIS_REST_URL` at it locally and in CI, add window/key-isolation tests and the flood script.
9. **Role contract.** Add the closed union, capability matrix (including the D105 banned-creator 404) and helper signatures with negative-case tests; note the Spec 4 landing place in `packages/auth/AGENTS.md`.
10. **Guardrail fixtures.** Add the six fixtures and per-tool excludes; observe each failing on the broken fixture and passing on the clean one.
11. **Docs and flags.** Update every touched package's docs; clear `stub` flags only where acceptance passes; add `## Config keys` where env is read.
12. **Final proof.** Run `pnpm verify`, `pnpm mutation`, and the CI dry run if the machine allows. Record any open item in `decisions.md` with the ticket it blocks.
13. **Plan the slices.** Turn the work list into an ordered set of vertical slices. Each slice is one helper or one contract, not "all config".
14. **Red → green.** For each slice, load `testing`, write the behaviour list, write the failing test at the agreed seam, confirm it fails for the intended reason, then write the minimum implementation. Keep `pnpm verify` green between slices.
15. **Code review.** Load `code-review`. Review the diff against the fixed point `HEAD` at the start of the ticket (record the SHA) on both axes: **Standards** and **Spec**, as parallel sub-agents. Fix every finding or rebut it explicitly in the report.
16. **Final report.** Write the format below and append it under `## Comments`.

Do not refactor during the red → green loop. Refactoring belongs to the review stage.

---

## Definition of Done

- Every acceptance criterion above is true.
- `pnpm verify` is green from a clean install; `pnpm mutation` meets the existing gates.
- The Spec 2 frontier in `decisions.md` is still empty — no new question was resolved by a guess.
- The config invariants, route-on-disk test, product-name grep test and import smoke all pass.
- The six new guardrail fixtures prove their rules fail on purpose and pass on clean input.
- The code-review findings are fixed or explicitly rebutted.
- No product code, database schema, mounted route or UI has been added.
- The report below is complete.

---

## Final report format

Write this at the end of your response, and append it under a `## Comments` heading in this ticket file:

1. **What changed** — grouped by ticket (T02.01–T02.07) and by cross-cutting item.
2. **Context read** — the files and decisions you read, and the baseline `pnpm verify` result.
3. **Behaviours tested** — a plain-English list.
4. **Not tested** — what and why.
5. **Assumptions** — where the requirement was unclear and what you did.
6. **Fakes** — any, and how closely they match the real system.
7. **Mutation** — score per changed production file, survivors handled, disable comments.
8. **Commands** — the exact commands run and their results (`pnpm verify`, `pnpm test`, `pnpm mutation`).
9. **Code review** — the Standards and Spec findings, and how each was resolved.
10. **Deviations** — any place you departed from this ticket or the spec, and why.
11. **Open items** — anything you could not resolve, recorded in the decision log with the blocking ticket ID.

---

## Out of scope

- Application code, database schema, migrations, mounted HTTP routes, oRPC procedures and UI (Specs 3–16).
- The Fastify rate-limit `preHandler`, Better Auth wiring, admin routes and the admin bootstrap command (Specs 3–4).
- A hosted secret-sync service and a rotation ADR. `docs/secrets.md` is the only new secrets document.
- Custom domains: no field in `plans.ts`, no UI, no routing design (D115).
- A separate keep-warm cron Worker (D136).
- Real Dodo products, a Turnstile account, Cloudflare purge rules and email templates (later specs/provisioning).
- Localized copy and message files; this ticket only localizes by error code (D103).
- A second hardcoded-URL ast-grep rule or a hardcoded-quota lint rule (D104/D111).
- PRD-driven page fields, link fields, themes and blocks. The tickets' "decided later" placeholders are not filled here.
- Changing the mutation gates, the Stryker setup or the existing package suites.

## Comments

### Final report — Spec 2 Core packages (2026-11-21)

**1. What changed**

- **T02.01 `@saas/config`:** five root entries (`site`, `plans`, `routes`, `limits`,
  `defaults`) with every D76/D95-D98/D108/D119/D123/D140/D156-D162 value; pure
  `entitlementsFor`, slug validator and reserved list; typed route builders;
  no runtime dependency. Invariants, route-on-disk, product-name build-grep and
  type pins all pass.
- **T02.02 Environment:** `src/env.ts` in all three apps with prefixes
  (`PUBLIC_`, `VITE_`, unprefixed), `emptyStringAsUndefined`, required and optional
  keys from D81/D159, boot validation, `.env.example` parity, `docs/secrets.md`.
- **T02.03 `@saas/errors`:** one closed code table including 413/415, corrected
  SQLSTATE map (57P01 exactly one retry), four `details` shapes, request-id
  envelope, leaf with `ky` only.
- **T02.04/T02.05 `@saas/security` + SSRF:** AES-256-GCM envelope encryption with
  HKDF purpose keys, key ring, typed `DecryptionError`, lazy re-encrypt and ADR
  0010; signed tokens with unique `jti`; 2 s / 30 min timing token; structured
  D91 block log with no URL or body; named user agent and protocol constants;
  resolver/transport seams retained.
- **T02.06 Rate limits and bot helpers:** HMAC-salted key builder, sliding window,
  429 + `Retry-After`, fail-open with Sentry error and throttled warning,
  honeypot, timing token and Turnstile verifier with D102 failure policy; digest-
  pinned Redis shim in `docker-compose.yml` and a flood script. No Fastify hook.
- **T02.07 Roles:** closed `creator | admin` union, D118 capability matrix,
  D105 banned-creator 404, `requireRole`/`requireOwner` contracts; no Better Auth
  wiring or database.
- **Cross-cutting:** the four new guardrail fixtures plus the structural rules,
  import smoke, docs and stub flags. A dedicated test-quality pass this session
  took the suite from 422 to 559 cases, added `telemetry.test.ts` and
  `safe-fetch.test.ts`, replaced tautological assertions, raised all property
  tests to 200 runs, and extended the mutation gate from two packages to five
  (D163) with an ast-grep rule forbidding `// Stryker disable` (D164).

**2. Context read**

`.scratch/stack-reconciliation/decisions.md` (D76-D118, D119/D123/D140,
D156-D162, and the new D163/D164); root `AGENTS.md`; `docs/ARCHITECTURE.md`
sections 3, 4, 7.2 and 8; `spec.md`; this ticket; the local `AGENTS.md`,
`README.md` and `GLOSSARY.md` of every touched package; the `tdd` and `testing`
skills. Baseline `pnpm verify` was green with 422 tests. Baseline
`pnpm mutation` scored 80.16% on security, below its 90% gate.

**3. Behaviours tested**

- Every decided config value, path shape, uniqueness rule, slug rejection reason
  and route-file correspondence; renaming `site.ts` reaches built interface,
  email and metadata output with no other edit.
- Boot-time env failure naming only the key; empty strings as unset; malformed
  values; `SENTRY_DSN` only in production; exact `.env.example` parity.
- All eleven error codes and their status/meaning/retryability; every SQLSTATE
  including 57P01's single retry; no driver text in a sanitized message; all four
  envelope detail shapes; `safeFetch` retries GET only, for the six transient
  statuses, twice, and times out at 8 s.
- Encryption round-trips, forged prefix, tamper, wrong AAD, wrong key, wrong
  purpose, truncation, malformed envelopes and lazy re-encrypt; signed-token
  expiry/purpose/tamper and unique `jti`; timing-token bounds including future
  issue time and malformed claims.
- Every SSRF rejection reason logging exactly one D91 event with no URL, query
  or body; DNS rebinding; pinned socket; redirect cap, byte cap and deadline;
  HMAC constant-time comparison including odd-length hex.
- Salted key isolation and format, exact `Retry-After` boundaries, fail-open on
  both throws and rejections, warning-window edge, Turnstile fail-open/fail-closed
  policy and exact request body.
- All role x resource x action combinations including negative cases; banned
  creator 404; guardrail fixtures failing on broken input and passing on clean;
  real-package imports through `exports`.
- `withDbRetry` cause-chain depth, malformed SQLSTATEs, custom codes and attempt
  counts.

**4. Not tested**

- Real Redis-shim integration (window boundaries and key isolation against the
  actual limiter): Docker is not installed on this machine. The shim is wired and
  digest-pinned and the flood script exists, but Seam 4 remains unmet here.
- The `bot.ts` default fetcher against a live Cloudflare siteverify (only the
  injected fetcher is exercised; D73 permits MSW only, and no captured response
  exists). Real Dodo, Cloudflare purge, and provider dashboards are out of scope.
- Fastify hook mounting, Better Auth wiring and admin routes (Specs 3/4).

**5. Assumptions**

None that changed a product value. Where the existing rules blocked the two
guardrail additions (D44's frozen gate split and D104's closed ast-grep set),
the owner was asked and authorised both, recorded as D163/D164.

**6. Fakes**

ky's injectable `fetch` for the outbound policy (the real client's own seam, so
the configured instance is exercised); the SSRF `Resolver`/`Transport` seams;
injected telemetry sinks; an injected Turnstile fetcher returning documented
response shapes; plain promise-returning functions for `withDbRetry`. The only
library doubles are the `@upstash` classes in `upstash.test.ts`, which assert
config wiring and decision forwarding, not Redis behaviour.

**7. Mutation**

Final combined `pnpm mutation` exited 0:

| Package  | Score   | Gate |
| -------- | ------- | ---- |
| config   | 100.00% | 90   |
| errors   | 92.17%  | 90   |
| security | 90.63%  | 90   |
| db       | 100.00% | 100  |
| auth     | 100.00% | 100  |

Security improved 80.16% -> 86.83% -> 90.63% from requirement-derived tests only.
Survivors were read individually: genuine gaps were fixed with behaviour tests
(error names/messages, forged envelope prefix, null claim bodies, odd-length hex,
non-SSRF errors, depth and code boundaries in `withDbRetry`). The remaining
survivors are equivalent or unreachable defensive branches (fixed-length `split`
undefined checks, unused `jti` type checks, message literals, a `URL`-normalised
empty host), documented in `.scratch/spec-2-core-packages/test-quality-audit.md`.
No threshold was lowered and no `// Stryker disable` comment was added; the new
ast-grep rule now fails the build if one appears.

**8. Commands**

- `pnpm verify` — exit 0; 13 steps; 42 test files, 559 tests passing.
- `pnpm mutation` — exit 0; five gates as above.
- `pnpm test -- --reporter=verbose` — 559 passed; `pnpm lint`,
  `pnpm typecheck`, `pnpm format:check`, `pnpm lint:structural`,
  `pnpm lint:duplication` — all exit 0.

**9. Code review**

The two-axis review (Standards and Spec) was run earlier in the ticket and its
hard findings were fixed: contract-only role helpers, one error meaning source,
D140 retention and Inngest alerts, boot-time env validation in all apps. It was
not re-run after this final test-quality pass; the changes in that pass are tests
and guardrail configuration, not product behaviour.

**10. Deviations**

- Config's Stryker runs from the repo root (`stryker run
packages/config/stryker.config.mjs`) because its tests read `apps/` from disk
  and import `tests/support`; a package-local sandbox cannot satisfy them.
- `vitest.config.ts` excludes `**/.stryker-tmp/**`: a failed Stryker run left test
  copies in a sandbox and `pnpm test` collected them. Gitignore alone did not
  stop vitest.
- Two intermittent single-test failures were observed during full-suite runs.
  One was the stale sandbox copies above and is fixed. The other, in
  `template.test.ts`, did not reproduce in two subsequent full runs; no test was
  skipped, changed or weakened, and per D63 it should be quarantined with an
  issue link if it recurs.
- D163/D164 amend D44 and D104 to add the three mutation gates and the ninth
  ast-grep rule.

**11. Open items**

- `O-S2-01`: Redis-shim integration tests (window boundaries, key isolation, no
  raw identity in Redis) blocked by the absence of Docker on this machine;
  recorded in `decisions.md` against this ticket. The full test report is at
  `.scratch/spec-2-core-packages/test-quality-audit.md`.
