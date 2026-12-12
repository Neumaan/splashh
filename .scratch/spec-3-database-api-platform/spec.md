# Spec 3 — Database, API, and platform scaffold

Status: ready-for-agent
Category: enhancement
Source tickets: `docs/saas/phase-one-tickets.md` §8 (T03.01–T03.08)
Source decisions: `.scratch/stack-reconciliation/decisions_H.md` D119–D155 (the settled Spec 3 range), plus the earlier decisions those depend on: D10, D18a, D22, D38–D48, D60, D66–D67, D73, D81–D82, D90–D91, D94–D98, D103–D104, D108, D110–D111, D114–D116, D163–D164
Architecture: `docs/ARCHITECTURE.md` §5 (data), §6.5 (deployment), §7 (API and error contract), §11 (observability and operations)
Implementation ticket: `.scratch/spec-3-database-api-platform/issues/01-spec-3-database-api-platform.md`
Milestone: M0
Depends on: Spec 1 (closed at `8442647`) and Spec 2 (implemented at `a935080`; its issue still shows `ready-for-agent` pending closure)
Builds: the database package, the API contract, the Fastify API, the shared webhook transport, background jobs, observability, deployment and free-plan monitoring. No product feature, no feature table beyond the platform tables, and no UI.

## 0. How to read this spec

### 0.1 The decision source

The working decision log for this workspace is `.scratch/stack-reconciliation/decisions_H.md`. Where an older document says `decisions.md`, read `decisions_H.md`. A decision row wins over a ticket, an architecture paragraph, and this spec. If two rows answer the same question, the higher id wins unless the lower row says it is amended. Rows that say "Supersedes" replace the named row outright.

The Spec 3 decision frontier (D119–D155) is empty. The items in §11.3 are implementation verifications and one owner choice, not undecided product rules. When a number, name, URL or threshold is missing, stop and add the question to §11.3; never invent it in code.

### 0.2 What is fixed before this spec

- **Node 26 and pnpm 12.8.1** (D38, D193). `engines.node` is `>=26` with `engine-strict`; every workflow and `render.yaml` says 26.
- **The free plan is a design constraint** (D8, D116). No query at boot, no query in `/health`, no cron shorter than roughly 30 minutes, no per-request database call that can be avoided, and no keep-warm Worker. The only keep-warm is the 3-minute Better Stack ping (D136).
- **One database owner.** Only `@saas/db` configures `pg` and Drizzle; only `apps/api` imports `@saas/db` (D22, D139). `@saas/api-contract` is browser-safe and imports neither Node nor Fastify.
- **Generated migrations only.** `drizzle-kit generate` writes SQL; nobody hand-edits it; `drizzle-kit push` is not used against preview or production (D127).
- **Real services at the boundary.** The database tests use real Postgres 18 (D138), webhooks are tested with real signatures and the real routes (D152), and jobs are tested against the Inngest dev server (D146). MSW is allowed only for third parties that cannot run in CI (D73).
- **No stubs.** A package declares `stub: true` until it is real (D67). Spec 3 removes the flag from `@saas/db`, `@saas/api-contract` and `apps/api` only when every acceptance item is true.

### 0.3 Precedence

1. `decisions_H.md`, newest row for the question.
2. `docs/ARCHITECTURE.md`.
3. `docs/saas/` and the ticket.
4. This spec.

The spec records every place where the ticket and a decision disagree in §11.1. Where the resolution changes a ticket's acceptance test, the replacement test is written in the ticket's §5 subsection.

## 1. Problem

The repository has a quality gate, a config package, an error package, a security package, environment validation, a Docker Compose file and a Render service definition. It does not have a database, an API, an API contract, a webhook transport, a job runner, a deploy workflow or any monitoring.

That gap is already visible:

- `packages/db` exports one retry helper. There is no `drizzle.config.ts`, no schema, no pool, no `ownedBy` helper, no migration script, no seed and no real-Postgres test project. The package is `stub: true`.
- `packages/api-contract` exports `{}`. The only test scans for `z.object` instead of `z.strictObject`. There is no oRPC contract, no typed client, no error-code union and no OpenAPI output.
- `apps/api` loads and validates its environment, then exits. There is no Fastify instance, no route, no request id, no log redaction, no CORS or CSRF policy, no error envelope and no shutdown. `pino-http` is installed even though D135 says to drop it, and the esbuild target is `node24` even though D144 says `node26`.
- No `webhook_events`, `settings` or `job_runs` table exists. There is no migration workflow, no append-only trigger, no retention job and no restore drill.
- `render.yaml` sets `autoDeploy: false` but no deploy workflow calls the deploy hook. The Workers still point at `www.example.com` and `app.example.com`; `apps/marketing/astro.config.mjs` still sets `site` to `https://www.example.com`.
- `docker-compose.yml` provides Postgres 18 and the Upstash Redis shim, but no seed command, no test-database setup and no Inngest dev server.
- `packages/config/routes.ts` declares `api: {}` with the comment "API routes arrive with Spec 3". That comment is the dependency this spec closes.
- There is no Better Stack monitor, no status page, no provisioning check, no budget watch, no cache-purge helper and no runbook for an incident.

The cost of leaving this to the first feature spec is that every feature invents a different pool setting, migration order, error body, signature check, idempotency rule and deploy order on a free plan where a mistake is either a wake-up bill or a silent data loss.

## 2. Solution

When this spec is done:

- `@saas/db` owns a lazy pooled `pg` client, a Drizzle schema for `webhook_events`, `settings` and `job_runs`, generated migrations, an owner-scoping helper, a one-retry helper for connection loss, a local Postgres 18 seed, and a real-Postgres Vitest project that refuses to run without the guarded test URL.
- `@saas/api-contract` exports the oRPC contract (`system.info`), the `AppClient` type and the shared error-code vocabulary. It stays browser-safe and every object is strict.
- `apps/api` is a Fastify server with request ids, pino with redaction, CORS and Origin-based CSRF checks, security headers, graceful shutdown, an `AppError`-to-envelope mapper, a non-database `/health`, an in-memory OpenAPI document, `/api/rpc`, `/api/inngest` and `/api/webhooks/{dodo,resend}`.
- The webhook transport verifies the raw body before parsing, rejects replayed signatures, inserts each provider event once, returns 200 quickly, enqueues exactly once, re-enqueues only rows still `received`, never sweeps, ignores unknown event types, records failures and alerts on them.
- The Inngest daily maintenance job is the heartbeat. It purges expired rows and reads Neon consumption, records every run in `job_runs`, retries with backoff, is idempotent and safe to restart, and alerts on final failure.
- Observability is pino with a fixed redaction list and Sentry in all three apps with release tags, source maps and a scrubber. PostHog waits for Spec 4.
- Deployment is a push-triggered workflow with a manual escape hatch, a migration-diff gate, serialized deploys, migration-before-api ordering, a provisioning check and a one-time smoke. Render and the Workers read `@saas/config` instead of literal URLs.
- The free-plan controls are recorded and exercised: Better Stack monitors `/` and `/health` every 3 minutes, a status page, Neon consumption at 70/90, a restore drill, budget watches, and one incident runbook.
- Four seams prove it: Fastify injection at the HTTP boundary, real Postgres 18, the contract surface, and real services plus deploy artifacts.

## 3. Current state

### 3.1 Inventory

| Area                    | What exists today                                                                                                                                                                                                                                                                                                                                                                | Consequence for Spec 3                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Workspace               | pnpm 12.8.1, Node 26 floor, one root `vitest.config.ts`, `pnpm verify` with thirteen checks, Lefthook, Renovate, Synpact, Knip, Stryker, Playwright and the guardrail harness                                                                                                                                                                                                    | Reuse the gate. Add a database project and one ast-grep rule; do not create a second test runner.               |
| `packages/db`           | `index.ts` re-exports `withDbRetry`; `lib/retry.ts` retries `57P01` once; one unit test; Stryker 100%; deps `drizzle-orm@0.45.4`, `pg@8.23.1`, `drizzle-kit@0.31.11`; `stub: true`                                                                                                                                                                                               | Add config, schema, pool, helpers, scripts, seed and real-Postgres tests.                                       |
| `packages/api-contract` | `index.ts` is `export {}`; `tests/strict-objects.test.ts` rejects `z.object`; deps `@orpc/contract@1.16.2`, `zod@4.1.12`; `stub: true`                                                                                                                                                                                                                                           | Add the contract, the client type and the error-code union.                                                     |
| `apps/api`              | `src/index.ts` calls `loadApiEnv()` then logs and exits; `src/env.ts` validates the server env; one env test; Fastify 5.12.8, `fastify-raw-body` 6.0.3, `@orpc/server` and `@orpc/openapi` 1.16.2, `inngest` 4.26.2, `pino` 10.4.0, `pino-http` 11.0.0, `@sentry/node` 11.12.0, `posthog-node`, `@saas/db` and the workspace packages; esbuild bundles to `node24`; `stub: true` | Build the server, drop `pino-http`, change the target to `node26`, wire Sentry and Inngest.                     |
| `packages/config`       | Five entries: `site`, `routes`, `limits`, `defaults`, `plans`. `site.urls` holds the four production URLs. `routes.api` is empty. `limits.ops` holds retention, alert thresholds and the Inngest minute budget. `plans` holds the free and creator quotas.                                                                                                                       | Add the API paths, the job cron and any new thresholds. Never inline a URL or a plan value.                     |
| `packages/errors`       | `AppError`, the shared error vocabulary, `safeFetch`, SQLSTATE mapping, tests                                                                                                                                                                                                                                                                                                    | Add no new package. Map `AppError` to the HTTP envelope in `apps/api`.                                          |
| `packages/security`     | Tokens, HMAC helpers, shortcode length 8, SSRF guard, rate-limit helpers, encryption, tests                                                                                                                                                                                                                                                                                      | Reuse the HMAC helper for webhook signatures. Add a request-id helper only if one is absent.                    |
| `packages/email`        | Empty package with a README, AGENTS and GLOSSARY                                                                                                                                                                                                                                                                                                                                 | Not wired in Spec 3 beyond the ops alert's direct Resend REST call (D155).                                      |
| Local services          | `docker-compose.yml` runs Postgres 18 and the `serverless-redis-http` 0.0.10 shim pinned by digest; no seed, no Inngest dev server                                                                                                                                                                                                                                               | Add a seed command and the Inngest dev server. Keep the digest.                                                 |
| Deploy                  | `render.yaml` defines one free Virginia service, `autoDeploy: false`, health check `/health`, and the server env keys; three GitHub workflows (CI, weekly verify, mutation); no deploy workflow                                                                                                                                                                                  | Add the deploy workflow and secret checks. Keep `autoDeploy: false`.                                            |
| Marketing               | Astro 7 with the Cloudflare adapter; `site = "https://www.example.com"`; a sitemap with `www.example.com`; `wrangler.jsonc` routes `www.example.com`; Sentry and PostHog packages installed but not initialised                                                                                                                                                                  | Read `site` and routes from `@saas/config`; add Sentry; no PostHog at M0.                                       |
| Web                     | Vite React SPA; `wrangler.jsonc` routes `app.example.com`; Sentry and PostHog packages installed but not initialised                                                                                                                                                                                                                                                             | Read the route from config; add Sentry; no PostHog at M0.                                                       |
| Tests                   | Repo-shape tests, guardrail harness with fixtures and a meta-test, hook tests, the example-package template test, `scripts/check-query-scope.mjs`, contract strict-objects test                                                                                                                                                                                                  | Add the database Vitest project, the HTTP boundary tests, contract tests, artifact tests and one ast-grep rule. |
| Docs                    | `docs/ARCHITECTURE.md`, ADRs 0001–0010, `docs/dev-setup.md`, per-package README/AGENTS/GLOSSARY                                                                                                                                                                                                                                                                                  | Add ADR 0011 (log retention and access) and `docs/runbooks/`.                                                   |

### 3.2 Gaps this spec closes

| Gap                           | Today                                                   | Settled by                                                                             |
| ----------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Pool and connection policy    | No pool.                                                | D128: lazy, max 5, timeouts, `application_name`, error handler.                        |
| Schema and migration workflow | No schema, config or migration.                         | D124, D127: three platform tables, committed SQL, generate/migrate only.               |
| Owner scoping                 | No helper; the text scan only checks `where` presence.  | D139: `ownedBy` plus an ast-grep ban on raw Drizzle under `apps/**`.                   |
| Test database                 | No project, no guard.                                   | D138: real Postgres 18, separate Vitest project, guarded URL.                          |
| API contract                  | No contract or client.                                  | D103, D132: oRPC contract, `AppClient`, shared error codes.                            |
| API server                    | No instance or route.                                   | D130, D131, D154: the four route families and middleware.                              |
| Webhooks                      | No route, table or replay window.                       | D125, D141, D149, D152: raw-body verify, store once, enqueue once, no sweep.           |
| Jobs                          | No Inngest client, function or run ledger.              | D119, D123, D146, D149: maintenance function, heartbeat, `job_runs`.                   |
| Observability                 | No pino config, no Sentry init.                         | D135, D140, D153: redacted pino, Sentry in three apps, ADR.                            |
| Deployment                    | No workflow, placeholder Worker origins.                | D126, D127, D144, D150, D151: push-triggered, migration-diff, serialized, no approval. |
| Free-plan controls            | No monitor, status page, budget watch or restore drill. | D116, D121, D134, D136, D137: the defined controls.                                    |

### 3.3 Verified facts that shape the work

- Postgres 18 provides `uuidv7()`; no application-side fallback is allowed (D10, D124). The Neon project must be Postgres 18 before T03.01 is started. If it is not, stop and record it; do not add a fallback.
- Drizzle's `casing: "snake_case"` must be set on the runtime `drizzle()` call and in `drizzle.config.ts`. Setting only one side produces queries against columns that do not exist (D124).
- `pg`'s `Pool` emits `error` for idle-client failures. Without a listener the process exits. The listener logs and leaves the client to be discarded (D128).
- `withDbRetry` currently retries only SQLSTATE `57P01`. `ECONNRESET` is the other connection-loss signal D128 names; extend the matcher, not the retry count, and never wrap a transaction.
- `fastify-raw-body` must be registered before the webhook routes and must expose the exact bytes for the signature check. `request.body` after JSON parsing is not the signed payload (D125).
- Fastify's default request id is not globally unique. Use `request.id` from a validated generator and return it in `x-request-id` (D135).
- `pino-http` is installed but D135 says Fastify's built-in pino is the only logger. Remove `pino-http` in this spec.
- The API build targets `node24`. Render and the `engines` floor are `node26` (D144, D193). Change the esbuild target to `node26`.
- `@orpc/server` and `@orpc/openapi` are installed. `@orpc/contract` is installed in the contract package. The OpenAPI document can be generated in-process; it does not need a public route (D131).
- Inngest 4.26.2 serves `GET`, `POST` and `PUT` at `/api/inngest`; a dev server is required for the signature handshake. The route test asserts an exact `functionsFound` count, not "at least one" (D146).
- `@sentry/node`, `@sentry/react`, `@sentry/astro` and `@sentry/cloudflare` are installed. No app initialises them yet.
- `site.urls` already holds `https://splashh.me`, `https://app.splashh.me`, `https://api.splashh.me` and `https://www.splashh.me`; `www` 301s to the apex (D95, D108). The Workers still use example.com literals; this spec replaces them.
- `routes.api` is an empty object with a comment naming this spec. The API paths are added there, not in `apps/api`.
- `limits.ops.retention` already holds `webhookEventsDays: 30`, `renderLogsDays: 7`, `sentryLookbackDays: 30`, `auditLogDays: 730`, `settingsDays: null`, `eventsDays: null` and `billingRecordsDays: null`; `limits.ops.alerts` holds 70/90; `limits.budget` holds the Upstash and Inngest ceilings. It has **no** job-run retention, no Neon-specific field (the generic `limits.ops.alerts` 70/90 is already there) and no status-page timer. The new values are `webhooks.replayWindowSeconds: 300`, `webhooks.bodyLimitBytes`, the maintenance cron, the retry count and the Neon usage allowance source. They belong in `limits.ts`; do not invent a retention period for `job_runs`.
- Docker is not installed on the current developer machine. The database tests cannot run locally here; they must run in CI with `TEST_DATABASE_URL` and the `postgres:18` service (D138, O-S2-01 carry-forward). The spec still requires them.
- `pnpm lint:urls` rejects an `https://` literal in application source outside `packages/config`. The provider base URLs (`RESEND_API_BASE_URL`, `NEON_API_BASE_URL`, `CLOUDFLARE_API_BASE_URL`) are validated env values, not source literals; `.env.example` and `render.yaml` list the names, and the values are set at deploy time.
- There is no `tests/setup/db-global.ts`, no `database` Vitest project and no `db:seed` script. They are new files.
- There is no `docs/runbooks/` directory. It is created by T03.07 and T03.08.
- The next free ADR number is 0011. Use it for log retention and access; do not overwrite an existing ADR.

### 3.4 What this spec must not assume

- That a real Neon, Upstash, Inngest Cloud, Resend, Dodo or Better Stack account is reachable from the test suite. Only the local Inngest dev server and the local Redis shim are required; cloud accounts are verified by the provisioning check and the one-time smoke.
- That the Workers can run `wrangler dev` in CI. They cannot; the deploy-artifact tests parse the config and one manual smoke hits the deployed origins.
- That a Cloudflare Free zone supports cache purge in the way the API documents. D134 says verify it on a real deploy before the T07.02 helper depends on it. Spec 3 ships the helper behind the existing Cloudflare env keys and records the verification.
- That the frontend Sentry DSNs exist at build time. They are optional locally and required for a production build by the provisioning check, not by the package build.

## 4. User stories

### 4.1 Database platform

1. As an API developer, I can import `getDb()` from `@saas/db` without opening a connection, so a build or a unit test never wakes Neon.
2. As an operator, I get one process-wide pool capped at five connections with connect, idle and query timeouts, so a leaked connection cannot exhaust the free plan.
3. As an operator, a fatal pool error is logged and the process stays up, so an idle-client reset does not take the API down.
4. As an API developer, a query that loses its connection is retried once when the error is `57P01` or `ECONNRESET`, so a routine Neon restart is invisible.
5. As a reviewer, a retry is forbidden inside a transaction and the test suite proves it, so a retry cannot commit twice.
6. As a schema author, every primary key defaults to `uuidv7()` in Postgres, so ids are time-ordered without application code.
7. As a schema author, every timestamp is `timestamptz`, so a server time-zone change cannot shift a recorded event.
8. As a public-link author, a short id comes from the existing `nanoid` helper with the fixed length and alphabet, so no new identifier scheme appears.
9. As a repository author, I use `ownedBy(userId)` for every user-owned query, so a cross-user read is a type-level mistake before it is a security bug.
10. As a security reviewer, the `ownedBy` test creates two users and proves one cannot read the other's fixture row.
11. As a security reviewer, an ast-grep rule rejects a raw Drizzle call under `apps/**`, so the owner filter cannot be skipped in application code.
12. As a developer, `pnpm db:up` starts Postgres 18 and the Redis shim, and `pnpm db:seed` creates the local fixture data.
13. As a developer, `pnpm db:generate` writes a SQL migration from the schema, and `pnpm db:migrate` applies committed migrations only.
14. As a reviewer, no migration is hand-edited and `drizzle-kit push` is never used against preview or production.
15. As a reviewer, every migration is one concern and carries a rollback note, so a failed deploy has a written reversal.
16. As an operator, a CI job applies every migration to a fresh Postgres 18 and fails if the schema and the Drizzle schema diverge.
17. As an operator, a database test refuses to run if `TEST_DATABASE_URL` is absent or names a non-test database, so a local accident cannot truncate production.
18. As a maintainer, the three platform tables have the constraints, indexes and append-only rule in §6.3, so the database enforces the invariants the API assumes.

### 4.2 API contract and server

19. As a client author, I import `contract` and `AppClient` from `@saas/api-contract`, so every caller shares one typed surface.
20. As a client author, the package imports no Node built-in, Fastify or database code, so it can be bundled into the browser.
21. As a client author, every object in the contract is a `z.strictObject`, so an unknown field is a contract error rather than silently ignored.
22. As a client author, an error is one of the shared codes, so I can switch on the code without parsing a message.
23. As an API developer, `system.info` returns `{ version, commit }` with `cache-control: no-store`, so a deploy can be identified without a database read.
24. As an API developer, the OpenAPI document is generated in a test and checked for every procedure, so the document cannot drift while no public endpoint is served (D131).
25. As an API developer, a plain route error becomes `{ error: { code, message, requestId, details? } }`, so every caller sees one envelope.
26. As an API developer, an oRPC error carries `requestId` and `details` in `data`, so the typed client and the plain routes share the same context.
27. As an API developer, every response carries `x-request-id`, so a log line, a Sentry event and a user report can be joined.
28. As a support engineer, an unexpected 5xx never contains a SQLSTATE, a stack, a connection string or another internal detail.
29. As an operator, `/health` returns 200 with uptime and performs no database or Redis call.
30. As an operator, `checkReadiness()` checks the database and Redis for the provisioning check and tests, without mounting a `/health/ready` route (D154, §11.1).
31. As a browser client, CORS allows only the app and marketing origins, with credentials and a bounded preflight cache.
32. As a browser client, a local development origin is allowed only when it is listed in `CORS_DEV_ORIGINS`, and that variable is rejected in production.
33. As a security reviewer, an unsafe request to `/api/rpc` with a missing or foreign `Origin` is rejected before the handler runs.
34. As a security reviewer, webhook and Inngest routes are exempt from the Origin check and authenticated by their own signatures.
35. As a security reviewer, the API sets `x-content-type-options`, `referrer-policy` and HSTS in production, and exposes no server banner.
36. As an operator, SIGTERM drains in-flight requests, closes the pool and exits within ten seconds.
37. As an operator, the API build targets Node 26 and bundles ESM with `pg-native` external, so the deployed runtime matches the pin.
38. As a maintainer, the API AGENTS file states the versioning rule: unversioned internal routes, expand-then-contract for breaking changes.

### 4.3 Webhook transport

39. As a provider, I can POST a Dodo or Resend webhook to its real route, and the route reads the exact raw bytes before JSON parsing.
40. As a security reviewer, a Dodo signature is checked with the SDK's unwrap over the raw body and a five-minute timestamp tolerance.
41. As a security reviewer, a Resend signature is checked as an HMAC-SHA256 over the Svix id, timestamp and body with a five-minute tolerance and a constant-time compare.
42. As a security reviewer, an invalid signature returns 401, writes a structured `webhook.rejected` log and inserts no row.
43. As an operator, a valid event is inserted once on `(provider, provider_event_id)`, even when the provider delivers it twice.
44. As an operator, a duplicate delivery of a `received` row is enqueued again, because the first enqueue may have failed.
45. As an operator, a duplicate delivery of a `processing`, `processed` or `failed` row returns 200 and enqueues nothing.
46. As an operator, the route returns 200 in the normal path without waiting for the handler's business work.
47. As an operator, if the Inngest send fails, the route returns 500 and leaves the row `received`, so the provider's retry repairs the gap.
48. As an operator, a row still receiving after 24 hours raises one ops alert; it is not silently re-driven by a sweep.
49. As a handler author, I register an event type in one registry and the Inngest function dispatches to it; an unknown type is acknowledged and logged.
50. As a handler author, I receive the stored payload and the event id, not an in-memory object that a restart can lose.
51. As a reviewer, the transport promises at-least-once delivery and dedupe, not ordering; a handler that needs ordering compares its own state version (Spec 9/13).
52. As an operator, a `failed` row is replayable by an operator from the Inngest dashboard or a documented SQL update, not by a cron sweep.
53. As an operator, `webhook_events` rows older than 30 days are deleted by the maintenance job, and the deletion count is logged.
54. As a reviewer, `webhook_events` is append-only except for `status`, `processed_at`, `attempts` and `last_error`, and a trigger enforces it.
55. As a tester, I can sign a payload with a known test secret and exercise the real route, with no test-only provider mounted (D152).

### 4.4 Background jobs

56. As an operator, the API mounts the Inngest handler at `/api/inngest`, and a GET handshake reports the exact registered function count.
57. As a developer, `pnpm dev` can reach a local Inngest dev server, and the same functions run there and in Inngest Cloud.
58. As an operator, the daily maintenance function runs at the configured cron, with the cron value in `@saas/config`, not in code.
59. As an operator, the first step deletes expired `webhook_events` rows and records the count; `job_runs` has no invented retention period at M0.
60. As an operator, the second step reads Neon consumption and alerts at 70% and 90% of the billing-cycle allowance.
61. As an operator, each alert fires at most once per threshold per billing cycle, using a typed `settings` row.
62. As an operator, every run writes a `job_runs` row with start, finish, status and error, so the heartbeat has evidence.
63. As an operator, a failed step is retried by Inngest with backoff before the run is marked failed.
64. As an operator, a final failure sends one ops alert to the configured address and a Sentry event.
65. As an operator, a restart between steps does not duplicate the purge or re-alert, because each step re-reads its durable state.
66. As an operator, I can retry a failed run from the Inngest dashboard, and the runbook explains how (T15.01 later adds an admin UI).

### 4.5 Observability

67. As an operator, every API log line is JSON with a level, time, request id and route, and no raw IP, cookie or authorization header.
68. As an operator, the redaction list covers authorization, cookie, `x-forwarded-for`, `cf-connecting-ip`, `set-cookie`, passwords, tokens, email addresses and provider secrets.
69. As an operator, the log level comes from `LOG_LEVEL`; production defaults to `info` and test to `silent`.
70. As an operator, an unexpected API error reaches Sentry with the request id and release, and a 4xx `AppError` does not.
71. As an operator, the web and marketing apps initialise Sentry with their own DSNs and release tags, and the public pages load no PostHog script.
72. As an operator, the Sentry scrubber removes emails, bearer tokens, `sp1.` envelope prefixes, `sk_`, `re_` and Dodo secrets from events and breadcrumbs.
73. As a maintainer, a source map is uploaded for each production build when the auth token is present, and the build does not fail locally when it is absent.
74. As a privacy reviewer, ADR 0011 records what is logged, where it is retained, who can read it and how long it lives.
75. As a maintainer, PostHog remains uninitialised in Spec 3; Spec 4 owns server-side, ID-only analytics (D135).
76. As a maintainer, the flags stay compile-time constants until a client-safe runtime endpoint exists; no new flag evaluation path is added here.

### 4.6 Deployment and provisioning

77. As an operator, a push to `main` that changes `apps/**`, `packages/**`, the lockfile or the deploy workflow triggers one deploy.
78. As an operator, `workflow_dispatch` can deploy the same commit without a code change.
79. As an operator, the workflow uses a full checkout and a merge-base diff, so the changed-path gate is correct.
80. As an operator, the deploy job has `cancel-in-progress: false`, so two deploys never overlap.
81. As an operator, the sequence is migrate, then deploy the API, then deploy marketing and web; a failed migration stops the deploy.
82. As an operator, a schema change without a matching migration fails before Render is called.
83. As an operator, `autoDeploy` stays false and only the workflow calls the Render deploy hook.
84. As an operator, the Workers' routes and the Astro `site` come from `@saas/config`, not from literal example.com strings.
85. As an operator, previews are marketing-only and read-only, the web preview is off, and no wildcard `pages.dev` origin is allowed in CORS.
86. As an operator, the provisioning check validates the required env names, DNS, `/health`, Inngest and Redis before the smoke.

### 4.7 Free-plan monitoring and recovery

87. As an operator, Better Stack pings `https://splashh.me/` and `https://api.splashh.me/health` every three minutes and alerts after two failures.
88. As an operator, the status page is reachable at its configured host and shows both monitors.
89. As an operator, the cache-purge helper builds `/@{slug}?v=<deployId>` and calls the Cloudflare purge API through `safeFetch`; it does not use a Worker cache delete.
90. As an operator, the cache rule itself is applied and proven HIT, MISS, HIT in Spec 7, not here (D134).
91. As an operator, Neon has a recorded PITR window and a restore drill that someone performs once before launch.
92. As an operator, the budget watch register lists Neon, Cloudflare, Upstash, Inngest, Resend and Dodo, with the 70/90 thresholds and a named check method.
93. As an operator, a synthetic threshold crossing fires one test alert through the same `sendOpsAlert` path for every watch.
94. As an operator, the incident runbook names the owner, the status-page update, the rollback and the provider contacts.
95. As an operator, no cron Worker keeps the API warm; the three-minute ping is the only keep-warm (D136).
96. As a maintainer, a one-time deploy smoke hits both frontends and `/health`, and the result is recorded in the deploy runbook.

### 4.8 Cross-cutting

97. As a maintainer, every new value has one owner in `@saas/config`, and no literal URL, plan, limit or threshold is added to an app.
98. As a maintainer, every new user-facing string would come from a message file; Spec 3 adds only operator-facing log and runbook text, not UI copy.
99. As a maintainer, `pnpm verify` passes and the database suite runs in CI with Postgres 18.
100.  As a reviewer, the three packages lose `stub: true` only when their acceptance tests exist and pass.
101.  As a reviewer, the dependency intake note names why each new runtime dependency is needed and its licence.

## 5. Ticket coverage

Each subsection mirrors one ticket in `docs/saas/phase-one-tickets.md` §8. "Requirement" is the product requirement id when the ticket names one. "Ticket asks" is the ticket's Build list, quoted or compressed without losing an item. "Acceptance" keeps the ticket's acceptance line and adds the decision-driven replacement where §11.1 changes it. "Settled decisions" is the binding set. "Work remaining" is the concrete file-level work, with the tests written first.

### 5.1 T03.01 — `@saas/db` foundation

**Requirement:** none named (data foundation).

**Depends on:** T01.02 and T02.03, both closed by Specs 1 and 2.

**Ticket asks**

- Configure Drizzle ORM and a `pg` pool for Neon Postgres 18, using the pooled connection string from the environment, with pool size and timeout settings.
- Retry connection errors `57P01` and `ECONNRESET` once automatically.
- Id conventions: `uuid` primary keys with a `uuidv7()` database default; a `$defaultFn(() => uuidv7())` fallback only if the database is Postgres 16 or 17. Public short ids use `nanoid` with a config alphabet and length.
- Column conventions: `created_at` and `updated_at` in UTC (`timestamptz`); a soft-delete convention only for tables the grilling marks as soft-delete.
- An owner-scoping helper, and a test that fails on a query without it.
- `docker-compose.yml` running the official Postgres 18 image, with a documented seed command that creates development data only.
- Drizzle config and the `generate` and `migrate` scripts.

**Acceptance**

- `pnpm db:up` starts local Postgres 18 and `pnpm db:migrate` applies migrations.
- A query without an owner filter fails the scoping test.
- The pool survives a restarted database connection.

**Replacement/expansion from the decisions**

- The `$defaultFn` fallback is **not** built. Neon is on Postgres 18 (D10), and a fallback would hide a wrong database. If the Neon project is not 18, stop and record O-S3-03 (D124, §11.1 item 12).
- The pool is lazy: importing `@saas/db` opens no socket. `getDb()` and `getPool()` create the singleton on first use. This is the only way `/health` and the build stay free (D128, D136).
- The short id uses the existing `SHORTCODE_LENGTH` and alphabet from `@saas/security`; Spec 3 adds no config field. If a future surface needs a different length, it is a new decision, not a per-call option (D45, D111).
- The scoping guard has two layers: `ownedBy(userId)` in the query helper and an ast-grep rule that rejects raw Drizzle calls under `apps/**`. The test proves a cross-user read returns zero rows; the rule proves an application cannot bypass the helper (D139).
- No soft-delete column is added to the three platform tables. `webhook_events` has a retention delete; `settings` and `job_runs` are retained as defined in §6.3. A feature table's delete semantics are decided by that feature's spec, not here (D140, §11.3 O-S3-07).
- The local database is the official `postgres:18` image; the existing compose file already uses 18 and the pinned Redis shim, so the change is the seed command and the test URL, not a new image (D138).
- `pnpm db:seed` refuses to run when `NODE_ENV=production` or when the URL does not contain the local host. It inserts only the fixture rows named in §6.5; it never invents a user or a page (rule 9).

**Tests (real Postgres, D138)**

- Id default: insert without an `id`, read a UUIDv7 whose timestamp prefix is within the test window.
- Timestamps: `created_at` and `updated_at` are `timestamptz`; a write in a non-UTC session still round-trips the same instant.
- Retry: open a second admin connection, terminate the pool's backend with `pg_terminate_backend`, then run a query; the single retry succeeds and the pool has a fresh client. A second failure is surfaced, not retried again.
- Transaction: a failure inside `db.transaction` is not retried by the outer helper.
- Scope: two fixture users, one row each; `ownedBy` returns only the caller's row; a raw query without the helper is rejected by the ast-grep fixture.
- Lazy: importing the package and building the app performs no `connect`; a counting proxy around `Pool` stays at zero.
- Seed guard: production or non-local URL is refused before a query.
- The suite is skipped only when `TEST_DATABASE_URL` is absent, and the guard prints the exact command to start the database. It never falls back to `DATABASE_URL`.

**Current state**

`packages/db` has `lib/retry.ts` and one unit test, Stryker 100%, and no config, schema, pool or scripts. `docker-compose.yml` has Postgres 18 and the Redis shim. The root `vitest.config.ts` has one project. `scripts/check-query-scope.mjs` is a text scan, not the D139 ast-grep rule.

**Settled decisions**

D10 (Postgres 18 and `uuidv7`), D22 (one database owner), D38 (Node 26), D45 (one config owner), D67 (no stub), D124 (casing, schema scope), D128 (pool), D138 (real Postgres project), D139 (`ownedBy` and the raw-Drizzle ban), D140 (retention), D142 (UTC timestamps), D163 (db mutation 100%).

**Work remaining**

1. Add `packages/db/drizzle.config.ts` with `dialect: "postgresql"`, `schema: "./schema.ts"`, `out: "./drizzle"`, `casing: "snake_case"`, and `dbCredentials.url` from `DIRECT_URL ?? DATABASE_URL`. Add a narrow `no-raw-process-env` ignore for this build-tool file with a comment; it is not runtime code.
2. Add `packages/db/lib/pool.ts`: lazy singleton, `max: 5`, `idleTimeoutMillis: 10_000`, `connectionTimeoutMillis: 10_000`, `query_timeout: 15_000`, `application_name: "splashh-api"`, `allowExitOnIdle` unset in production, and `pool.on("error", ...)` that logs and does not throw. Export `getPool()`, `getDb()`, `closeDb()`.
3. Add `packages/db/lib/owned-by.ts`: `ownedBy(table, userId)` typed to a table with a `userId` column, runtime rejection of an empty id, and a doc comment that a repository must call it in the same `where`.
4. Extend `packages/db/lib/retry.ts` to match `57P01` and `ECONNRESET`; keep exactly one retry; throw a typed error that preserves the SQLSTATE; add a guard that throws if called with an open transaction.
5. Add `packages/db/schema.ts` plus `lib/schema/*` for the three tables in §6.3, the enums, checks, indexes and append-only trigger. Export `schema` from the root.
6. Add root scripts `db:generate`, `db:migrate`, `db:seed`, `db:test`; add `drizzle-kit` scripts to `packages/db/package.json`; wire `pnpm db:seed` at the workspace root.
7. Add `packages/db/seed.ts` with the local fixture and the production guard.
8. Add the `database` and `integration` Vitest projects, `tests/setup/db-global.ts`, and the `test:db`/`test:integration` root scripts; add a `postgres:18` service to `weekly-verify.yml` and a path-gated `database` job to `ci.yml`.
9. Add the ast-grep rule `no-raw-drizzle` and its fixture; extend the guardrail meta-test count.
10. Update `packages/db/README.md`, `AGENTS.md` and `GLOSSARY.md`; remove `stub: true` only after the suite passes.

**Decisions needed**

- Soft delete versus hard delete per data type: not a Spec 3 blocker; no platform table needs either beyond retention. Feature specs decide their own table (D140). Recorded as a non-blocking note, not an invented convention.
- Neon on Postgres 18: a prerequisite. If false, stop (O-S3-03). Do not build the fallback.

### 5.2 T03.02 — Migration workflow and platform tables

**Requirement:** none named (platform data).

**Depends on:** T03.01.

**Ticket asks**

- Migration rules in `packages/db/AGENTS.md`: forward-only, one concern per migration, zero-downtime (add nullable, backfill, constrain), rollback note in each migration description.
- A CI job that applies all migrations to a fresh Postgres 18 and compares the schema to the Drizzle schema.
- Platform tables `webhook_events`, `settings` and `job_runs` with the columns named in the ticket.
- Database invariants as constraints: unique event id per provider, check constraints for enumerated statuses.
- `webhook_events` is append-only, with no updates except the processing status columns.

**Acceptance**

- Applying all migrations on an empty database succeeds, and re-running is a no-op.
- Inserting the same provider event id twice fails with a unique violation.
- The schema drift check fails when a migration and the Drizzle schema disagree.

**Replacement/expansion from the decisions**

- `job_runs` is created. D124 says "webhook_events and settings only", but T03.02 and T03.05 both require `job_runs`, and T03.05's heartbeat acceptance cannot be tested without it. D124's deferral is read as deferring `job_state` (the cross-run cursor), not the run ledger. The owner confirmed the ruling in this session; it is recorded in §11.1 item 1 and must be written into the decision log when the owner next reconciles the file.
- `webhook_events` has **no** `signature_verified` flag. An invalid signature is rejected before the insert, so a stored row is verified by construction. A boolean that can only be true is a stub column (D125, D152).
- `webhook_events` uses a Postgres enum for `provider` and `status`. A new provider or status is a migration, which is the point of an enumerated invariant.
- The append-only rule is a trigger, not only an application rule. The trigger allows changes to `status`, `processed_at`, `attempts` and `last_error`; it rejects changes to `provider`, `provider_event_id`, `event_type`, `payload` and `received_at`. Deletes are allowed so the retention job can work; the trigger does not block a delete.
- The migration description is the SQL file's leading comment block: purpose, rollback, and the deploy ordering note. Drizzle does not provide a separate description field; the comment is the durable record (D127).
- The drift check is: apply all migrations to a fresh database, then run `drizzle-kit generate` into a throwaway output directory. If it writes any file, the migration and the schema disagree. A second `drizzle-kit migrate` must report no pending migrations.
- `settings` keys are validated by a Zod map in `apps/api/src/settings/schemas.ts`, not by a database JSON schema. The database enforces `key` and `jsonb`; the application enforces the per-key shape. This keeps `@saas/db` free of product Zod schemas (D124).
- Retention: `webhook_events` 30 days, delivered by the T03.05 job; `settings` is retained forever (D140). The Neon dedupe is one `settings` row, overwritten with the current `billingCycle`; it does not accumulate per cycle. D140 does not set a `job_runs` period, so M0 retains the ledger (one row per run is negligible) and records the missing period as O-S3-05 rather than inventing 90 days.

**Tests (real Postgres, D138)**

- Fresh database: all migrations apply; a second run is a no-op; `drizzle-kit generate` writes nothing.
- Drift: mutate the schema file in a test fixture (or remove a column from a copy) and assert the drift command fails. The real repository is not mutated.
- Unique: the same `(provider, provider_event_id)` inserted twice raises `23505`; the same id under a different provider succeeds.
- Enums/checks: an unknown provider or status is rejected; `processed_at` set with status `received` is rejected by the check if the chosen invariant says so.
- Append-only: update `payload` fails; update `status` succeeds; delete succeeds.
- `settings`: a JSON object round-trips; the key is unique; `updated_at` changes on write.
- `job_runs`: a run id is unique; a finished run requires `finished_at`; the status check rejects an unknown value.
- The tests truncate only the tables they own; no test drops the schema.

**Current state**

No schema, no migration folder, no `drizzle.config.ts`, no CI database job and no `job_runs` table. `packages/db/AGENTS.md` has the must-never rules but not the migration rules.

**Settled decisions**

D124 (schema, casing, settings), D125 (`webhook_events`), D127 (migrations), D128 (`DIRECT_URL` for DDL), D137 (backup/restore), D140 (retention), D142 (timestamps), D150/D151 (deploy ordering), D163 (mutation gate).

**Work remaining**

1. Write the migration rules in `packages/db/AGENTS.md`, including the exact generate/migrate commands and the prohibition on `push` and hand edits.
2. Write `schema.ts` with the three tables, the two enums, the unique and check constraints, the indexes and the append-only trigger (via a generated SQL migration that Drizzle includes).
3. Generate `0000_platform.sql`; review it; add the header comment with purpose, rollback and deploy note. Do not edit the generated statements by hand.
4. Add `packages/db/tests/migrations.db.test.ts`, `constraints.db.test.ts` and `append-only.db.test.ts`.
5. Add `scripts/check-schema-drift.mjs` (or a Vitest database test) that applies migrations and runs `drizzle-kit generate` into a temp directory; fail on any output.
6. Add the `database` job to `ci.yml` (path filter: `packages/db/**`, `pnpm-lock.yaml`) and the `postgres:18` service to `weekly-verify.yml`.
7. Document the backup/restore decision as a link to D137 in the README; the drill itself is T03.08.
8. Update `README.md`, `AGENTS.md` and `GLOSSARY.md` with `webhook event`, `settings`, `job run`, `drift check`.

**Decisions needed**

- Backup and restore policy: closed by D137 (Neon PITR, RTO one hour, monthly drill). No open item.
- `job_runs` scope: owner confirmed; record the ruling. No open blocker.

### 5.3 T03.03 — API contract and Fastify skeleton

**Requirement:** none named (API foundation).

**Depends on:** T03.01 and T02.03.

**Ticket asks**

- `packages/api-contract`: oRPC contracts with Zod, OpenAPI generation, a shared error shape, free of Node core modules because the edge imports it.
- `apps/api`: Fastify on Node, `fastify-raw-body`, oRPC mounting, a request id on every request, structured request logging, CORS for the two frontends and subdomains, CSRF for cookie-authenticated routes, security headers, graceful shutdown, and an esbuild production bundle.
- An error mapper from `AppError` to the response shape (code, message key, request id) with no internals leaked.
- `GET /health` (no database query) and `GET /health/ready` (database and Redis).
- The versioning approach and the breaking-change rule in `apps/api/AGENTS.md`.

**Acceptance**

- A route defined in the contract is callable with a typed client and appears in the OpenAPI output.
- Every error response has the same shape and includes the request id.
- `GET /health` makes zero database queries.

**Replacement/expansion from the decisions**

- **No public OpenAPI endpoint.** D131 defers the served document to M1. T03.03's "appears in the OpenAPI output" is met by generating the document in a test and asserting every contract procedure and its method/path. The document is not mounted.
- **No `/health/ready` route.** D154 fixes the Spec 3 route set to `/health`, `/api/rpc`, `/api/inngest` and `/api/webhooks/{dodo,resend}`. T03.03's readiness probe is shipped as `checkReadiness({ db, redis })`, called by the provisioning check and by a database test. If the owner wants a mounted route, amend D154 first; do not add a route that the decision excludes. Recorded as O-S3-01.
- **The error code is not a message key in Spec 3.** The contract's `code` is the shared `ErrorCode` union. The human message is a stable English string for logs and API consumers; user-facing localized copy arrives with Spec 5's message files. `details` is optional, JSON-safe, and never contains a stack, SQLSTATE or provider response.
- **`system.info` is the one contract procedure.** Input is an empty strict object; output is `{ version: string, commit: string }`; it sets `cache-control: no-store`. It reads env values only, never the database (D145).
- **OpenAPI generation is a build/test concern.** It uses `@orpc/openapi` and a generator script in `apps/api`; it does not import the database or start a listener.
- **Versioning:** no `/v1` prefix. Internal callers deploy together. A breaking change is expand-then-contract over at least one deploy: add the new field or procedure, migrate callers, then remove the old one. A public API version is a later decision.
- **CORS:** exact origins from `site.urls.app` and `site.urls.marketing`; `credentials: true`; methods `GET, POST, OPTIONS`; allowed headers `content-type, x-request-id`; `maxAge: 600`. `CORS_DEV_ORIGINS` is an optional comma-separated exact list, allowed only when `NODE_ENV !== "production"`; the env schema rejects it in production. A wildcard is never used (D133).
- **CSRF:** an `onRequest` hook for unsafe methods on `/api/rpc` requires an `Origin` header that is in the allowlist. `/api/auth/*` is not mounted in Spec 3; when Spec 4 mounts it, the same hook applies. Webhooks and `/api/inngest` are exempt because they authenticate by signature. In M0 the API sets no cookies; the hook is the contract for the cookie-authenticated routes that follow (D133).
- **Request id:** generated by `newRequestId()` from `@saas/security` (a thin `randomUUID` wrapper) or Fastify's configured `genReqId`; returned as `x-request-id`; included in every log line and error body. Do not use the default `req-1` counter (D135).
- **Logging:** Fastify's built-in pino, not `pino-http`. Remove `pino-http` from `apps/api/package.json`. Level from `LOG_LEVEL`; test uses `silent`; production uses `info`. Redaction list is the one in §6.8.
- **Security headers:** `@fastify/helmet` with the defaults that suit a JSON API, plus HSTS in production. No CSP is needed on a JSON response; the frontends own their CSP.
- **Graceful shutdown:** SIGTERM and SIGINT call `app.close()`, then `closeDb()`, with a ten-second forced-exit timer. A second signal exits immediately with code 1.
- **Build:** esbuild target `node26`, format ESM, platform node, external `pg-native`, source map emitted for Sentry upload. The bundle starts `dist/index.js`; no `tsx` in production.

**Tests (seam 1 and seam 3)**

- Contract: type-level `expectTypeOf` for `AppClient`, the `system.info` input/output and the `ErrorCode` union; a strict-object scan over every exported schema; an OpenAPI generation test that asserts the procedure, method, path, response and error schema.
- Typed client: an in-process oRPC client calls `system.info` through the router and receives the typed output; a second test calls the same procedure through `app.inject` and checks the HTTP envelope.
- Health: `app.inject({ method: "GET", url: "/health" })` returns 200, a body with status and uptime, and `cache-control: no-store`; the injected `db` port is a proxy that throws on any property access, proving zero queries.
- Readiness: `checkReadiness` returns `{ db: true, redis: true }` against the real Postgres project and the local Redis shim; a closed port returns `{ db: false }` or `{ redis: false }` without throwing.
- Error shape: a handler throws `AppError("NOT_FOUND", ...)` and an unexpected `Error`; both responses have `error.code`, `error.message`, `error.requestId`; the unexpected one is `INTERNAL` and contains no stack or SQL.
- Request id: every response has `x-request-id`; the value equals `error.requestId`; a supplied `x-request-id` from an untrusted client is ignored, not echoed.
- CORS: allowed origin gets the origin header; a foreign origin gets no allow header and a preflight is rejected; `CORS_DEV_ORIGINS` is inert in production.
- CSRF: POST to `/api/rpc` without `Origin` is 403; with a foreign origin is 403; with the app origin reaches the handler; the webhook route is exempt.
- Headers: `x-content-type-options: nosniff`, `referrer-policy`, and HSTS only in production.
- Shutdown: a test calls `close()` with an in-flight delayed handler and asserts the handler completes before the close resolves; the forced timer is not reached.
- 404 and 405 use the same error envelope.

**Current state**

`packages/api-contract` exports nothing. `apps/api` loads env and exits. There is no Fastify instance, no contract, no request id, no CORS, no CSRF, no helmet, no error mapper, no health route, no OpenAPI test and no shutdown. `pino-http` is installed; the build target is `node24`.

**Settled decisions**

D94 (`/health`), D103 (oRPC), D130 (API shape), D131 (route set), D132 (contract), D133 (CORS/CSRF/previews), D135 (logging and PostHog), D144 (esbuild Node 26), D145 (`system.info`), D147 (error format), D154 (route set), D163 (mutation gate).

**Work remaining**

1. Write `packages/api-contract/index.ts`: `contract`, `systemInfo`, `AppClient`, `ErrorCode`/`errorCodeSchema`; export only root files; no Node import.
2. Replace the strict-objects test with a recursive scan and add contract type tests and the OpenAPI generation test.
3. Add `apps/api/src/server.ts` with `buildApp(deps)`; `deps` includes `db`, `redis`, `inngest`, `clock`, `logger` and `now`. Production `src/index.ts` calls `buildApp()` with the real deps and `listen`.
4. Add `apps/api/src/errors.ts` with `toErrorEnvelope` and the oRPC `onError` mapper; add `apps/api/src/request-id.ts`.
5. Add `CORS_DEV_ORIGINS` to `apps/api/src/env.ts` with a production refinement; add the CORS, CSRF, helmet and raw-body plugins.
6. Add `apps/api/src/routes/health.ts` and `apps/api/src/readiness.ts`; keep both out of the database import path at module load.
7. Add the oRPC router, the `system.info` handler and the `/api/rpc` mount.
8. Add `apps/api/src/shutdown.ts`; wire signals in `index.ts`.
9. Change the esbuild target to `node26`, add `--sourcemap`, and remove `pino-http` from dependencies.
10. Add the versioning rule to `apps/api/AGENTS.md`; update `README.md` and `GLOSSARY.md`.
11. Add the `CORS_DEV_ORIGINS` row to `.env.example` and the env test. Apply D144's env additions now: `LOG_LEVEL`, `TEST_DATABASE_URL`, `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEY_ID`/`SENSITIVE_DATA_KEYS`, `INNGEST_EVENT_KEY`/`INNGEST_SIGNING_KEY`, `RESEND_API_KEY`/`RESEND_WEBHOOK_SECRET`, `NEON_API_KEY`/`NEON_PROJECT_ID`/`NEON_API_BASE_URL`, `RESEND_API_BASE_URL`, `CLOUDFLARE_API_BASE_URL`, `OPS_ALERT_EMAIL`; names only, no values.

**Decisions needed**

- API error format and versioning: closed by D103, D132, D147 and the no-version rule above.
- CORS and CSRF specifics: closed by D133 and §6.6.
- `/health/ready` route: D154 wins; O-S3-01 records the owner choice.

### 5.4 T03.04 — Webhook framework

**Requirement:** none named (webhook transport).

**Depends on:** T03.02, T03.03 and T02.04.

**Ticket asks**

- One reusable pipeline: raw body, provider signature (HMAC with `timingSafeEqual`), replay window, store by event id, 2xx quickly, then process through a handler registered by provider and event type.
- `registerWebhookHandler(provider, eventType, handler)`. Specs 9 (Brevo) and 13 (Dodo) register handlers. The ticket ships the pipeline and a test-only provider.
- Ordering: events for one subject are processed in a safe order; out-of-order events compare state versions.
- Replay: a replayed event id is acknowledged and changes nothing.
- Failed processing is retried by a T03.05 job with a retry limit, then marked failed and alerted.

**Acceptance**

- A valid signed event is stored once and processed once.
- A bad signature is rejected and not stored as processed.
- Replaying the same event id changes nothing.
- A handler that throws leaves the event retryable.

**Replacement/expansion from the decisions**

- **The real Dodo and Resend routes are mounted; no test-only provider exists.** D152 supersedes the ticket's test-only provider. The tests use the real route, a known test secret and a captured payload. Spec 13 registers billing handlers; Spec 9's Brevo is replaced by Resend (D141, D148).
- **No sweep job.** D149: Inngest retries the function; a send failure returns 500 so the provider retries; a row still `received` after 24 hours alerts; a `failed` row is replayed by an operator. The ticket's "retried by a job" is Inngest retry plus the operator path, not a cron scan.
- **Ordering is a handler obligation, not a transport feature.** The transport guarantees at-least-once delivery and dedupe. M0 has no subject or version column. A handler that needs ordering receives `receivedAt` and compares its own state version; Specs 9 and 13 define those versions. The transport test proves two events are delivered in arrival order from Inngest's event id, not that business state is ordered.
- **The signature is verified before any insert.** There is no `signature_verified` column; an invalid request never reaches the table.
- **Raw body** is enabled only for the webhook routes, with `bodyLimit` from `limits.webhooks.bodyLimitBytes` (256 KiB). A larger body is rejected before the signature check.
- **Dodo** uses the `dodopayments` SDK's `unwrap(rawBody, signature, secret)` and its five-minute tolerance. **Resend** uses the Svix v1 scheme: HMAC-SHA256 over `${svix-id}.${svix-timestamp}.${rawBody}`, base64 compare against each `v1,` value, five-minute timestamp tolerance, `timingSafeEqual`. The shared helper lives in `@saas/security` and takes the raw bytes (D125, D141).
- **Dedupe key** is the database unique `(provider, provider_event_id)`, and the Inngest event id is `${provider}:${provider_event_id}`. The insert uses `onConflictDoNothing().returning()`; a returned row means "new", no row means "duplicate".
- **Status gate:** a duplicate in `received` is re-enqueued; `processing`, `processed` and `failed` are acknowledged without a send. This repairs a failed first enqueue without reprocessing a finished event.
- **Handler registry** is typed: `registerWebhookHandler(provider, eventType, handler)`; the handler receives `{ id, provider, providerEventId, eventType, payload, receivedAt }` and returns a result. Unknown event types are acknowledged and logged; the row is marked `processed` with `last_error = null` and a `webhook.no-handler` log. Spec 13 registers before billing events are expected; M0 has no billing.
- **Failures:** a thrown handler updates `status = 'failed'`, `attempts = attempts + 1`, `last_error` to a sanitized string, and emits one Sentry event plus one ops alert. Inngest retries before this final state. A retryable throw does not mark `failed`; the function's final failure handler does.
- **Response:** 200 `{ received: true }` on new or duplicate; 401 on a bad signature; 413 on too large; 500 on an enqueue failure. The body is small and never echoes the payload.
- **Provider enum:** only `dodo` and `resend` at M0. A new provider is a migration.

**Tests (seams 1, 2 and 4)**

- Valid Dodo: sign the raw body with a known test secret and a current timestamp; assert 200, one `webhook_events` row, status `processed` after the Inngest function runs, and one handler call.
- Valid Resend: the same through the Svix headers; assert one row and one call.
- Invalid: wrong secret, stale timestamp, missing header, tampered body; each returns 401, inserts zero rows and logs `webhook.rejected`.
- Replay: send the same signed body twice; the second returns 200, the row count stays one and the handler count stays one.
- Duplicate while `received`: insert a `received` row, delete the Inngest event (or simulate a failed send), send again; the second enqueue happens and the handler runs once.
- Duplicate while `processing`/`processed`/`failed`: no second enqueue.
- Enqueue failure: the Inngest send throws; the route returns 500 and the row stays `received`.
- Handler throws: the Inngest function retries, then the final failure marks `failed`, increments `attempts`, stores a sanitized error and sends one alert.
- Unknown type: stored, acknowledged, marked `processed`, one `webhook.no-handler` log.
- Ordering: two fixture events arrive in order; both handlers see them; reversing arrival is documented as handler-owned, not asserted as a transport guarantee.
- Body limit and malformed JSON after a valid signature: 400/413, no row.
- The signature helper has a timing-safe property test and known-vector tests.

**Current state**

No webhook route, table, helper, registry, Inngest function or raw-body plugin. `fastify-raw-body` is installed.

**Settled decisions**

D91 (webhook verify), D119 (Inngest), D125 (`webhook_events` and verify), D141 (Dodo signature and window), D148 (Resend), D149 (no sweep), D152 (real routes), D155 (alerts).

**Work remaining**

1. Add `verifyDodoSignature` and `verifyResendSignature` to `@saas/security`, with raw `Buffer` input and no JSON parse.
2. Add `limits.webhooks.replayWindowSeconds = 300` and `bodyLimitBytes = 262_144` to `packages/config/limits.ts`.
3. Add `apps/api/src/webhooks/registry.ts`, `pipeline.ts`, `dodo.ts`, `resend.ts` and the two route registrations.
4. Register `fastify-raw-body` with the webhook paths only; add the body-limit test.
5. Add the Inngest webhook function in `apps/api/src/jobs/webhook-event.ts`: load by id, status gate, dispatch, mark processed/failed, alert on final failure.
6. Add the 24-hour stuck-row alert to the daily maintenance job.
7. Add `apps/api/tests/webhooks/*.test.ts` and the database tests for the unique/append-only behavior.
8. Document the test secret in `docs/dev-setup.md` and the replay procedure in `docs/runbooks/jobs.md`.
9. Update the API AGENTS and GLOSSARY with `webhook event`, `replay window`, `handler registry`.

**Decisions needed**

- Replay window per provider: D141 closes Dodo at five minutes; Resend's Svix default is five minutes. No open.
- Ordering: handler-owned; Specs 9 and 13 define state versions. No M0 blocker.
- Test-only provider: superseded by D152; no stub provider.

### 5.5 T03.05 — Background jobs

**Requirement:** PLT-02.

**Depends on:** T03.02 and T03.03.

**Ticket asks**

- An Inngest client and function registry mounted on Fastify at `/api/inngest`.
- A job wrapper that records each run in `job_runs`, applies a retry policy with backoff, makes steps idempotent, and sends a failure alert (Sentry plus the alert channel).
- Rules in `AGENTS.md`: jobs never hold state in memory, every job is safe to run twice, and scheduled jobs state their cron in config.
- One real platform job: a daily platform heartbeat that writes a `job_runs` row and is checked by monitoring.
- A manual retry path for failed jobs (the admin task is listed in T15.01).

**Acceptance**

- A job survives an API restart mid-run and completes after retry.
- A failing job retries, then alerts.
- The heartbeat job shows runs in `job_runs`.

**Replacement/expansion from the decisions**

- **The daily maintenance job is the heartbeat.** D123 defines one daily job with two steps: purge expired rows, then read Neon consumption. Its `job_runs` row is the heartbeat evidence. There is no second empty job that only writes a row.
- **Inngest Cloud, not self-hosted.** D119. The local development path is the Inngest dev server (D146); production uses the cloud app id and keys from env.
- **Cron is config.** `limits.ops.jobs.maintenanceCron = "0 5 * * *"` (05:00 UTC) and `limits.ops.jobs.retries = 3` in `packages/config/limits.ts`. The hour is an operational choice, not a product value; it is still config so it is not buried in a function.
- **Alert channel.** D155: one email to `OPS_ALERT_EMAIL` through the Resend REST API, sent with `safeFetch`, plus a Sentry event. No second email package path. The email contains the job name, run id, error class and a link; no payload, no PII.
- **Retries.** Inngest's `retries: 3` with exponential backoff; each failed attempt is visible in the run history. A final failure is caught by the function's `onFailure` handler, which writes `status = 'failed'`, the sanitized error and one alert. A retryable throw does not write `failed`; only the final failure does.
- **Idempotency.** Each step is a named Inngest step. The purge step deletes by cutoff and returns counts; running it twice deletes zero the second time. The Neon alert step sends first, then writes the billing-cycle dedupe key in `settings`; a crash between the two can duplicate an alert, which is preferable to missing one, and a normal replay sees the key and skips. The job wrapper inserts a `job_runs` row with a unique Inngest run id, so a duplicate delivery cannot create a second ledger row.
- **No in-memory state.** The function reads everything it needs from `job_runs`, `settings` or the database inside a step. A module-level variable is forbidden by the AGENTS rule and by review.
- **Manual retry.** At M0 the path is the Inngest dashboard's rerun action plus the runbook; T15.01 later adds an admin UI. The runbook includes the exact dashboard steps and the SQL to inspect a stuck row.
- **Neon consumption.** The step calls the Neon API at `NEON_API_BASE_URL` with `NEON_API_KEY` and the project id from `NEON_PROJECT_ID`; it compares the current billing-cycle compute hours to the plan allowance recorded in config. The thresholds are `limits.ops.alerts.warnAtPercent` (70) and `criticalAtPercent` (90). If the key, base URL or project id is absent, the step fails loudly in production; locally it logs `job.neon.skipped` and succeeds. This is an engineering integration, not a product value.
- **No cron Worker.** D136. The 13-minute keep-warm Worker in T03.08 is not built; Better Stack's 3-minute ping is the keep-warm.
- **Restart safety** comes from Inngest step memoization, not from the API process. The test restarts the API process between two steps while the dev server holds the run.

**Tests (seams 1, 2 and 4)**

- Handshake: `GET /api/inngest` through `app.inject` with `INNGEST_DEV=1` returns the exact function count and the expected ids. Adding a function without updating the test fails (D146).
- Heartbeat: run the maintenance function against the dev server with a seeded expired row and a fake Neon response (MSW for the provider only); assert one `job_runs` row with `succeeded`, the expired row gone and one Neon usage call.
- Idempotency: run it twice; the second purge deletes zero, the alert does not send twice, and the run ledger has two runs (two genuine runs, not two ledger rows for one run).
- Retry: a fixture function throws twice then succeeds; assert three attempts, one `succeeded` run, no alert.
- Final failure: a fixture function always throws; assert four attempts (initial plus three retries), one `failed` run, one Resend alert and one Sentry event.
- Restart: spawn the API as a child process with the dev server, start a function that has a `step.sleep`, kill and restart the child, then let the run finish; assert `succeeded` and one ledger row.
- Duplicate run id: insert the same Inngest run id twice; the unique constraint rejects the second.
- Alert email: MSW captures the Resend request; assert the subject, the run id and no payload.
- The dev server is part of the documented local services; CI starts it in the database/jobs job only, not in the offline `pnpm verify`.

**Current state**

No Inngest client, function, route, wrapper, `job_runs` table or dev server. `inngest@4.26.2` and `@sentry/node` are installed. `limits.ops` has the minute budget but no cron or retries.

**Settled decisions**

D119 (Inngest Cloud), D123 (daily maintenance + Neon), D140 (retention), D142 (timestamps), D146 (dev server), D149 (no sweep), D155 (alert channel), D163 (mutation).

**Work remaining**

1. Add `apps/api/src/jobs/client.ts`, `functions.ts`, `maintenance.ts`, `webhook-event.ts` and `run.ts` (the wrapper).
2. Add `limits.ops.jobs` and `limits.ops.neon` (100 CU-hours/month, D123) to `packages/config/limits.ts`; add `NEON_PROJECT_ID`, `NEON_API_KEY` and `NEON_API_BASE_URL` to env (optional at boot, required in production by the provisioning check).
3. Add `apps/api/src/routes/inngest.ts`; mount the serve handler with the functions array.
4. Add the `job_runs` insert/update inside the wrapper and the unique run id; add the failure handler and the alert sender (`RESEND_API_BASE_URL`, `OPS_ALERT_EMAIL`).
5. Add the daily job's `webhook_events` cleanup only. Do not delete `job_runs`; O-S3-05 is the missing policy.
6. Add the Neon usage adapter and MSW fixture; add the threshold dedupe in `settings`.
7. Add `docs/runbooks/jobs.md`; add the Inngest dev server to `docker-compose.yml` or the documented `pnpm dev` command.
8. Add the tests in `apps/api/tests/jobs/*` and the restart child-process harness.
9. Add the job AGENTS rules to `apps/api/AGENTS.md`; update `README.md` and `GLOSSARY.md`.

**Decisions needed**

- Inngest Cloud or self-hosted: D119 closes it.
- Alert channel and paging: D155 closes it (email plus Sentry; the owner is on call).
- Manual retry UI: deferred to T15.01; the Inngest dashboard is the M0 path.

### 5.6 T03.06 — Observability

**Requirement:** none named (observability).

**Depends on:** T03.03 and T02.02.

**Ticket asks**

- `pino` logging with redaction of tokens, passwords and email addresses, request ids and log levels from config.
- Sentry in `apps/api`, `apps/web` and `apps/marketing`, with release tagging, source maps and scrubbing of personal data.
- PostHog (product analytics and feature flags): server and client setup, consent, a typed wrapper with event names from one list, and no PostHog for creator-facing analytics (the `events` table, Spec 14).
- Log retention and access notes in `docs/adr/`.

**Acceptance**

- A thrown error in each app reaches Sentry with the release and no personal data.
- Logs never contain a password, token or full email address.
- PostHog events go out only after consent where consent is required.

**Replacement/expansion from the decisions**

- **PostHog is deferred to Spec 4 and has no client or server initialisation here.** D135: server-side only, ID-only, no PostHog script on public pages. T03.06's PostHog line is replaced by "no PostHog in Spec 3"; the consent and typed-wrapper tests belong to Spec 4. No `posthog-node`/`posthog-js` import is added.
- **Feature flags stay compile-time config.** `defaults.flags` remains the source. No runtime flag endpoint, no PostHog flags. The S15-3 split is a Spec 4/15 question.
- **Sentry is wired in all three apps in production.** D153. The API DSN is required in production only; the frontend DSNs are required for a production build by the provisioning check. A local build without a DSN logs a warning and continues.
- **Release tag** is the commit SHA exposed by the deploy environment (`RENDER_GIT_COMMIT` for the API, `GIT_COMMIT_SHA`/`SENTRY_RELEASE` for the Workers). It is never the literal `"unknown"` in production.
- **API events are 5xx only.** `beforeSend` drops `AppError` with status below 500 and never captures a 4xx. The event includes `requestId`, route and method, not the body.
- **Source maps:** the API build emits a source map and uploads it with `@sentry/cli` when `SENTRY_AUTH_TOKEN` is present; the frontends use the framework integration's upload. The auth token is a CI secret, never a runtime env var.
- **Scrubber** runs in `beforeSend` and `beforeBreadcrumb` in all three apps. It removes/replaces email addresses, `Authorization`/`Cookie` headers, `Bearer ...`, `sp1.`/`sk_`/`re_`/Dodo secret prefixes, and any `password`/`token` field. It is a pure function with known-vector tests.
- **Logging:** JSON through Fastify pino; level from `LOG_LEVEL` (`debug` local, `info` production, `silent` test). Every line has `requestId`, `route`, `method`, `status`, `durationMs`. IP, user agent, cookies, authorization, query strings and bodies are not logged.
- **ADR 0011** records: what is logged, the Render log retention of 7 days, the Sentry 30-day lookback (D140), who can read production logs (the owner), and the prohibition on PII. It does not invent a paid log sink.
- **The `events` table and creator analytics are Spec 14.** No `events` table is created here.

**Tests**

- Redaction: a table of sample payloads (password, token, authorization, cookie, email, `sp1_`, `sk_`, `re_`, Dodo key) passed through the pino redact configuration and the Sentry scrubber; each output has the sentinel and no original value.
- Logger shape: `app.inject` produces a JSON line with `requestId`, route, status and duration; no `req.headers.authorization` or body.
- Sentry filter: `beforeSend` drops a 4xx `AppError` and a 500 `AppError`? The rule is 5xx captured, 4xx dropped; `INTERNAL` captured with no stack in the envelope.
- Scrubber property test: a random nested object with a secret field never serialises the secret.
- Frontend: the Sentry init function is unit-tested with a fake options object; it refuses to initialise without a DSN in production and sets `sendDefaultPii: false`.
- The manual sentry self-test (`scripts/sentry-selftest.mjs`) is run once per app in provisioning, not in `pnpm verify`.
- ADR 0011 link exists in the README and the AGENTS file.

**Current state**

No pino configuration, no Sentry initialisation, no scrubber, no ADR 0011. `pino-http` is installed; `@sentry/*` and PostHog packages are installed but unused. The API env has a Sentry DSN; the frontends have no DSN key.

**Settled decisions**

D82 (native secrets), D91 (headers), D126 (previews), D135 (logging and PostHog), D140 (retention), D144 (build), D153 (Sentry required in production).

**Work remaining**

1. Add `apps/api/src/logger.ts` with the redact list and level; remove `pino-http`.
2. Add `apps/api/src/observability/sentry.ts` with init, `beforeSend`, the scrubber and the 5xx filter; call it before `buildApp`.
3. Add `apps/web/src/observability/sentry.tsx` and `apps/marketing/src/observability/sentry.ts`; initialise in the entry point and the Astro integration.
4. Add `PUBLIC_SENTRY_DSN` and `VITE_SENTRY_DSN` (plus release) to the frontend envs and `.env.example`; add the production checks.
5. Add `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` to the build secret list (CI for the Workers, Render for the API); make the upload conditional and never read the token at runtime.
6. Add `packages/security/src/scrub.ts` (pure) and its tests; use it in all three apps.
7. Add `@sentry/cli` as a root devDependency for the source-map upload; note the MIT licence and the intake reason in the PR.
8. Add `docs/adr/0011-log-retention-and-access.md`; link it from the README.
9. Add the redaction tests and the logger shape test; add the Sentry self-test script.
10. Update the three apps' AGENTS/README/GLOSSARY with the logging and Sentry rules.
11. Do not add PostHog. Record the deferral in the AGENTS files and the spec's out-of-scope list. Remove `posthog-node`/`posthog-js` until Spec 4, unless a package already imports them by then.

**Decisions needed**

- Log retention and who reads production logs: D140 and ADR 0011 close it.
- PostHog flags vs config: deferred to Specs 4 and 15; no M0 blocker.
- Sentry optional or required: D153 closes it for production.

### 5.7 T03.07 — Deployment and environments

**Requirement:** none named (deployment).

**Depends on:** T03.03, T02.02 and T01.06.

**Ticket asks**

- `render.yaml` for `apps/api`: build command, start command, health check path, environment groups.
- Cloudflare Workers configuration for `apps/marketing` and `apps/web`, uploading only the build output, never `.astro` source.
- An environment matrix: local, preview, production (and staging if decided), with the database branch, Redis and provider test keys each uses.
- Preview environments with the Better Auth `bearer()` gate, unreachable in production.
- DNS on Cloudflare: apex and subdomains, email-authentication records from T09.04, and a written cutover guide.
- CI deploy workflows with manual approval for production and a documented rollback.
- Secret sync from Infisical to Render and Cloudflare.

**Acceptance**

- A merge to `main` deploys the API to Render and both frontends to Cloudflare.
- A preview deploy is reachable only with the preview gate.
- Rolling back to the previous release is documented and tested once.

**Replacement/expansion from the decisions**

- **Previews:** the bearer gate and preview auth are **not built**. D126: marketing previews are read-only and noindexed; the web preview is off; a preview never writes production data and never proxies a mutation. Preview branches are not created automatically; a marketing preview is an explicit deploy of a branch. "Reachable only with the preview gate" is replaced by "the web preview does not exist, and the marketing preview serves public pages only, with no API writes and no CORS origin." D133 also forbids a wildcard `pages.dev` origin.
- **Manual production approval is removed.** D150: a push to `main` deploys, and `workflow_dispatch` is the manual path. D151: one trigger, with a manual escape hatch. There is no environment reviewer and no approval wait.
- **Infisical is not used.** D82: secrets stay native — Render environment variables, `wrangler secret`, GitHub Actions secrets, and a local `.env`. gitleaks remains the leak guard. T03.07's Infisical line is deleted.
- **Environments are local, preview and production. There is no staging.** D126. A preview uses the marketing Worker only; it has no database branch, no Redis, no provider keys and no API writes.
- **`render.yaml` keeps `autoDeploy: false`.** D127/D150. Only the workflow calls the deploy hook. The health check stays `/health`.
- **Deployment order is migrate -> API -> marketing -> web -> smoke.** D127. A failed migration stops before Render. The frontends do not depend on the new schema, but they are deployed after the API so a smoke failure has one candidate.
- **The workflow is push-triggered with a full checkout and a merge-base diff.** `on.push.paths` and shallow checkout are forbidden because they miss shared-package changes and the merge base.
- **Concurrency is `deploy-production` with `cancel-in-progress: false` and a ten-minute timeout.** Two deploys never overlap, and a hung hook fails the job.
- **The changed-path gate** includes `apps/**`, `packages/**`, `pnpm-lock.yaml`, `package.json`, `turbo.json`, `render.yaml`, `wrangler` config and the deploy workflow. A shared package change deploys all three apps.
- **The Worker origins come from `@saas/config`.** `apps/marketing/astro.config.mjs` uses `site.urls.marketing` and `apps/marketing/wrangler.jsonc` / `apps/web/wrangler.jsonc` use the routes from `routes`/`site`. No `example.com` literal survives.
- **Apex, `app`, `api`, `www` and `status`** are the only hosts. `www` is a Cloudflare redirect rule to the apex (301). Custom creator domains are out of scope (D115).
- **Email records are not invented.** The cutover guide tells the operator to paste the SPF, DKIM and DMARC values Resend issues for the sending domain (T09.04). Cloudflare Email Routing handles `support@` as the D148 inbound path. No literal record value is committed.
- **Rollback is a revert commit** (D151), which redeploys the previous code through the same workflow; it is not a re-dispatch of an old SHA. Migrations are forward-only, a destructive schema change is prevented by expand-then-contract, and data loss is handled by the restore runbook. The revert path is tested once against the first production release and recorded in `docs/runbooks/deploy.md`.
- **Secrets:** `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET` (later), `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `SENTRY_DSN`, `SENTRY_AUTH_TOKEN` (CI only), `NEON_API_KEY`, `NEON_PROJECT_ID`, `OPS_ALERT_EMAIL`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CORS_DEV_ORIGINS` (local only), `LOG_LEVEL`. The authoritative names are `apps/api/src/env.ts`; do not duplicate the list in code.

**Environment matrix**

| Concern   | Local                           | Preview                                       | Production                                           |
| --------- | ------------------------------- | --------------------------------------------- | ---------------------------------------------------- |
| API       | `pnpm dev`, local Fastify       | none                                          | Render free, Virginia                                |
| Marketing | `astro dev`                     | Cloudflare preview Worker, read-only, noindex | Cloudflare Worker at apex and `www` redirect         |
| Web       | Vite dev                        | off                                           | Cloudflare Worker at `app`                           |
| Database  | Postgres 18 container           | none                                          | Neon Postgres 18, pooled runtime URL, direct DDL URL |
| Redis     | Upstash Redis shim              | none                                          | Upstash REST                                         |
| Inngest   | dev server                      | none                                          | Inngest Cloud                                        |
| Email     | Resend test key or captured MSW | none                                          | Resend live                                          |
| Payments  | Dodo test key                   | none                                          | Dodo live                                            |
| Sentry    | optional/off                    | optional                                      | required                                             |
| PostHog   | off                             | off                                           | off in Spec 3                                        |

**Tests (seam 4 and a manual smoke)**

- Parse `render.yaml`: one service, `runtime: node`, `autoDeploy: false`, health check `/health`, build includes the filter/build, start runs the bundle, and the env keys include the new production names. Fail if `autoDeploy` is true or a pre-deploy command mutates the schema.
- Parse both `wrangler.jsonc` files: route host equals the config, no `example.com`, no `.astro` upload path, assets directory is the build output, and `workers_dev` is false in production.
- Parse the deploy workflow: `fetch-depth: 0`, a merge-base diff, `cancel-in-progress: false`, a migrate job before the API job, a migration-diff step before the hook, the Render hook, both `wrangler deploy` calls, and the smoke job. Assert no `environment:` reviewer block.
- Parse the Astro config: `site` equals `site.urls.marketing`; no literal example.com.
- A migration-diff test: a deliberate schema change without a migration fails the step (the same script as T03.02).
- Manual smoke: after the first deploy, `curl` the API health, the marketing root, the web root and `www` (expect 301); record the result. This is not in `pnpm verify`.

**Current state**

`render.yaml` exists with one free service and `autoDeploy: false`, but no deploy workflow. The Workers have placeholder example.com routes; the Astro config has a placeholder site. There is no env matrix, no cutover guide, no provisioning check and no rollback doc.

**Settled decisions**

D82 (native secrets), D95/D108 (hosts and site values), D110 (secret scanning), D111 (hardcoded URLs), D115 (custom domains), D122 (Node 26), D126 (previews, no staging), D127 (deploy order), D128 (direct URL), D136 (no cron), D143/D144 (env, build), D148 (email), D150 (push deploy), D151 (manual dispatch).

**Work remaining**

1. Update `render.yaml` with the new env keys, the exact build/start commands and `autoDeploy: false`; keep the free plan and Virginia.
2. Add `status: "https://status.splashh.me"` to `site.urls` and the `Site` type; replace the marketing `site`/sitemap and both `wrangler.jsonc` routes with `@saas/config` values. The `www` redirect target is `site.wwwRedirect`, not a literal.
3. Add `.github/workflows/deploy.yml` with the jobs and concurrency above.
4. Add `scripts/check-migration-diff.mjs`; use it in the workflow.
5. Add `docs/runbooks/provisioning.md`, `deploy.md`, `dns-cutover.md` and `rollback.md` (or one file with sections) and the env matrix table.
6. Add `scripts/provision-check.mjs`: required env names, DNS A/CNAME, `/health`, Inngest reachability, Upstash ping, `www` 301, certificate validity; fail on a missing production value.
7. Add the one-time smoke script.
8. Add the deploy-artifact tests and the fixture that fails if a literal example.com appears.
9. Update the apps' AGENTS/README/GLOSSARY with the deploy order and preview rules.
10. Document the native-secret locations and the gitleaks exclusion for `.env.example`.

**Decisions needed**

- Domain: D95/D108 close it (`splashh.me`, three subdomains, `www` 301).
- Number of environments and preview database branches: D126 closes it (local, marketing-only preview, production; no preview DB).
- Always-on Render timing: D136 closes it (Better Stack 3-minute ping; no 13-minute cron).
- Staging: not created (D126).

### 5.8 T03.08 — Edge cache, keep-awake, and platform monitoring

**Requirement:** none named (operations).

**Depends on:** T03.07.

**Ticket asks**

- A Cloudflare Cache Rule (or explicit cache call) so creator pages are cached at the edge, verified on a real deploy by checking cache headers. A deploy-versioned key `/{slug}?v=<deployId>` and a purge-by-URL helper that calls the Cloudflare API from Fastify (used by T07.02).
- A cron Worker pinging `/health` every 13 minutes so the free Render instance does not sleep.
- Uptime monitoring for public pages, the API and booking, with alerts against the 99.9% target.
- Budget watches with alerts: Neon compute hours, Cloudflare daily requests, Upstash commands, Inngest runs/steps, Brevo and SES limits, and Dodo fees.
- Backup and restore: the Neon PITR window recorded, and a restore drill performed once before launch.
- An incident process note: who is on call and how creators are told about downtime.

**Acceptance**

- The first creator-page request misses and the second hits (deploy-time cache header test).
- The API does not sleep for 24 hours with only the cron ping.
- Each watch fires a test alert.

**Replacement/expansion from the decisions**

- **No cron Worker.** D136: Better Stack pings `/health` every three minutes; that is the keep-warm. The 13-minute Worker is deleted from the ticket. "Does not sleep for 24 hours" is demonstrated by the monitor history, not by a Worker.
- **The cache rule is applied in Spec 7.** D134. Spec 3 ships the purge-by-URL helper, the deploy-versioned key and the cache runbook; the rule, the HIT/MISS/HIT proof and any header test belong to Spec 7. T03.08's first acceptance item is deferred, not dropped. Recorded in §11.1 item 9.
- **The cache key is `https://splashh.me/@{slug}?v=<deployId>`.** D18a gives the `?v=` form; D95 gives the `/@` path. `<deployId>` is the short commit SHA (`GIT_COMMIT_SHA` or `RENDER_GIT_COMMIT`). It is not a settings row and not a handoff from the Worker.
- **The purge helper** calls `POST ${env.CLOUDFLARE_API_BASE_URL}/zones/{zone}/purge_cache` with `{ files: [url] }` through `safeFetch`, using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ZONE_ID`. If any of the base URL, token or zone is absent, it logs `cache.purge.skipped` and returns a typed "disabled" result; the caller (T07.02) decides whether that is fatal. It never calls `caches.default.delete()` from a Worker.
- **Cache verification** on Cloudflare Free is a prerequisite. D134 says verify on a real deploy before T07.02 depends on it. If the Free plan refuses the purge method, record O-S3-02 and use the documented fallback (short TTL) rather than inventing a paid feature.
- **Uptime monitors:** `https://splashh.me/` and `https://api.splashh.me/health`, both 3 minutes, alert after two consecutive failures. A booking monitor is added when the booking route exists and its cache behavior is proven; D136 explicitly forbids monitoring an uncached dynamic route at M0. The 99.9% target is recorded, not claimed.
- **The status page** is a Better Stack status page at a host in `site.urls` or the provider's hosted URL. If the custom subdomain is not available on the free plan, use the hosted URL and record O-S3-04.
- **Budget watches:** the automated watch is Neon via the daily job (D123), at 70/90 of the plan allowance. The other providers have a written register with the free-plan cap, the 70/90 thresholds and a named check method. Do not invent an endpoint: use the provider's documented API when a key exists, otherwise the owner's dashboard review. Each register row has a "test alert" drill that calls the same `sendOpsAlert` function. Brevo and SES are replaced by Resend (D141/D148); Dodo fees are a monthly manual review because a per-transaction fee is not a usage cap.
- **Backup/restore:** D137. Record the actual Neon PITR window in `docs/runbooks/restore.md` (it depends on the Neon plan), the RTO of one hour, and the monthly drill. The first drill is performed once before launch; the owner signs the record. No daily dump is built at M0.
- **Incident:** one owner (the single-owner repo per ADR 0009), the status page, the rollback runbook, provider status links and the creator message path. The message text itself arrives with Spec 9's templates, not in code.

**Tests (seam 4, unit, and a manual drill)**

- Purge helper unit: MSW captures the Cloudflare request; assert the URL contains `/@slug?v=<deployId>`, the zone, the method and the auth header; a 4xx maps to a typed error; a missing token returns disabled.
- Cache key: the helper composes the key from `site.urls.marketing`, the slug and the deploy id; a test replaces the env and asserts no literal host.
- Deploy artifact: a test asserts the cache runbook exists and names Spec 7 as the rule owner; it does not claim a HIT/MISS/HIT proof.
- Monitor artifact: parse the Better Stack export or the provisioning checklist; assert two monitors, 3-minute interval, two-failure threshold, and the two URLs. The provider itself is manual.
- Alert function: a synthetic threshold crossing for each budget row calls `sendOpsAlert` once; MSW captures the Resend request.
- Restore runbook: a link check and a checklist assertion; the drill result is a dated entry, not a CI test.
- Incident runbook: a link check and the required sections (owner, status, rollback, contacts, creator notice).
- No cron Worker exists: a repo test asserts no `scheduled` handler and no 13-minute cron.

**Current state**

No cache helper, no cache rule, no monitor, no status page, no budget register, no restore drill and no incident runbook. `limits.ops` has the retention and Neon thresholds. The Worker configs still use example.com.

**Settled decisions**

D18a (cache key), D95/D108 (hosts and site values), D115 (custom domains), D116 (free caps and 70/90), D121 (status page), D123 (Neon), D134 (cache rule in Spec 7), D136 (monitors and no cron), D137 (backup/restore), D140 (retention), D141/D148 (Resend, not Brevo/SES).

**Work remaining**

1. Add `apps/api/src/cache/purge.ts` and `apps/api/src/cache/key.ts` with the config-driven host, `CLOUDFLARE_API_BASE_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` and deploy id.
2. Add `limits.cache` (or reuse `defaults`) for the TTL and the purge timeout; do not inline them.
3. Add `apps/api/tests/cache/*.test.ts` with MSW for Cloudflare.
4. Add `docs/runbooks/cache.md`, `monitoring.md`, `restore.md` and `incident.md`.
5. Add the Better Stack monitor + status page checklist and the budget register table.
6. Add `scripts/ops-alert-selftest.mjs` for the synthetic alert drill.
7. Add the restore drill record template and the dated first-drill entry (owner performs).
8. Add the repo test that no cron Worker exists.
9. Update the README and AGENTS/GLOSSARY with the cache and operations vocabulary.

**Decisions needed**

- Availability and speed targets: the 99.9% target is recorded; the exact measurement window is operational, not a new product value.
- Always-on timing: D136 closes it.
- Status page: D121 requires one; the host is O-S3-04 if the free plan refuses a custom subdomain.
- Cache rule timing: D134 defers it to Spec 7; no blocker for the helper.

## 6. Implementation decisions

### 6.1 Inherited pins

| Pin           | Value                                                                     | Source                |
| ------------- | ------------------------------------------------------------------------- | --------------------- |
| Runtime       | Node 26, pnpm 12.8.1, `engine-strict`                                     | D38, D122, D193       |
| Database      | Neon Postgres 18, `aws-us-east-1`; pooled runtime URL, direct DDL URL     | D10, D124, D128, D129 |
| API host      | Render Free, Virginia, 512 MB, 15-minute spin-down, no `preDeployCommand` | D122, D129            |
| Cache/edge    | Cloudflare Free; Workers for marketing and web                            | D126, D134, D136      |
| Redis         | Upstash REST, `us-east-1`, behind `@saas/security` rate limits            | D116, D129            |
| Jobs          | Inngest Cloud Free, ids-only event payloads                               | D119                  |
| Email         | Resend, Svix signatures, Cloudflare Email Routing for inbound             | D141, D148            |
| Payments      | Dodo, SDK `unwrap`, five-minute tolerance                                 | D141                  |
| Errors        | `@saas/errors` registry, `AppError`, one envelope                         | D103, D147            |
| Contract      | oRPC + Zod, browser-safe                                                  | D103, D132, D147      |
| Observability | Fastify pino, Sentry in all three apps, no PostHog at M0                  | D135, D153            |
| Backups       | Neon Free 6-hour / 1 GB PITR, RTO one hour, monthly drill                 | D137                  |
| Hosts         | `splashh.me`, `app.`, `api.`, `www` 301, `status.`                        | D95, D136             |

### 6.2 The settled Spec 3 range

| Id   | One-line binding                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D119 | Inngest Cloud Free; event payloads carry ids only; the function re-reads Postgres; the budget is in config.                                            |
| D120 | Outbound webhooks are out of phase one; no dispatcher or delivery attempts.                                                                            |
| D121 | 99.9% availability and LCP 2.5 s p75 are beta gates; external checks every 3 minutes.                                                                  |
| D122 | Stay on Render Free; no Starter date; no pre-deploy command; 15-minute spin-down.                                                                      |
| D123 | One daily maintenance function: purge `webhook_events`, then read Neon usage and alert at 70/90; dedupe in `settings`.                                 |
| D124 | M0 schema scope, casing on both sides, `settings` shape, `job_state` deferred. The `job_runs` ruling is §11.1 item 1.                                  |
| D125 | `webhook_events` columns, unique `(provider, provider_event_id)`, verify before insert, 30-day retention.                                              |
| D126 | Web previews off; marketing previews read-only; no wildcard origin; no staging.                                                                        |
| D127 | Migrations in CI with the direct URL, then the Render hook; expand-then-contract; no down migrations.                                                  |
| D128 | Pooled URL at runtime, direct URL for DDL, `max: 5`, 10 s connect/idle, 10–15 s query, `application_name`, error handler.                              |
| D129 | Render Virginia, Neon `aws-us-east-1`, Upstash `us-east-1`.                                                                                            |
| D130 | Unversioned internal routes; `/health` outside `/api`; expand-then-contract.                                                                           |
| D131 | M0 mounts are `/health`, `/api/inngest` and `/api/rpc` with `system.info`; OpenAPI deferred; Upstash checked at M0. D152 adds webhooks.                |
| D132 | Plain routes use the REST envelope; oRPC uses its own error channel with `{ requestId, details }` and the same code union.                             |
| D133 | Exact CORS origins, credentials, GET/POST/OPTIONS, 600 s preflight; host-only cookies; Origin required on cookie routes; webhooks/Inngest exempt.      |
| D134 | Profile-only cache rule, long edge TTL, short browser TTL, purge by URL, HIT→MISS→HIT proof, applied Spec 7.                                           |
| D135 | Fastify pino, no `pino-http`, no IP, redacted headers, request id; Sentry optional (amended by D153); PostHog deferred to Spec 4.                      |
| D136 | Better Stack Free, 3-minute monitors for `/` and `/health`, two-failure alert, status page; no cron Worker; no `@{slug}` monitor yet.                  |
| D137 | Monthly owner-run restore drill, RTO 1 hour, Free PITR window, beta gate before relying on it.                                                         |
| D138 | Real Postgres 18, guarded `TEST_DATABASE_URL`, global migrations, no parallelism, public-table truncation, separate Vitest project.                    |
| D139 | `ownedBy` helpers plus the ast-grep raw-Drizzle ban, proven on a fixture table.                                                                        |
| D140 | Hard delete by default; 30-day webhooks, forever settings, 7-day Render logs, 30-day Sentry lookback, 2-year audit, lifetime events, billing retained. |
| D141 | Dodo `unwrap`; Resend Svix HMAC; both over raw bytes; five-minute tolerance; Brevo removed.                                                            |
| D142 | Every timestamp `timestamptz`; `created_at`/`updated_at` default `now()`; UTC storage.                                                                 |
| D143 | Provisioning runbook plus `scripts/provision-check.mjs`; names, DNS, health, Inngest, Redis.                                                           |
| D144 | Node 26 build, `render.yaml` corrections, `pino-http` removed, env names, Resend package, lockfile regenerated.                                        |
| D145 | `system.info` is public, returns `{ version, commit }`, `no-store`; `settings` read once per request; no keep-warm cron.                               |
| D146 | Inngest test asserts exact function count; Linux `host.docker.internal`; step outputs are ISO strings.                                                 |
| D147 | The contract package has zero Fastify and zero Node imports; transport mapping lives in the API.                                                       |
| D148 | Resend is the only email provider; `support@` inbound via Cloudflare Email Routing.                                                                    |
| D149 | Status-gated re-enqueue; no sweep; an enqueue failure is 500; stuck-row alert after 24 h; failed rows are operator-replayed.                           |
| D150 | Private GitHub Free; no environment reviewer; `autoDeploy: false`; manual dispatch is the gate; failed hook is non-2xx.                                |
| D151 | One push-triggered workflow on `main` plus dispatch; full checkout, diff, serialized; rollback is a revert commit.                                     |
| D152 | Spec 3 mounts both webhook routes; tests use known secrets; Spec 13 adds handlers only.                                                                |
| D153 | Sentry required in production, optional locally; 5xx only; scrubber; missing DSN fails provisioning.                                                   |
| D154 | The Spec 3 route set is `/health`, `/api/rpc`, `/api/inngest`, `/api/webhooks/{dodo,resend}`; no auth mount.                                           |
| D155 | Ops alert is a Resend REST POST to `OPS_ALERT_EMAIL`, deduped per billing cycle in `settings`; `@saas/email` not used.                                 |

### 6.3 Database shape

#### 6.3.1 Conventions

- **Ids:** `uuid` primary key with a database default `uuidv7()`. No `$defaultFn` fallback and no application-generated UUID for a primary key (D10, D124).
- **Timestamps:** `timestamptz`, default `now()`, stored UTC. `updated_at` is set by the writer; there is no generic trigger (D142).
- **Names:** snake_case plural tables, camelCase TypeScript fields, `casing: "snake_case"` on both the runtime client and `drizzle.config.ts`.
- **No soft delete on platform tables.** A feature table adds `deleted_at` only when a grace period is a product requirement (D140).
- **Platform tables are ownerless by design.** `webhook_events`, `settings` and `job_runs` have no `userId`. Owner scoping applies to every future user-owned table; D139's helper and test are proven on a fixture table so the pattern exists before Spec 4.
- **Every text input has a maximum.** The API caps event type, provider event id and error text; the database has length checks where a bad row would be unbounded.
- **Migrations are generated and forward-only.** The SQL file starts with a comment block: purpose, rollback, deploy note. `drizzle-kit push` is forbidden outside a throwaway local database (D127).

#### 6.3.2 `webhook_events`

| Column              | Type                    | Rules                                                                         |
| ------------------- | ----------------------- | ----------------------------------------------------------------------------- |
| `id`                | `uuid`                  | PK, default `uuidv7()`                                                        |
| `provider`          | `webhook_provider` enum | `dodo`, `resend`; not null                                                    |
| `provider_event_id` | `text`                  | not null; 1–255 chars                                                         |
| `event_type`        | `text`                  | not null; 1–120 chars                                                         |
| `payload`           | `jsonb`                 | not null; immutable after insert                                              |
| `status`            | `webhook_status` enum   | `received`, `processing`, `processed`, `failed`; not null; default `received` |
| `received_at`       | `timestamptz`           | not null; default `now()`                                                     |
| `processed_at`      | `timestamptz`           | nullable; required when status is terminal                                    |
| `attempts`          | `integer`               | not null; default 0; `check (attempts >= 0)`                                  |
| `last_error`        | `text`                  | nullable; scrubbed; max 2,000 chars                                           |

Constraints and indexes:

- `unique (provider, provider_event_id)`.
- `check (status in ('received', 'processing') or processed_at is not null)`.
- `check (char_length(provider_event_id) between 1 and 255)`.
- `check (char_length(event_type) between 1 and 120)`.
- `check (last_error is null or char_length(last_error) <= 2000)`.
- `index on (received_at)` for retention and the 24-hour alert.

The append-only trigger:

```sql
create function webhook_events_append_only() returns trigger as $$
begin
  if new.provider is distinct from old.provider
     or new.provider_event_id is distinct from old.provider_event_id
     or new.event_type is distinct from old.event_type
     or new.payload is distinct from old.payload
     or new.received_at is distinct from old.received_at then
    raise exception 'webhook_events is append-only except processing columns';
  end if;
  return new;
end;
$$ language plpgsql;
```

It allows `status`, `processed_at`, `attempts` and `last_error`. It does not block `delete`, because the retention step must delete old rows. No `signature_verified` column exists: a bad signature is rejected before insert (D125).

#### 6.3.3 `settings`

| Column       | Type          | Rules                                        |
| ------------ | ------------- | -------------------------------------------- |
| `key`        | `text`        | PK; 1–120 chars                              |
| `value`      | `jsonb`       | not null                                     |
| `updated_at` | `timestamptz` | not null; default `now()`; set on write      |
| `updated_by` | `text`        | nullable; no FK until `user` exists (Spec 4) |

- M0 keys: `ops.alerts.neon` with `{ billingCycle: string, fired: ("warn" | "critical")[] }`.
- The Zod map lives in `apps/api/src/settings/schemas.ts`; `getSetting(key)` parses it and throws `INTERNAL` on a corrupt row. There is no untyped `any` read (D124).
- Read once per request, no cross-request cache (D145). The row is tiny and the free plan's query budget is not the bottleneck; a stale alert dedupe is.
- Writers log a structured `settings.updated` line with `key`, `updatedBy` and the request id until M8's `audit_log`.

#### 6.3.4 `job_runs`

| Column        | Type                  | Rules                                               |
| ------------- | --------------------- | --------------------------------------------------- |
| `id`          | `uuid`                | PK, default `uuidv7()`                              |
| `job_name`    | `text`                | not null; 1–120 chars                               |
| `run_id`      | `text`                | not null; unique; Inngest run id; 1–255 chars       |
| `started_at`  | `timestamptz`         | not null; default `now()`                           |
| `finished_at` | `timestamptz`         | nullable                                            |
| `status`      | `job_run_status` enum | `running`, `succeeded`, `failed`; default `running` |
| `error`       | `text`                | nullable; scrubbed; max 2,000 chars                 |

- `unique (run_id)` is the idempotency guard for a duplicate Inngest delivery.
- `check (status = 'running' or finished_at is not null)`.
- `index on (job_name, started_at)`.
- No retention period is set by D140; O-S3-05 records that gap. One row per daily run is negligible.

#### 6.3.5 Pool and retry

`getPool()` creates a singleton with `max: 5`, `connectionTimeoutMillis: 10_000`, `idleTimeoutMillis: 10_000`, `query_timeout: 15_000`, `application_name: "splashh-api"` and `pool.on("error", ...)`. It is lazy; importing the module does not connect. `getDb()` wraps it with Drizzle and the snake_case casing. `closeDb()` ends the pool for shutdown and tests.

`withDbRetry` covers a single statement or an idempotent write, not a transaction. It retries once on `57P01` or `ECONNRESET`; it rethrows every other error and preserves the SQLSTATE. The transaction guard throws before the first attempt.

#### 6.3.6 Settings and test scope

`settings` is not a general feature store. A value that changes per creator is a column on that creator's table; a value that is a deploy-time product default is `@saas/config`; a runtime operational switch is `settings`. This is D135's flag split.

#### 6.3.7 Migration and drift commands

```bash
pnpm db:up
pnpm --filter @saas/db db:generate
pnpm --filter @saas/db db:migrate
pnpm --filter @saas/db db:seed
pnpm test --project database
```

The drift check applies migrations to a fresh database, then runs `drizzle-kit generate` with `out` set to a throwaway directory. Any written file fails the check. A second `drizzle-kit migrate` must report no pending migration.

### 6.4 Route and middleware matrix

#### 6.4.1 Mounted routes

| Method         | Path                   | Purpose                                    | Database                     | Auth              | Cache      |
| -------------- | ---------------------- | ------------------------------------------ | ---------------------------- | ----------------- | ---------- |
| GET            | `/health`              | Liveness for Render and Better Stack       | none                         | none              | `no-store` |
| POST           | `/api/rpc`             | oRPC procedures; M0 has `system.info`      | none for `system.info`       | none at M0        | `no-store` |
| GET, POST, PUT | `/api/inngest`         | Inngest serve handshake and function calls | function-dependent           | Inngest signature | `no-store` |
| POST           | `/api/webhooks/dodo`   | Dodo events                                | insert/read `webhook_events` | Dodo signature    | `no-store` |
| POST           | `/api/webhooks/resend` | Resend events                              | insert/read `webhook_events` | Svix signature    | `no-store` |

Not mounted in Spec 3: `/api/auth/*` (Spec 4), `/health/ready` (D154, O-S3-01), any OpenAPI document (D131), any admin route, any product route. A route with no implementation must not be mounted (D67, rule 9).

#### 6.4.2 Middleware order

1. `genReqId`: `newRequestId()` from `@saas/security` (a `randomUUID` wrapper); set `x-request-id`.
2. Fastify pino with the §6.7 config; `requestId` is the Fastify id.
3. `@fastify/helmet`; HSTS only in production.
4. `@fastify/cors` with the exact allowlist.
5. `fastify-raw-body`, enabled only for the two webhook paths, `bodyLimit` from config.
6. Origin check for unsafe `/api/rpc` methods; `/api/auth/*` will use the same hook when mounted.
7. Route handlers.
8. Not-found handler.
9. Error handler: `AppError` -> envelope; unexpected -> `INTERNAL` + Sentry capture; no stack, SQLSTATE or driver message.

`fastify-raw-body` is registered before the routes so the webhook handler receives `request.rawBody`. The JSON parser still produces `request.body` for other routes.

#### 6.4.3 Error contract

The plain-route envelope is the existing `ErrorEnvelope` from `@saas/errors`:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Invalid input",
    "requestId": "019...",
    "details": { "fields": [] }
  }
}
```

- `code` is the closed `ErrorCode` union; `status` is derived by `errorStatus(code)`, never a second switch.
- `message` is the registry meaning unless the thrower supplied a safe message. It is never a user-facing localized string.
- `requestId` is always present.
- `details` is optional and one of the documented shapes; no raw values or driver text.
- An oRPC procedure throws `ORPCError(code, { data: { requestId, details } })`, with the same code and a status derived from the registry. The client switches on `error.code`.
- 404 and an unknown method return the same envelope with `NOT_FOUND` and HTTP 404. There is no separate 405 code in the registry; adding one is a later decision, not a Spec 3 edit.
- A 500 never includes the stack, the SQL, the connection string, the provider response or the payload.

#### 6.4.4 Request id, CORS and CSRF

- `x-request-id` is returned on every response, including errors. An inbound `x-request-id` is ignored; the server generates one. This prevents a caller from poisoning the log join.
- CORS origins are `site.urls.app` and `site.urls.marketing`, exact strings, `credentials: true`, methods `GET, POST, OPTIONS`, allowed headers `content-type, x-request-id`, `maxAge: 600`. The marketing apex is allowed; `www` is a redirect and is not an API origin.
- `CORS_DEV_ORIGINS` is an optional comma-separated exact list for local work. The env schema rejects a non-empty value when `NODE_ENV=production`. No wildcard, no regex, no `pages.dev`.
- CSRF: unsafe methods on `/api/rpc` (and later `/api/auth/*`) require an `Origin` header that is in the allowlist. A missing or foreign origin is 403 before the handler. Webhooks and Inngest are exempt because they authenticate by signature. Cookies, when they arrive in Spec 4, are `SameSite=Lax`, `Secure`, `HttpOnly` and host-only on `api.splashh.me`; no `Domain=.splashh.me` (D133).
- A preflight from a non-allowed origin gets no allow headers and does not reach the route.

#### 6.4.5 Health and readiness

`GET /health` returns `200 { status: "ok", uptime: <seconds> }` with `cache-control: no-store`. It performs no Postgres query, no Redis call and no `getDb()` access. The app is constructed with a `db` port that is never touched by this route; the test injects a proxy that throws on any property read.

`checkReadiness({ db, redis })` is a function, not a route. It runs `select 1` with a short timeout and a Redis `PING`/REST `ping`, returns `{ db: boolean, redis: boolean }`, and never throws. The provisioning script and the database test call it. O-S3-01 records the owner choice if a mounted route is wanted later.

At boot, a one-shot Upstash `PING` runs (never a Postgres query, D128). A failure logs `redis.unavailable` and leaves readiness false; it does not stop the listener, because Render must still serve `/health` and the keep-warm path. This is D131's M0 connectivity check.

#### 6.4.6 Shutdown and build

- SIGTERM/SIGINT: stop accepting, `app.close()`, `closeDb()`, flush Sentry, exit 0; a ten-second timer forces exit 1. A second signal exits immediately.
- The build is `esbuild` with `--target=node26 --format=esm --platform=node --external:pg-native --sourcemap`; the start command is `node dist/index.js`.
- The bundle has no `tsx`, no dev dependency and no TypeScript path alias at runtime.

### 6.5 Webhook state machine

#### 6.5.1 Receive path

1. The route accepts only `POST`, `content-type: application/json`, body at most `limits.webhooks.bodyLimitBytes` (256 KiB).
2. Read `request.rawBody` (a `Buffer`). Do not read `request.body` for verification.
3. Verify the provider signature and the timestamp tolerance. Failure -> `401`, log `webhook.rejected` with provider, reason and request id, insert nothing.
4. Parse JSON only after a valid signature. Malformed JSON -> `400`, insert nothing.
5. Extract the provider event id, event type and payload. Missing or over-length fields -> `400`, insert nothing.
6. `insert ... on conflict (provider, provider_event_id) do nothing returning *`.
7. If a row was returned, it is `received`. If no row was returned, read the existing row.
8. Send exactly one Inngest event with id `${provider}:${providerEventId}` and data `{ provider, providerEventId }` when the row is `received`. Never put the payload, email or billing data in the event (D119).
9. If `inngest.send` throws, return `500`; the row stays `received`; the provider retries. Do not mark it failed.
10. If the existing row is `processing`, `processed` or `failed`, return `200 { received: true }` and do not send (D149).
11. Return `200 { received: true }` without waiting for the handler.

#### 6.5.2 State transitions

| From         | Event                          | To           | Side effect                                              |
| ------------ | ------------------------------ | ------------ | -------------------------------------------------------- |
| absent       | valid signature, new id        | `received`   | row inserted, event sent                                 |
| absent       | invalid signature              | absent       | 401, log                                                 |
| `received`   | duplicate delivery             | `received`   | one re-send allowed                                      |
| `received`   | function starts                | `processing` | `attempts = attempts + 1`                                |
| `processing` | handler succeeds or no handler | `processed`  | `processed_at = now()`                                   |
| `processing` | handler throws                 | `processing` | Inngest retries                                          |
| `processing` | final retry fails              | `failed`     | `processed_at = now()`, scrubbed `last_error`, one alert |
| `processed`  | duplicate delivery             | `processed`  | 200, no send                                             |
| `failed`     | duplicate delivery             | `failed`     | 200, no send                                             |
| `failed`     | operator replay                | `received`   | explicit SQL/runbook action, then send                   |

The function moves a `received` **or `processing`** row to `processing` and increments `attempts`: `update ... set status = 'processing', attempts = attempts + 1 where id = $1 and status in ('received', 'processing') returning *`. A `processed` or `failed` row is skipped. A strict `received`-only compare-and-set would deadlock the retry: the first attempt leaves the row `processing`, and Inngest's retry must be allowed to re-enter. Inngest's event-id dedupe prevents a second concurrent run for the same event within its window; the transport's status gate prevents a new event for a `processing` row. The handler is still idempotent, because at-least-once delivery is the contract.

`processed_at` is set for both `processed` and `failed` (terminal). The check constraint enforces it.

The 24-hour alert queries `status in ('received','processing') and received_at < now() - interval '24 hours'`; it alerts once per scan and does not change the row. A `failed` row is never auto-replayed.

#### 6.5.3 Signatures and replay window

- **Dodo:** `dodopayments` `unwrap(rawBody, signature, DODO_PAYMENTS_WEBHOOK_KEY)`, five-minute timestamp tolerance. The header name is the SDK's; do not invent one.
- **Resend:** Svix v1. `svix-id`, `svix-timestamp`, `svix-signature`; signed content `${id}.${timestamp}.${rawBody}`; HMAC-SHA256 with the base64-decoded `RESEND_WEBHOOK_SECRET`; compare every `v1,` value with `timingSafeEqual`; five-minute tolerance. `svix-id` is the provider event id.
- The replay window is `limits.webhooks.replayWindowSeconds = 300`, not a literal in the verifier.
- The helper lives in `@saas/security` and is tested with known vectors and a tampered body. It never logs the secret or the raw payload.

#### 6.5.4 Handler registry and ordering

- `registerWebhookHandler(provider, eventType, handler)` registers one handler per `(provider, eventType)`. A duplicate registration throws at boot.
- A handler receives `{ id, provider, providerEventId, eventType, payload, receivedAt }`; `receivedAt` is an ISO string (D146). It must be idempotent against its own state.
- An unknown `(provider, eventType)` is acknowledged, marked `processed`, and logged as `webhook.no-handler`. Spec 13 registers Dodo billing handlers before billing events are enabled; M0 has no billing handlers.
- The transport does not reorder. A handler that needs ordering compares a state version from its own table; Specs 9 and 13 own those versions. A test asserts both events are delivered, not that business state is ordered (D149).
- The handler must not write `webhook_events` except through the pipeline's status update.

#### 6.5.5 Test secret and replay tooling

- Local development uses a documented test secret in `.env.example`/`docs/dev-setup.md`; the value is not a production secret. The test signs the exact bytes with it.
- `scripts/replay-webhook.mjs` reads a fixture, signs it, and POSTs to `localhost`; it refuses a non-local URL. This is the D126 "signed webhook replay script".
- The operator replay procedure is in `docs/runbooks/jobs.md`: inspect the failed row, confirm the handler fix, set `status = 'received'`, send the Inngest event, watch the run.

### 6.6 Jobs

#### 6.6.1 Inngest client and registry

- One client in `apps/api/src/jobs/client.ts`: `id` derived from `site.name` (stable lowercase), `eventKey: env.INNGEST_EVENT_KEY`, `signingKey: env.INNGEST_SIGNING_KEY`, and `isDev: env.INNGEST_DEV === "1"` locally. No secret is logged.
- The functions array has exactly two members at M0: `maintenance` and `processWebhookEvent`. The `GET /api/inngest` test asserts the exact count and ids (D146).
- The serve handler is mounted at `/api/inngest` with Fastify's raw body and the Inngest adapter. The route is exempt from the Origin check and is authenticated by the Inngest signature.
- The local dev server is a documented service; on Linux it needs `extra_hosts: ["host.docker.internal:host-gateway"]` so it can reach the API. No production code branches on the dev server's host.

#### 6.6.2 The wrapper

`withJobRun(name, fn)`:

1. Reads `runId` from the Inngest context and inserts a `job_runs` row with `status: 'running'`. A duplicate `run_id` is a no-op (the unique constraint is the guard).
2. Runs the function's steps.
3. On success, updates `status: 'succeeded'`, `finished_at: now()`.
4. On failure, the function's `onFailure` updates `status: 'failed'`, `finished_at: now()`, a scrubbed `error`, and sends one alert. The wrapper does not alert a retryable attempt.
5. Never stores a `Date` in step output; dates are ISO strings (D146).

The alert is `sendOpsAlert({ subject, text, runId })`: one Resend REST POST to `${env.RESEND_API_BASE_URL}/emails` through `safeFetch` with `from: site.supportEmail` and `to: OPS_ALERT_EMAIL`, plus `Sentry.captureMessage` at `error` level. It never includes a payload or a full email. The daily job's alert is deduped by `settings`; an individual webhook failure is one alert per failed row.

#### 6.6.3 The maintenance function

`maintenance` is a cron function at `limits.ops.jobs.maintenanceCron` (`0 5 * * *` UTC), `retries: limits.ops.jobs.retries` (3).

- **Step `purge-webhook-events`:** delete `webhook_events` where `received_at < now() - interval '30 days'`; return `{ deleted: number, cutoff: ISO }`. The cutoff comes from `limits.ops.retention.webhookEventsDays`. It is idempotent.
- **Step `check-neon-usage`:** call the Neon API at `NEON_API_BASE_URL` through `safeFetch` with `NEON_API_KEY` and `NEON_PROJECT_ID`; compute the current billing-cycle compute hours and the percentage of the plan allowance. At `>= 70` and `>= 90`, call `sendOpsAlert` once per threshold per cycle. The dedupe key is `ops.alerts.neon` with `{ billingCycle, fired: [] }`; send first, then append the threshold to `fired`. A crash between the send and the write can duplicate one alert, which is acceptable; a failed send leaves the threshold unfired and retryable. The threshold values are `limits.ops.alerts`.
- **Step `alert-stuck-webhooks`:** count `received` or `processing` rows older than 24 hours; if non-zero, one alert with the count and the oldest timestamp. No row is changed.
- **No `job_runs` purge.** O-S3-05 records the missing policy.

If `NEON_API_KEY` or `NEON_PROJECT_ID` is absent in production, the step throws and the run fails; locally it logs `job.neon.skipped` and returns `{ skipped: true }`. The Neon HTTP response is validated, not trusted; a non-2xx becomes `UPSTREAM_UNAVAILABLE`.

#### 6.6.4 The webhook function

`processWebhookEvent` is an event function keyed by `${provider}:${providerEventId}`, `retries: 3`.

1. Load the row by `(provider, providerEventId)`.
2. If `processed` or `failed`, return `{ skipped: true }`.
3. Move `received` or `processing` -> `processing` with `attempts + 1`; a `processed` or `failed` row returns `{ skipped: true }`. A retry of the same run is allowed to re-enter; a strict `received`-only guard would deadlock it.
4. Dispatch the registered handler; no handler -> mark `processed` and log `webhook.no-handler`.
5. On success, mark `processed` with `processed_at`.
6. On a thrown handler, rethrow so Inngest retries; `onFailure` marks `failed`, stores the scrubbed error and sends one alert. `attempts` is already incremented for the attempt; do not increment it again.

The function never trusts the event payload for business data; it re-reads the stored row (D119).

#### 6.6.5 Manual retry

The M0 path is the Inngest dashboard plus `docs/runbooks/jobs.md`:

- Inspect the failed run and its sanitized error.
- Fix the handler or the data.
- For a webhook row, set `status = 'received'` and `last_error = null` with the documented SQL, then send the fixture event (or use the dashboard's rerun).
- For the maintenance job, rerun from the dashboard; the purge is idempotent.

T15.01 later adds an admin surface. No admin route is mounted in Spec 3.

### 6.7 Observability

#### 6.7.1 Logging contract

Fastify's built-in pino. No `pino-http`. The logger is created once and passed to Fastify; tests use `silent`.

Fields on every request line: `level`, `time`, `requestId`, `method`, `route`, `status`, `durationMs`. Event lines add `event` and the relevant ids (`provider`, `eventType`, `jobName`, `runId`). No `remoteAddress`, no query string, no body, no headers other than the allowlist.

Redaction:

```text
req.headers.authorization
req.headers.cookie
req.headers["x-forwarded-for"]
req.headers["cf-connecting-ip"]
res.headers["set-cookie"]
req.body.password
req.body.token
req.body.email
*.email
*.password
*.token
*.secret
```

A free-text field that can contain an email is never logged; the code uses an id or a count. The Sentry scrubber covers the same values when an exception message includes one. The redaction test runs sample payloads through both paths and asserts the sentinel with no original value.

Log level: `LOG_LEVEL` (`debug`, `info`, `warn`, `error`, `silent`); production `info`, test `silent`, local `debug`. The env schema validates the enum.

#### 6.7.2 Sentry

- **API:** initialise `@sentry/node` before `buildApp` when `SENTRY_DSN` is set; `environment` from `NODE_ENV`, `release` from `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT`, `tracesSampleRate: 0`, `sendDefaultPii: false`, `beforeSend` drops 4xx `AppError` and keeps other 5xx, `beforeBreadcrumb` scrubs. The error handler sends `requestId`, route and method as tags. A missing DSN logs `sentry.disabled` and continues locally; production fails `provision-check`.
- **Web:** `@sentry/react` in `main.tsx` with `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE`, `tracesSampleRate: 0`, `sendDefaultPii: false`; an error boundary reports the same scrubber.
- **Marketing:** `@sentry/astro` plus `@sentry/cloudflare` in `astro.config.mjs` with `PUBLIC_SENTRY_DSN`/`SENTRY_RELEASE`; the integration uploads source maps when `SENTRY_AUTH_TOKEN` is present.
- **Source maps:** the API esbuild emits `--sourcemap`; the build that produces the artifact uploads it with `@sentry/cli` when the token is present. For the API that is Render's build; for the Workers it is the deploy workflow. The token is a build secret, not a runtime value: no application code reads it, and the build step does not print it. A local build without the token prints a warning and still succeeds.
- **Self-test:** `scripts/sentry-selftest.mjs` sends one synthetic event per app to the configured DSN and checks the accepted response. It is a provisioning step, not part of `pnpm verify`.
- **No PostHog.** No import, no script, no feature-flag client. D135 defers it to Spec 4. `defaults.flags` stays the compile-time product flag source; `settings` is only for operational switches.

#### 6.7.3 ADR 0011

`docs/adr/0011-log-retention-and-access.md` records:

- What is logged (request metadata, event ids, job ids, sanitized errors).
- What is never logged (IPs, cookies, authorization, bodies, emails, provider secrets).
- Retention: Render logs 7 days, Sentry 30-day lookback (D140).
- Access: the owner; no third-party log sink; Sentry and Render are the processors.
- The incident and deletion path: a log line is not a source of truth; the database is.

The ADR links to D135/D140 and the redaction test, so a future change to the list has one place to review.

### 6.8 Deployment, environment and secrets

#### 6.8.1 The workflow

File: `.github/workflows/deploy.yml`. Trigger: `push` to `main` and `workflow_dispatch`. No `paths:` filter; the changed-path diff is a job output (D151). Full checkout (`fetch-depth: 0`). Concurrency `deploy-production`, `cancel-in-progress: false`, `timeout-minutes: 10`.

Jobs:

1. **`changes`** — diff `github.event.before..github.sha`; on a first push or an unknown range, treat everything as changed. Outputs `api`, `marketing`, `web`, `migrate`, `db`. `migrate` is true when `packages/db/drizzle/**` changed; `db` is true when any `packages/db/**` changed. `api`/`marketing`/`web` are true for their app, any `packages/**`, the lockfile, `package.json`, `turbo.json`, `render.yaml` or the workflow. A docs-only push deploys nothing.
2. **`migrate`** — runs when `migrate`, or on dispatch where the range is unknown. `pnpm install --frozen-lockfile`; `pnpm --filter @saas/db db:migrate` with `DIRECT_URL`; fail on any error. The job never runs in Render's build or boot (D127).
3. **`check`** — runs when `db`; starts a `postgres:18` service with `TEST_DATABASE_URL`, applies the committed migrations to it and runs `scripts/check-migration-diff.mjs`. A schema change without a generated migration fails here before Render.
4. **`api`** — needs `migrate` (or its skip) and `check`; calls `RENDER_DEPLOY_HOOK_URL` with `curl --fail`, then polls `https://api.splashh.me/health` for up to 10 minutes. A non-2xx hook or a failed poll fails the job. Render builds from the pushed commit.
5. **`marketing`** — needs `api`; `pnpm --filter @saas/marketing build` then `wrangler deploy` with the marketing config. Only `dist/` is uploaded; `.astro` is never an asset directory.
6. **`web`** — needs `marketing`; `pnpm --filter @saas/web build` then `wrangler deploy`.
7. **`smoke`** — needs all; `curl` `https://api.splashh.me/health`, `https://splashh.me/`, `https://app.splashh.me/` and `https://www.splashh.me/` (expect 301 to the apex). Record the result in the run summary.

A failed migration stops before Render. A failed API health check stops before the frontends. A frontend failure leaves the API and the other frontend live; the workflow fails and the revert commit is the rollback.

No `environment:` reviewer block. Secrets come from repository Actions secrets (D150). `autoDeploy` stays false.

#### 6.8.2 Render

`render.yaml` keeps one free Virginia web service:

- `runtime: node`, `plan: free`, `region: virginia`, `autoDeploy: false`, `healthCheckPath: /health`.
- Build: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @saas/api build`.
- Start: `node apps/api/dist/index.js`.
- No `preDeployCommand` (Free has none; D122).
- Env: `DATABASE_URL`, `DIRECT_URL`, `NODE_ENV=production`, `LOG_LEVEL=info`, `SENTRY_DSN`, `SENTRY_RELEASE`/`RENDER_GIT_COMMIT`/`GIT_COMMIT_SHA`, `SENTRY_AUTH_TOKEN` (build-only), `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_DEV`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `RESEND_API_BASE_URL`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PAYMENTS_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_BASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`, `OPS_ALERT_EMAIL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENSITIVE_DATA_KEY_ID`/`SENSITIVE_DATA_KEYS` (when Spec 4 uses encryption), and `CORS_DEV_ORIGINS` absent. The runtime names are `apps/api/src/env.ts`; the build-only token is read by the build script, not by `env.ts`. The yaml lists names, not values.

#### 6.8.3 Workers

- `apps/marketing/astro.config.mjs`: `site: site.urls.marketing`, sitemap host from config, Cloudflare adapter. No `www.example.com`.
- `apps/marketing/wrangler.jsonc`: route/custom domain for the apex and `www` (or the apex custom domain plus a Cloudflare redirect rule for `www`), `assets.directory` is the build output, `workers_dev: false`, `preview_urls: false` in production.
- `apps/web/wrangler.jsonc`: custom domain `app.splashh.me`, `assets.directory` is `dist`, `workers_dev: false`.
- `PUBLIC_SENTRY_DSN`, `PUBLIC_DEPLOY_ID` for marketing; `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE` for web. The deploy id is the short commit SHA; the Fastify cache helper uses the same `GIT_COMMIT_SHA`. Both are injected at build, matching D18a.
- The marketing preview is a separate `wrangler deploy --env preview` with no API writes, `X-Robots-Tag: noindex, nofollow`, and no production CORS origin. The web preview is not deployed (D126).

#### 6.8.4 Environment matrix and secrets

The matrix is in §5.7. It is local, marketing-only preview and production; there is no staging. `TEST_DATABASE_URL` is test-only and never a runtime key.

Secret locations:

- Local: `.env` (gitignored) and the test values in `.env.example`.
- Render: the dashboard/env group for `apps/api`; no secret is committed.
- Cloudflare: `wrangler secret put` for server-only values; public DSNs are vars.
- GitHub Actions: `RENDER_DEPLOY_HOOK_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SENTRY_AUTH_TOKEN` (Workers build), `SENTRY_ORG`, `SENTRY_PROJECT`, `DATABASE_URL`/`DIRECT_URL` for the `check` job, and the test secrets. The API's source-map token is a Render build secret, not a runtime read.
- No Infisical (D82). gitleaks runs pre-commit and in CI (D110). `.env.example` contains names and safe placeholders only.

#### 6.8.5 DNS, email and cutover

- Apex `splashh.me`: Cloudflare Worker custom domain (or the Worker route), proxied.
- `app.splashh.me` and `api.splashh.me`: custom domains/CNAMEs; `api` must be proxied so the Worker and Fastify both see the right host.
- `www.splashh.me`: a Cloudflare redirect rule to `https://splashh.me` with 301; no separate app.
- `status.splashh.me`: CNAME to `statuspage.betteruptime.com`, DNS-only, per D136. If Better Stack Free refuses the custom host, use the hosted URL and record O-S3-04.
- Email: the SPF, DKIM and DMARC values are whatever Resend issues for the verified sending domain; the runbook does not invent them. `support@` is an inbound route via Cloudflare Email Routing to the owner's address (D148). The `MAIL FROM`/return-path record is part of the Resend setup.
- Cutover: lower TTLs 24 hours before, add the records, verify with `dig`, deploy the Workers, run the smoke, then restore TTLs. The rollback is the previous DNS record set plus a revert commit. The guide is `docs/runbooks/dns-cutover.md`.

#### 6.8.6 Provisioning check

`scripts/provision-check.mjs` checks, without printing values:

- Every production env name exists, including `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`, `RESEND_API_BASE_URL`, `CLOUDFLARE_API_BASE_URL`, `OPS_ALERT_EMAIL`, `SENTRY_DSN`, `RESEND_WEBHOOK_SECRET`, `DODO_PAYMENTS_WEBHOOK_KEY`, `INNGEST_*`, `UPSTASH_*`, `CLOUDFLARE_*`.
- DNS resolves for the four hosts; `www` answers 301.
- `/health` returns 200 with the expected body; `checkReadiness` (via a small script or a test-only endpoint? No route: the script uses the database and Redis clients directly) returns both true.
- Inngest is reachable with the event key; Upstash responds to a `PING`.
- The certificates are valid.
- `SENTRY_AUTH_TOKEN` is present where the artifact is built (CI for the Workers, Render for the API) and is not read by runtime code.
- The Neon project is Postgres 18 (`select version()`), and the direct URL is not the pooled host.

The script fails loudly and names the missing key, never the value. It is the D143 check.

#### 6.8.7 Rollback and smoke

- Rollback is a revert commit (D151). The workflow redeploys the reverted tree; migrations are forward-only; a data problem uses the restore runbook.
- The first production deploy is the one-time smoke: health, both roots, `www` 301, a signed Dodo test event and a signed Resend test event, one Inngest run, and one Sentry event per app. The result and date are recorded in `docs/runbooks/deploy.md`.
- The cache HIT/MISS/HIT check is Spec 7, not this smoke (D134).

### 6.9 Test database and test projects

#### 6.9.1 Projects

Vitest 5 supports `test.projects`; the root config gains two projects:

- **`unit`** — the current includes, excluding `**/*.db.test.ts` and `**/*.integration.test.ts`. It runs in `pnpm test` and `pnpm verify` with no Docker.
- **`database`** — `packages/db/tests/**/*.db.test.ts` and `apps/api/tests/**/*.db.test.ts`; `globalSetup: ["./tests/setup/db-global.ts"]`; `fileParallelism: false`; `environment: "node"`.
- **`integration`** — `apps/api/tests/jobs/**/*.integration.test.ts` and `apps/api/tests/webhooks/**/*.integration.test.ts`; requires the Inngest dev server and the database; runs in the CI `jobs` job and locally with the documented services. It is not part of the offline gate.

`pnpm test` runs `unit` only. `pnpm test:db` runs `database` and fails loudly when `TEST_DATABASE_URL` is absent. `pnpm verify` stays the offline gate; the weekly and CI database/jobs jobs run the other projects with services. This keeps the 13-step gate usable on a machine without Docker while satisfying D138's "no skips" for the database command.

#### 6.9.2 The guard

`tests/setup/db-global.ts`:

1. Reads `TEST_DATABASE_URL`; if absent, throws with the exact `pnpm db:up` command. No skip.
2. Parses the URL; rejects any host other than `localhost`, `127.0.0.1` or `postgres`, and any database name not ending in `_test`.
3. Applies all migrations once with the direct URL (`DIRECT_URL` or `TEST_DATABASE_URL`).
4. Exposes a truncate helper for tests; truncation enumerates `public` tables and runs `TRUNCATE ... RESTART IDENTITY CASCADE`, preserving `drizzle.__drizzle_migrations`.
5. Fails loudly on an unreachable database; no retry-forever loop.

#### 6.9.3 CI services

- `weekly-verify.yml` gains a `postgres:18` service, a `pg_isready` health check and `TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/splashh_test`.
- `ci.yml` gains a `database` job for changes under `packages/db/**`, `apps/api/**` or the lockfile; it starts the same service and runs `pnpm test:db`.
- The `jobs` job (or the database job when the dev server is available) starts Inngest and the Redis shim; it runs the integration project. If CI cannot host the dev server, the job is a documented manual gate and the unit/database tests still run; the spec does not fake it.
- The Docker Compose `extra_hosts` entry is added for Linux (D146).

#### 6.9.4 What is not faked

- No in-memory Postgres, no `pg-mem`, no Drizzle mock, no fake `Pool` for the database tests. The health test uses an injected throwing proxy, which is a port seam, not a database fake.
- No fake Inngest for the integration tests; the dev server is real.
- MSW is allowed for Cloudflare purge, Neon usage and Resend alert HTTP, because those are third parties with no local sandbox (D73).

## 7. Test seams

The four seams below were confirmed with the owner before any test was written. They are the only allowed ways to prove Spec 3; a test that needs a fifth seam is a spec change.

### 7.1 Seam 1 — Fastify injection at the HTTP boundary

`buildApp(deps)` returns a Fastify instance without listening. `deps` is a small port object:

```ts
type AppDeps = {
  db: Db;
  redis: RedisPort;
  inngest: InngestPort;
  clock: Clock;
  logger?: Logger;
};
```

Production `src/index.ts` passes the real `getDb()`, the Upstash client, the Inngest client and the system clock. Tests pass a real database (seam 2) or a throwing proxy for the `/health` proof, a Redis stub only for readiness, and the real Inngest client for the handshake.

`app.inject()` covers: `/health`, `/api/rpc`, `system.info`, the error envelope, request id, CORS preflight, CSRF rejection, 404, body limit, both webhook routes with real signatures, and the Inngest handshake. No port is opened and no external network is called.

### 7.2 Seam 2 — Real Postgres 18

Every database test runs against the Compose/CI Postgres 18 with the guard in §6.9. The tests cover id defaults, timestamptz, the pool retry, the transaction guard, `ownedBy` cross-user invisibility, the unique violation, the append-only trigger, settings JSON, job-run uniqueness and the migration/drift checks. `fileParallelism: false`.

The pool-restart test uses `pg_terminate_backend` on the pool's backend PID and then runs a query; this is a real connection loss, not a fake error object. A second termination proves the retry is exactly once.

### 7.3 Seam 3 — Contract surface

- `expectTypeOf` for `AppClient`, `system.info` input/output and `ErrorCode`.
- A recursive `z.strictObject` scan of every exported schema (replaces the current shallow test).
- An in-process oRPC client through the router: the same type the browser uses.
- An OpenAPI generation test: every procedure, method, path, response and error schema appears; the document is not served.
- A typed-client call through `app.inject` (or an oRPC link over the injected fetch) to prove the transport and the type agree.

### 7.4 Seam 4 — Real services and deploy artifacts

- **Inngest dev server:** exact function count, heartbeat run, retry, final failure, idempotency and the restart test.
- **Redis shim:** readiness and the provisioning ping.
- **Deploy artifacts:** parse `render.yaml`, both `wrangler.jsonc` files, the Astro config and `deploy.yml`; assert the decisions (no `autoDeploy`, full checkout, no reviewer, migration order, no `.astro`, config-driven hosts, no cron Worker).
- **One deploy smoke:** a manual, recorded run against the real origins. It is not part of `pnpm verify`.
- **MSW:** only Cloudflare purge, Neon usage and Resend alert HTTP. No MSW for Postgres or Inngest.

### 7.5 Module map

| Module                               | Proves                                          | Seam            |
| ------------------------------------ | ----------------------------------------------- | --------------- |
| `packages/db/lib/pool.ts`            | lazy, limits, error handler                     | 2               |
| `packages/db/lib/retry.ts`           | one retry, transaction guard                    | 2               |
| `packages/db/lib/owned-by.ts`        | cross-user invisibility                         | 2               |
| `packages/db/schema.ts` + migrations | defaults, constraints, trigger, drift           | 2               |
| `packages/api-contract/index.ts`     | types, strict objects, error union              | 3               |
| `apps/api/src/server.ts`             | health, errors, request id, CORS/CSRF, shutdown | 1               |
| `apps/api/src/readiness.ts`          | DB + Redis readiness                            | 1, 2, 4         |
| `apps/api/src/webhooks/*`            | signatures, dedupe, status gate, failures       | 1, 2, 4         |
| `apps/api/src/jobs/*`                | registry, retries, heartbeat, alert, restart    | 1, 2, 4         |
| `apps/api/src/logger.ts` + scrubber  | redaction, 5xx Sentry filter                    | 1, unit         |
| `scripts/check-migration-diff.mjs`   | schema/migration drift                          | 2, 4            |
| `scripts/provision-check.mjs`        | env names, DNS, health, Redis, Inngest          | 4 (manual)      |
| `docs/runbooks/*`                    | operational completeness                        | 4 (link checks) |

### 7.6 Prior art

- `packages/db/tests/retry.test.ts` already proves the `57P01` matcher; extend it, do not duplicate it.
- `packages/api-contract/tests/strict-objects.test.ts` is the seed for the recursive scan.
- `tests/repo.test.ts` and `tests/guardrails/*` are the model for the deploy-artifact and ast-grep tests.
- `tests/setup/fast-check.ts` is the property-test setup; reuse it for the signature and scrubber properties.
- `apps/api/tests/env.test.ts` is the model for the env refinements; add `CORS_DEV_ORIGINS` there.
- `scripts/check-query-scope.mjs` is the old text scan; the ast-grep rule is the new enforcement. Keep the text scan until the rule is proven, then delete it if it is redundant.

### 7.7 Exclusions and what is not tested

- **Not tested automatically:** a real Render deploy, a real Cloudflare deploy, a Better Stack alert, a Neon PITR restore, a Dodo/Resend live delivery, and a Cloudflare cache HIT/MISS/HIT. These are manual provisioning/deploy steps with recorded evidence.
- **Not tested in Spec 3:** PostHog consent (Spec 4), auth/session/CSRF with a real cookie (Spec 4), creator analytics (Spec 14), the cache rule (Spec 7), a booking monitor (later), custom domains (D115), and the admin retry UI (T15.01).
- **Not a test double:** Postgres, Inngest, signatures and the Drizzle schema. A fake there would prove the fake.

## 8. Execution order

Each phase starts with the failing test that names the behaviour, then the smallest implementation, then the refactor. A phase is done only when its tests pass in the intended project and the docs for the touched package are updated.

1. **Database foundation (T03.01).** Compose seed, `drizzle.config.ts`, pool, retry extension, `ownedBy`, schema skeleton, scripts. Tests: lazy import, pool restart, retry-once, transaction guard, scope fixture.
2. **Migrations and platform tables (T03.02).** Generated `0000`, enums, constraints, append-only trigger, drift check, database Vitest project and CI service. Tests: fresh apply, re-run no-op, unique, checks, trigger, drift.
3. **Contract (T03.03 part 1).** `@saas/api-contract` with `system.info`, `AppClient`, `ErrorCode`; recursive strict-object scan; OpenAPI test. No server yet.
4. **Fastify skeleton (T03.03 part 2).** `buildApp`, request id, pino, CORS/CSRF, helmet, error mapper, `/health`, readiness function, shutdown, esbuild node26. Tests: injection matrix and redaction.
5. **Webhook transport (T03.04).** Security helpers, config, raw body, routes, registry, pipeline, webhook Inngest function. Tests: valid/invalid/replay/duplicate/enqueue failure/final failure.
6. **Jobs (T03.05).** Client, functions, wrapper, `job_runs`, maintenance, Neon step, stuck-row alert, dev server, restart harness. Tests: handshake, heartbeat, retry, final failure, idempotency, restart.
7. **Observability (T03.06).** API logger and Sentry, web Sentry, marketing Sentry, scrubber, source maps, ADR 0011. Tests: redaction, 5xx filter, self-test script.
8. **Deployment (T03.07).** Render env, Wrangler configs from `@saas/config`, deploy workflow, migration-diff, provisioning check, DNS/cutover/rollback docs. Tests: artifact parsers and the manual smoke.
9. **Operations (T03.08).** Cache helper/key, monitor checklist, status page, budget register, restore drill, incident runbook, alert self-test. Tests: purge helper, cache key, no-cron-Worker, link checks.
10. **Guardrails and cleanup.** Add the ast-grep raw-Drizzle rule and fixture, update the meta-test count, remove `pino-http`, update `.env.example`, remove `stub: true` from the three packages when their suites pass.
11. **Docs and vocabulary.** Update every touched README/AGENTS/GLOSSARY, `docs/dev-setup.md`, `docs/secrets.md`, the ADR, and the runbooks.
12. **Final proof.** `pnpm verify`, the database and integration jobs in CI, `pnpm build`, `pnpm mutation`, the manual provisioning check and the one-time smoke. Record every result in the implementation ticket's final report.

The hard dependencies are 1 -> 2 -> 5 and 3 -> 4 -> 5; 6 can start after 2 and 4; 7 after 4; 8 after 6; 9 after 8. Do not reorder migrations after 5; a schema change after webhooks start needs a new migration.

## 9. Definition of done

### 9.1 Ticket acceptance

| Ticket | Done when                                                                                                                                                                                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T03.01 | `pnpm db:up` + `pnpm db:migrate` works; the pool is lazy and survives a terminated backend; retry is exactly once for `57P01`/`ECONNRESET` and never inside a transaction; `ownedBy` hides a cross-user fixture row; the seed refuses production; `stub: true` is gone.                                  |
| T03.02 | A fresh Postgres 18 applies all migrations; a re-run is a no-op; the unique and check constraints reject bad data; the append-only trigger rejects a payload update and allows a status update; the drift check fails on a schema/migration mismatch; `job_runs` exists per the §11.1 ruling.            |
| T03.03 | A typed client calls `system.info`; the OpenAPI test contains every procedure; every plain error has the same envelope with `requestId`; `/health` proves zero database access; CORS, CSRF, headers and shutdown pass; the build targets `node26`. No `/health/ready` route; `checkReadiness` is tested. |
| T03.04 | A valid signed Dodo and Resend event is stored once and processed once; a bad signature is 401 and stored nowhere; a replay changes nothing; a handler failure is retried and finally marked `failed` with one alert; an enqueue failure is 500 and leaves `received`.                                   |
| T03.05 | The Inngest handshake reports the exact function count; the maintenance run writes `job_runs`, purges 30-day rows and checks Neon at 70/90; a fixture job retries then alerts; a restart between steps completes; a duplicate run id is rejected.                                                        |
| T03.06 | Redaction removes every secret and email sample; the API logs one structured line per request with `requestId`; Sentry initialises in all three apps with release and scrubber; 4xx is not sent; ADR 0011 exists; PostHog is absent.                                                                     |
| T03.07 | The artifact tests prove the deploy order, full checkout, no reviewer, no `autoDeploy`, config-driven Worker hosts and no `.astro` upload; the provisioning check passes; the first deploy smoke and rollback drill are recorded.                                                                        |
| T03.08 | The purge helper builds the deploy-versioned URL and calls Cloudflare through `safeFetch`; the monitor/status-page/budget/restore/incident checklists exist; the synthetic alert test fires for every watch; no cron Worker exists. The cache HIT/MISS/HIT proof is deferred to Spec 7 by D134.          |

### 9.2 The gate

- `pnpm verify` passes all thirteen steps. `pnpm test` is the unit project and stays offline.
- `pnpm test:db` passes in CI with the `postgres:18` service. `pnpm test:integration` passes in the jobs job with Inngest and Redis, or the job is recorded as a manual gate if the runner cannot host them; the spec does not fake it.
- `pnpm build` succeeds for the API and both frontends.
- `pnpm mutation` passes: `packages/db` 100 (D163), `packages/security` 90, `packages/errors` 90, `packages/config` 90. Do not lower a threshold to pass a survivor.
- `pnpm lint:urls`, `lint:structural`, `lint:boundaries`, `lint:duplication`, `knip`, `peers check`, `syncpack:lint` and `format:check` pass. Remove `pino-http`, `posthog-node` and `posthog-js` if they are unused; do not add a Knip ignore.
- The new ast-grep rule and its fixture pass; the guardrail meta-test count is updated.
- No `stub: true` remains on `@saas/db`, `@saas/api-contract` or `apps/api`.
- `docs/adr/0011-log-retention-and-access.md` and the five runbooks exist and are linked.
- The manual provisioning check, the first deploy smoke and the one-time rollback/restore drill are recorded with dates. They are not CI tests, but they are part of Done.

### 9.3 Open items

An unresolved product decision blocks Done. The items in §11.3 are verifications or owner choices already bounded by a decision; each must be either confirmed or recorded as accepted. No open item may be closed by inventing a value.

## 10. Out of scope

- Feature tables (pages, links, events, billing records, users, sessions); they belong to their feature specs.
- Better Auth, sessions, `/api/auth/*`, cookie issuance, consent UI and account screens (Spec 4/5).
- Any product UI, marketing page, dashboard screen or design token work.
- PostHog client or server setup, consent, and the typed analytics wrapper (Spec 4). The packages are removed until then.
- Custom creator domains (D115).
- Outbound webhooks and delivery attempts (D120).
- A served OpenAPI route (D131); OpenAPI is test-only.
- A mounted `/health/ready` route (D154, O-S3-01); the function is in scope.
- A Cloudflare cache rule or HIT/MISS/HIT proof (D134; Spec 7).
- A booking uptime monitor (D136; later).
- A 13-minute cron Worker (D136).
- Infisical, a preview bearer gate, a preview database branch, a staging environment or a manual production approval (D82, D126, D150, D151).
- Live provider accounts, real Dodo/Resend billing handlers, and the admin retry UI (T15.01).
- Email templates, React Email and the Messaging service (Spec 9).
- A daily `pg_dump` to R2 or Neon Launch; D137 makes that a beta gate, not Spec 3 work.
- Sentry paid features, a log sink, or a second observability vendor.

## 11. Conflicts, traps and open items

### 11.1 Ticket-versus-decision conflicts and rulings

| #   | Ticket line                                                                                        | Conflict                                                                       | Ruling                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | T03.02/T03.05 require `job_runs`; D124 says "`webhook_events` and `settings` only"                 | Two tickets and the heartbeat acceptance need a run ledger                     | Create `job_runs`. D124 defers `job_state` (the cross-run cursor), not the ledger. The owner confirmed in this session; record the row when the log is reconciled (O-S3-01 is the route, not this). |
| 2   | T03.03 requires `GET /health/ready`; D154 fixes the route set without it                           | A mounted readiness route contradicts the newest route list                    | Ship `checkReadiness()`; do not mount the route. O-S3-01 is the owner choice to amend D154.                                                                                                         |
| 3   | T03.03 requires OpenAPI output; D131 defers it to M1                                               | A served document is a placeholder/public surface                              | Generate it in a test; assert every procedure; do not mount it.                                                                                                                                     |
| 4   | T03.04 says ship a test-only provider; D152 says mount the real routes and test with known secrets | A test-only provider is a stub route                                           | Real Dodo and Resend routes; no test-only provider. Tests sign the raw body with the test secret.                                                                                                   |
| 5   | T03.04 says failed processing is retried by a T03.05 job; D149 says no sweep                       | A sweep is a second retry mechanism                                            | Inngest retries the function; an enqueue failure is 500; a stuck row alerts; a failed row is operator-replayed.                                                                                     |
| 6   | T03.04 requires ordering and state versions; M0 has no subject/version columns                     | The transport cannot order business state without a schema that does not exist | Transport guarantees at-least-once plus dedupe. Handlers compare their own state version (Specs 9/13). The test asserts delivery, not business order.                                               |
| 7   | T03.02 lists a `signature_verified` flag; D125 rejects before insert                               | A column that is always true is a stub                                         | No flag. Invalid input never inserts; a stored row is verified by construction.                                                                                                                     |
| 8   | T03.05 requires a heartbeat job; D123 defines a two-step maintenance job                           | Two jobs would duplicate the daily run                                         | The maintenance job is the heartbeat. Its `job_runs` row is the evidence.                                                                                                                           |
| 9   | T03.06 requires PostHog server and client; D135 defers it to Spec 4                                | PostHog on public pages contradicts the privacy decision                       | No PostHog in Spec 3. Remove the unused packages; Spec 4 adds the server-side, ID-only wrapper with consent.                                                                                        |
| 10  | T03.06 requires Sentry in all apps; D135 calls it optional; D153 amends to required in production  | "Optional" could mean skip an app                                              | Wire all three. Production requires the DSNs; local may omit them.                                                                                                                                  |
| 11  | T03.07 requires Infisical sync; D82 uses native secrets                                            | A second secret manager adds a failure mode                                    | No Infisical. Render env, `wrangler secret`, GitHub Actions secrets, local `.env`, gitleaks.                                                                                                        |
| 12  | T03.07 requires a Better Auth `bearer()` preview gate; D126/D133 drop preview auth                 | A preview gate would mount auth before Spec 4                                  | Web previews off; marketing previews read-only, noindex, no API writes, no wildcard CORS. No bearer gate.                                                                                           |
| 13  | T03.07 requires manual production approval; D150/D151 drop it                                      | GitHub Free on a private repo cannot enforce reviewers                         | Push to `main` deploys; `workflow_dispatch` is the manual escape hatch; no environment reviewer.                                                                                                    |
| 14  | T03.07 allows staging "if decided"; D126 decides no staging                                        | A third environment has no owner or data path                                  | Local, marketing-only preview, production. No staging.                                                                                                                                              |
| 15  | T03.07 acceptance says "merge to main deploys"; D151's diff decides whether a deploy happens       | A docs-only push should not wake Render or Neon                                | A push deploys only when the diff touches an app, a package, the lockfile, `render.yaml` or the workflow. A dispatch deploys all.                                                                   |
| 16  | T03.08 requires a 13-minute cron Worker; D136 replaces it                                          | A second keep-warm duplicates the 3-minute monitor                             | No cron Worker. Better Stack's 3-minute ping is the keep-warm.                                                                                                                                      |
| 17  | T03.08 requires the cache rule and HIT/MISS/HIT now; D134 applies it in Spec 7                     | Building it now would invent a route and a proof before the page exists        | Ship the key, the purge helper and the runbook. The rule and the proof are Spec 7.                                                                                                                  |
| 18  | T03.08 requires public-page, API and booking monitors; D136 limits M0 to `/` and `/health`         | A booking monitor would hit an uncached dynamic route                          | Two monitors. Add booking when the route and its cache behavior exist.                                                                                                                              |
| 19  | T03.08 lists Brevo and SES budgets; D141/D148 replace them with Resend                             | The old providers are gone                                                     | Resend in the register; no Brevo/SES work.                                                                                                                                                          |
| 20  | T03.01 requires a `$defaultFn` fallback for PG16/17; D10/D124 fix PG18                             | A fallback hides a wrong database                                              | No fallback. Confirm Neon is 18 or stop (O-S3-03).                                                                                                                                                  |
| 21  | T03.01 asks for soft-delete per type; D140 says hard delete by default                             | No platform table needs a grace period                                         | No `deleted_at` on the three tables. Feature specs decide their own (O-S3-07).                                                                                                                      |
| 22  | T03.01 asks for a configurable nanoid alphabet/length; D45/D111 keep one config owner              | A per-call option is a second source of truth                                  | Use the existing `SHORTCODE_LENGTH` and alphabet from `@saas/security`. No new field.                                                                                                               |
| 23  | T03.08 says `/{slug}?v=`; D95 says `/@{slug}`                                                      | The path prefix differs                                                        | `/@{slug}?v=<deployId>`.                                                                                                                                                                            |
| 24  | D151's path list names `apps/api/**`, not the frontends; T03.07 requires both frontends to deploy  | A frontend-only change would never deploy                                      | Include `apps/**` in the changed-path gate; this is the intent of "API-affecting files" read with the ticket's frontend requirement.                                                                |
| 25  | T03.02 asks for backup/restore; D137 defines it                                                    | The ticket predates the PITR decision                                          | D137 governs: record the Free window, RTO one hour, first drill before launch; no daily dump at M0.                                                                                                 |
| 26  | T03.05 implies a run ledger forever; D140 omits `job_runs` retention                               | A missing period is not a licence to invent 90 days                            | Retain the ledger at M0; O-S3-05 asks for the policy. One row per day is negligible.                                                                                                                |
| 27  | T03.08 lists Dodo fees as a watch; Dodo has no usage cap to alert on                               | A per-transaction fee is not a budget threshold                                | Monthly manual review in the register; no invented API or threshold.                                                                                                                                |
| 28  | T03.06 says "no full email" in logs; D135 says no IP/PII                                           | A free-text error can contain an email                                         | Do not log free-text fields; use ids/counts. The scrubber covers Sentry and any exception message.                                                                                                  |

### 11.2 Traps

- Calling `getDb()` or `pool.connect()` at module load or in `/health`; either keeps Neon awake and breaks the free plan.
- Omitting `pool.on("error")`; an idle Neon reset becomes a process crash.
- Wrapping a transaction in `withDbRetry`; a retry re-runs statements against an aborted transaction.
- Setting Drizzle `casing` on only the runtime client or only the config; the generated SQL uses the wrong column names.
- Hand-editing a generated migration or using `drizzle-kit push` outside a throwaway database.
- Forgetting a migration for a schema change; the drift check must fail before Render.
- Parsing the webhook JSON before the signature; the bytes no longer match.
- Storing an invalid webhook "for debugging"; it fills Neon and poisons the unique key.
- Re-enqueueing a `processed` or `failed` row on a duplicate; it re-runs billing logic.
- Putting the webhook payload or an email in the Inngest event; D119 forbids rows and PII.
- Sweeping `webhook_events` on a cron; it duplicates Inngest and queries Neon.
- Holding job state in a module variable; an API restart loses it.
- Returning a `Date` from an Inngest step; it becomes a string after serialization (D146).
- Marking a row `failed` on the first throw; Inngest has not exhausted its retries.
- Logging `remoteAddress`, query strings, bodies or free-text errors; PII leaks.
- Installing `pino-http` again or adding a second logger.
- Sending 4xx `AppError`s to Sentry; the signal drowns.
- Initialising PostHog on a public page; D135 forbids it.
- Mounting `/health/ready` or OpenAPI because a ticket asked, ignoring D154/D131.
- Setting `autoDeploy: true`; Render can ship before the migration.
- A shallow checkout in the `changes` job; the diff range cannot resolve.
- `cancel-in-progress: true`; a migration and a deploy can interleave.
- Deploying before the migration or building the schema in Render's build command.
- Allowing a wildcard `pages.dev` CORS origin or a preview write path.
- Purging with `caches.default.delete()` in a Worker instead of the Cloudflare API.
- Adding a 13-minute cron Worker that duplicates Better Stack.
- Hardcoding `www.example.com`, `app.example.com` or a host in a Worker config.
- Adding a `job_runs` retention value or a provider budget that no decision names.
- Removing a `stub: true` before the acceptance tests exist.
- Adding `posthog-node`/`posthog-js` back without the Spec 4 consent wrapper.
- Committing a test secret or a real provider key to `.env.example`.

### 11.3 Open items

The Spec 3 decision frontier is empty: D119–D155 answer every product question the tickets raise. The items below are verifications or owner choices, not permission to invent a value. They are recorded here and in the implementation ticket.

| Id      | Item                                                       | Why it is open                                                         | Blocks                                                          | Owner action                                                                                             |
| ------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| O-S3-01 | A mounted `/health/ready` route                            | T03.03 asks for it; D154's newest route set excludes it                | Nothing in the selected implementation; the function is shipped | Amend D154 if the route is wanted.                                                                       |
| O-S3-02 | Cloudflare Free cache purge method                         | D134 says verify on a real deploy before T07.02 depends on it          | T07.02, not Spec 3                                              | Verify the API call/token on the real zone; record the result. Fall back to a short TTL if Free refuses. |
| O-S3-03 | Neon project is Postgres 18                                | `uuidv7()` and the no-fallback rule require 18                         | T03.01's id test                                                | Confirm `select version()`; if not 18, stop and migrate the project.                                     |
| O-S3-04 | `status.splashh.me` on Better Stack Free                   | D136 records a fallback if the free plan refuses the custom host       | The status page URL only                                        | Try the CNAME; use the hosted URL and record it if refused.                                              |
| O-S3-05 | `job_runs` retention                                       | D140's retention list omits it                                         | Nothing at M0; the ledger is small                              | Add a period to `limits.ops.retention` when the owner decides.                                           |
| O-S3-06 | Docker is unavailable on the current machine               | The database and integration suites cannot run locally here            | Local proof only; CI still runs them                            | Use the CI database job; do not skip the suite or fake Postgres.                                         |
| O-S3-07 | Soft delete per future data type                           | D140 says hard delete by default, but feature tables are not in Spec 3 | Each feature spec                                               | Decide in that feature's spec; do not add a platform convention now.                                     |
| O-S3-08 | D151's path list does not name `apps/marketing`/`apps/web` | A frontend-only change must deploy its Worker                          | The changed-path gate                                           | Confirm the `apps/**` reading in this spec; the alternative is a second path list.                       |

## 12. Handoff

The implementation ticket is `.scratch/spec-3-database-api-platform/issues/01-spec-3-database-api-platform.md`. It carries `Status: ready-for-agent`, the per-ticket checklist, the binding decisions and the final-report format.

Start with T03.01 and do not skip to the API: the schema, the pool and the test project are the foundation for every later test. Read, in this order:

1. `.scratch/stack-reconciliation/decisions_H.md` D119–D155 and the inherited rows named in the header.
2. `docs/ARCHITECTURE.md` §5, §6.5, §7 and §11.
3. `docs/saas/phase-one-tickets.md` §8.
4. This spec, especially §6 and §11.
5. The local `AGENTS.md` of every directory touched.

Stop and record a question in `.scratch/stack-reconciliation/decisions_H.md` (under a new "Open items from Spec 3" heading; let the owner assign the id) when:

- Neon is not Postgres 18.
- The Cloudflare Free zone cannot purge by URL and the fallback would change the cache design.
- A new product value, plan, route, quota or user-facing string is needed.
- A ticket requirement is not covered by a decision and this spec does not rule it.
- Two decisions conflict and the newer one does not resolve it.

Do not stop for a missing local Docker: the database suite runs in CI by design (O-S3-06). Do not mark the work done until `pnpm verify`, the CI database/integration jobs, the provisioning check and the first deploy smoke are recorded in the final report.
