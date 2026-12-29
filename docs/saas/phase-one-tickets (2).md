# Phase one tickets

Working name: [Product name]

This file turns the 17 specs in `phase-one-specs.md` into tickets that an AI agent can build. `phase-one-specs.md` is for grilling. This file is for building. It says, for each spec, what the spec must cover, how many tickets it has, and exactly what each ticket must build.

Scope comes from `phase-one.md`. Where a ticket depends on a decision that the grilling has not made yet, the ticket lists it under "Decisions needed" with the question ID (S5-1 and so on) from `phase-one-specs.md`. The agent must not guess those answers.

## 1. How to use this file

1. Finish the grilling for a spec and write the answers into `phase-one-specs.md` and the decision log.
2. Give the agent one ticket at a time, together with the rules in section 2 and the ticket's dependencies.
3. The agent builds only what the ticket's "Build" list says plus what the canvas screens for that ticket show. Anything else is out of scope.
4. A ticket is done when every "Acceptance" line is true and `pnpm verify` passes.

## 2. Rules every ticket follows

The agent applies these to every ticket without being told again.

1. Configuration. No product name, URL, route, plan value, limit, reserved word, default, or threshold is hard-coded. They live in `@saas/config`, the typed environment, or database settings.
2. Text. Every user-facing string comes from message files, never from a component. Numbers, dates, and plurals use `Intl`.
3. Packages. Code imports another package only through its root entry points. Internal packages are `@saas/*`. No relative imports across packages. No build step for internal packages.
4. Errors. Code throws `AppError` with the shared vocabulary. Database errors are sanitized before they reach a client.
5. Outbound calls. General calls use `safeFetch`. Any user-supplied URL uses `fetchUserUrl`. No other HTTP client.
6. Email. Every outbound email goes through the Messaging service. No other code path sends email.
7. Data. Ids default to `uuidv7()` in Postgres. Public short ids use `nanoid`. Every query is scoped to its owner, and a test fails on an unscoped query.
8. Security. Cryptography and random numbers come from Node.js `node:crypto`. Never write your own. Never build a regular expression from user input. Every input has a maximum length in its Zod schema.
9. No stubs. No mocks, placeholder data, fake endpoints, or TODO code in production paths.
10. Tests. Vitest for logic, with a real Postgres for database code. Property-based tests (fast-check) for rule-heavy logic such as time zones, scoring, and limits. Playwright for user flows. Test doubles are allowed only for third-party providers that cannot run in CI.
11. Docs. Update the `README.md`, `AGENTS.md`, and `GLOSSARY.md` of every package or app the ticket touches.
12. Accessibility. WCAG 2.2 AA, full keyboard use, visible focus, labelled controls, and `prefers-reduced-motion` respected.
13. Analytics. Every significant action emits its event from the catalog in `phase-one-specs.md` section 4.
14. Scope. Build only what the ticket lists. If something needed is missing or a decision is open, stop and record the question in the decision log instead of guessing.
15. Done. `pnpm verify` passes, the acceptance list is true, and the ticket's tests exist and pass.
16. Canvas first. The design canvas is the source of truth for every screen. Before grilling and before building a screen, the agent opens the canvas screens listed for its ticket in `docs/canvas/INDEX.md` and reads them directly. The ticket text gives the minimum scope and the rules. The canvas gives the exact layout, controls, states, and copy. Where the canvas shows more than the ticket, the agent adds it to the ticket's "Canvas details" in the decision log and builds it. Where the canvas and a behavior or security rule in the ticket disagree, the rule wins and the agent records the difference as a question. A UI ticket is not done until every canvas screen listed for it is matched.

## 3. Ticket format

```
#### T{spec}.{number} Title
Milestone, requirement IDs, depends on.

Build
- what to create, with files, routes, tables, states

Canvas (UI tickets only)
- the canvas screens to open from `docs/canvas/INDEX.md`

Acceptance
- checks that must be true

Tests
- tests that must exist

Decisions needed
- open questions from the grilling
```

## 4. Summary

| Spec | Name | Tickets |
|---|---|---|
| 1 | Monorepo and quality scaffold | 8 |
| 2 | Core packages | 7 |
| 3 | Database, API, and platform scaffold | 8 |
| 4 | Auth and accounts | 8 |
| 5 | UI/UX scaffold | 18 |
| 6 | Page builder and blocks | 13 |
| 7 | Public pages and links | 11 |
| 8 | Customization and publishing | 12 |
| 9 | Messaging and email infrastructure | 7 |
| 10 | Newsletter | 27 |
| 11 | Quizzes | 8 |
| 12 | Booking | 11 |
| 13 | Billing | 9 |
| 14 | Analytics and reporting | 9 |
| 15 | Trust, admin, and compliance | 7 |
| 16 | Marketing content and launch readiness | 7 |
| 17 | Cross-cutting tests and scope control | 5 |
| | Total | 175 |
| | Candidate tickets from the canvas (not approved, section 28) | 11 |

## 5. Screen inventory

Every screen and page in phase one, and the ticket that builds it. Routes are proposals. The real routes live in `@saas/config` `routes.ts`.

### 5.1 Marketing app (apps/marketing)

| Screen | Proposed route | Ticket |
|---|---|---|
| Landing page | `/` | T05.10 |
| Features overview and feature pages | `/features`, `/features/{name}` | T05.11 |
| Pricing page | `/pricing` | T05.12 |
| Blog index, post, category | `/blog`, `/blog/{slug}` | T05.13 |
| Terms, privacy, content policy, cookie notice, refund policy | `/terms`, `/privacy`, `/content-policy`, `/cookies`, `/refunds` | Templates T05.14, text T15.06 |
| Contact and support page | `/contact` | T05.14 |
| Not found and server error pages | any | T05.09 |
| Creator public page | `/{slug}` | T07.01 |
| Unavailable page (unpublished, suspended, locked) | `/{slug}` | T07.11 |
| Standalone signup page | `/{slug}/subscribe` | T10.02 |
| Standalone quiz page | `/{slug}/quiz/{quiz}` | T11.04 |
| Standalone booking page | `/{slug}/book/{event}` | T12.08 |
| Public newsletter archive (stretch) | `/{slug}/newsletter` | T10.14 |
| Subscription confirmation page | `/confirm/{token}` | T10.03 |
| Unsubscribe page | `/unsubscribe/{token}` | T09.06 |
| Lead magnet download page | `/download/{token}` | T10.11 |
| Booking confirmation and manage page | `/booking/{token}` | T12.10 |
| Report page form | modal on `/{slug}` | T07.06 |

### 5.2 Dashboard (apps/web)

| Screen | Ticket |
|---|---|
| Sign up, sign in, forgot password, reset password, verify email, two-factor challenge, recovery code entry | T05.05 (backend T04.01 to T04.03) |
| Onboarding wizard: slug, theme, first links, publish | T04.05 |
| Dashboard home with onboarding checklist | T05.07 |
| Pages list | T06.02 |
| Page editor: blocks, preview, publish bar | T06.03, T06.04 |
| Page profile (avatar, name, bio) | T06.13 |
| Design panel: themes, scenes, fonts, layouts, styling, custom CSS | T08.01 to T08.08 |
| Version history and drafts | T08.09, T08.10 |
| Media library | T06.11 |
| Audience: subscribers, subscriber profile, tags | T10.04 |
| Segments | T10.08 |
| Import and export | T10.10 |
| Signup form settings | T10.02 |
| Newsletter: issues list | T10.06 |
| Newsletter issue editor (Content, Layouts, Design, Send, Checks tabs, canvas, toolbar, block settings) | T10.16 to T10.27 |
| Newsletter: send and schedule, statistics | T10.07, T10.09, T10.24 |
| Failed sends and bounce reasons | T10.13 |
| Quizzes: list, builder, results | T11.02, T11.03, T11.07 |
| Booking: event types, availability, calendar connection, bookings list | T12.02, T12.03, T12.05, T12.11 |
| Analytics: overview, links, funnel, summaries, export | T14.06 to T14.09 |
| Billing: plan, subscribe, status, locked state | T13.03, T13.06 |
| Settings: profile, account and security, two-factor, sessions, language, notifications, postal details, data export, account deletion | T05.06 |
| Admin console: creators, abuse queue, overrides, audit log | T15.01 to T15.05 |

---

## 6. Spec 1. Monorepo and quality scaffold

Milestone M0. Depends on nothing. 8 tickets.

What this spec must cover. The repository itself and every automated check that keeps the codebase safe for agents to work in. It builds no product feature. When this spec is done, a new package can be added from a template and every rule in `architecture.md` is enforced by a command, not by convention.

What this spec must not cover. Any application code, database code, or UI. Those belong to later specs.

#### T01.01 Workspace, tooling versions, and package template
Milestone M0. No requirement IDs. Depends on nothing.

Build
- Root `package.json`, `pnpm-workspace.yaml` (workspaces `apps/*` and `packages/*`, install safety settings, package extensions), `turbo.json` (task pipeline and caching for build, test, lint, typecheck), and `.nvmrc` or equivalent pinning the Node.js and pnpm versions.
- `tsconfig.base.json` with strict TypeScript 7 settings that every package extends.
- `packages/example`: the committed template for a new package, with `package.json` whose `exports` lists only root entry points (`./index.ts`), an `index.ts`, a private `lib/`, a private `tests/`, `README.md`, `AGENTS.md`, `GLOSSARY.md`.
- A written "how to add a package" section in the root `AGENTS.md` that says to copy `packages/example`.

Acceptance
- `pnpm install` succeeds from a clean clone with the pinned versions.
- `turbo run build typecheck` works on an empty workspace.
- Copying `packages/example` to a new name and installing produces a working package.
- Importing `@saas/example/lib/x` from another package fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` at runtime and `TS2307` in the editor.
- Internal packages use the `@saas/*` scope and none uses the product name.

Tests
- A test that creates a temporary package from the template and imports it through its entry point.
- A test that confirms a deep import fails.

Decisions needed
- S1-1 Prettier settings (only for formatting, non-blocking).

#### T01.02 Repository layout and documentation structure
Milestone M0. No requirement IDs. Depends on T01.01.

Build
- `docs/canvas/` holding the design canvas screens as image files, and `docs/canvas/INDEX.md` listing each screen, its file name, and the ticket IDs it belongs to (start from `canvas-index.md`). Agents read these images directly.
- Create the empty folder skeleton from `architecture.md`: `apps/marketing`, `apps/web`, `apps/api`, and `packages/config`, `api-contract`, `db`, `auth`, `ui`, `email`, `security`, `errors`, each with its `package.json` (private, `@saas/*` names), `README.md`, `AGENTS.md`, `GLOSSARY.md`.
- `docs/` with `feature.md`, `prd.md`, `phase-one.md`, `techstack.md`, `opensource.md`, `architecture.md`, `phase-one-specs.md`, `phase-one-tickets.md`, and `docs/adr/` with a template and numbered decision records.
- `e2e/` and `scripts/` and `tools/ast-grep/rules/` folders.
- A root `README.md` with the project purpose, the repository map, and the command list.

Acceptance
- Every app and package has the three doc files.
- A script in `scripts/` fails the build when an app or package is missing any of them.
- The ADR template has fields for context, decision, and consequences.

Tests
- The docs-presence check runs in `pnpm verify` and fails on a deliberately missing file.

Decisions needed
- None.

#### T01.03 Linting, formatting, and type checks
Milestone M0. No requirement IDs. Depends on T01.01.

Build
- `.oxlintrc.json` with type-aware rules using `oxlint-tsgolint`, including limits: functions under 60 lines and complexity under 15.
- Prettier configuration and ignore file.
- `typecheck` task that runs `tsc` in every package.
- Root scripts `lint`, `format`, `typecheck`.

Acceptance
- A function over 60 lines or complexity over 15 fails lint.
- A file that is badly formatted fails `format --check`.
- A type error in any package fails `typecheck`.

Tests
- A fixtures folder with one deliberate violation per rule, and a test asserting each is reported.

Decisions needed
- S1-1.

#### T01.04 Boundary and hygiene checks
Milestone M0. No requirement IDs. Depends on T01.02, T01.03.

Build
- `.dependency-cruiser.cjs` with every rule in `architecture.md`: entry-point boundary, intra-package freedom, tests through entry points, tests private, no cycles, leaf packages (`errors` has no internal imports), contract bundle (`api-contract` free of Node core modules), apps isolated, packages never import apps.
- The "who may import whom" matrix as rules.
- `knip.jsonc` for unused code, exports, and dependencies.
- `.jscpd.json` for duplicate code.
- syncpack config so each dependency has one version across the repo.
- `pnpm peers check` kept clean.
- `sgconfig.yml` and `tools/ast-grep/rules/` with rules that reject: hard-coded product names, hard-coded URLs, `console.log` in production, manual number or date formatting, `fetch` outside `safeFetch` and `fetchUserUrl`, email sending outside the Messaging service, hand-written crypto, `Math.random` for security, regex built from variables, and unscoped database queries where detectable.
- `scripts/` hardcoded URL scanner.

Acceptance
- Each rule has a fixture that violates it and the check fails.
- Each rule passes on a clean fixture.
- The checks run from `pnpm verify`.

Tests
- One test per rule that runs the tool against a fixture and asserts the failure message.

Decisions needed
- None.

#### T01.05 Git hooks, commit rules, and secret scanning
Milestone M0. No requirement IDs. Depends on T01.03.

Build
- Husky `pre-commit` (lint-staged: format and lint staged files, run gitleaks on staged changes) and `commit-msg` (commitlint with Conventional Commits).
- `.gitleaks.toml` with an allowlist for test fixtures only.
- `lint-staged` configuration.

Acceptance
- A commit with a fake secret is rejected.
- A commit message that is not Conventional Commits is rejected.
- Staged files are formatted automatically.

Tests
- Hook behavior is tested with a script that runs the hooks against temporary commits.

Decisions needed
- None.

#### T01.06 CI pipeline, dependency scanning, and the verify gate
Milestone M0. No requirement IDs. Depends on T01.03 to T01.05.

Build
- `.github/workflows/ci.yml` that runs `pnpm verify` on every pull request, cancels superseded runs, and caches pnpm and Turborepo.
- `.github/dependabot.yml` for npm and GitHub Actions.
- OSV-Scanner as a CI step.
- The single `pnpm verify` script running, in order: install check, format check, lint, typecheck, peers check, knip, dependency-cruiser, ast-grep, jscpd, syncpack, hardcoded URL scan, docs-presence check, secret scan, vulnerability scan, unit tests, build.
- A branch protection note in `docs/adr/` listing the required status check.

Acceptance
- `pnpm verify` exits non-zero on any single failing step.
- CI fails a pull request that fails verify.
- Dependabot opens grouped update pull requests.

Tests
- A CI dry run on a branch with one deliberate failure per category.

Decisions needed
- S1-2 Whether all checks block from day one or some start as warnings.

#### T01.07 Test tooling
Milestone M0. No requirement IDs. Depends on T01.06.

Build
- `vitest.config.ts` for unit and integration tests, with a project per package, coverage reporting, and the rule that package tests import only through entry points.
- fast-check set up with 200 cases per property by default.
- `playwright.config.ts` running against the production build, with projects for desktop and a mobile viewport.
- A Stryker mutation workflow in `.github/workflows/mutation.yml`, scheduled weekly, with gates: `packages/auth` at 100 percent and `packages/security` at 90 percent.
- Test helpers package or folder for real-Postgres tests (later specs fill it).
- Tests for the guardrails themselves (a test that fails if a guardrail is removed).

Acceptance
- `pnpm test` runs unit tests from every package.
- `pnpm e2e` runs a smoke test against a production build.
- The mutation workflow runs and reports scores.

Tests
- A sample property test and a sample end-to-end test prove the tooling.

Decisions needed
- None.

#### T01.08 AGENTS.md and agent working rules
Milestone M0. No requirement IDs. Depends on T01.02, T01.04.

Build
- Root `AGENTS.md` containing: the repository map, the 15 rules from section 2 of this file, the command list, how to add a package, how to add a migration, how to add a message, how to add a config value, and the stop-and-ask rule for missing decisions.
- Per-app and per-package `AGENTS.md` skeletons with a "what this package owns" and "what it must never do" section.
- A `GLOSSARY.md` template with the key domain words (creator, visitor, subscriber, page, block, slug, short link, event type, entitlement).

Acceptance
- An agent that reads only the root `AGENTS.md` can name the package that owns config, errors, and security.
- Every package `AGENTS.md` has both sections.

Tests
- The docs-presence check also checks that each `AGENTS.md` contains the two section headings.

Decisions needed
- None.

---

## 7. Spec 2. Core packages

Milestone M0. Depends on spec 1. 7 tickets.

What this spec must cover. The small shared packages every other spec uses: config, environment, errors, security, rate limiting, and role checks. These are the packages `AGENTS.md` says never to rewrite.

What this spec must not cover. Database access, HTTP routes, or screens.

#### T02.01 `@saas/config`
Milestone M0. Requirement LOC-01 (product name), BIL-02 (plan in config). Depends on T01.02.

Build
- `site.ts`: product name, tagline, support email, sender names, default language, supported languages, canonical origin, and every other value the product name or brand touches.
- `plans.ts`: the single paid plan: key, display name, Dodo product id environment variable name, and its entitlements (subscribers, emails per month, quizzes, event types, custom CSS and embeds, uploaded fonts, version history length). Values are placeholders marked "decided later" only in config, not in code logic.
- `routes.ts`: every dashboard, marketing, public, and API route as a typed constant. Reserved slugs list (login, signup, pricing, blog, l, api, and the rest of the product routes).
- `limits.ts`: all numeric limits: rate limits per route, upload sizes, block counts, text lengths, sending limits for new accounts, pause thresholds, reminder times, grace period, export time, link redirect max, and so on.
- Zod schemas validating the whole config at import time.
- A test helper that lists every route and checks a file exists for each.

Acceptance
- Changing the product name in `site.ts` updates the interface, emails, and metadata with no other code change (checked by a test that greps built output).
- Config validation fails fast with a readable message when a value is invalid.
- `config` depends only on Zod.

Tests
- Schema tests, a route-file-exists test, a test that every reserved slug is lower-case and URL safe.

Decisions needed
- S2-1 plan limit values and price (Q4), S2-3 reserved slugs, S5-4 product name (Q10).

#### T02.02 Typed environment and secrets
Milestone M0. No requirement IDs. Depends on T02.01.

Build
- Environment schemas with `@t3-oss/env-core` for each app: server variables (database URL, Better Auth secret, Google client id and secret, Dodo keys, Brevo key, Upstash tokens, R2 credentials, Inngest keys, encryption key, Sentry DSN) and public variables.
- A rule that no code reads `process.env` directly (enforced by an ast-grep rule from T01.04).
- Infisical setup docs: folder layout per environment, how secrets sync to Render and Cloudflare, and how a developer pulls local values.
- An `.env.example` listing every variable with a description and no values.
- A rotation guide in `docs/adr/`.

Acceptance
- The API refuses to start when a required variable is missing, naming the variable.
- Secrets never appear in logs or error messages.
- `.env.example` and the schemas never drift (a test compares them).

Tests
- Tests for missing, malformed, and valid environments.

Decisions needed
- S2-2 only for rate limit values. For secrets, who has access and the rotation process (S3 probes).

#### T02.03 `@saas/errors`
Milestone M0. No requirement IDs. Depends on T01.02.

Build
- `AppError` with a code, HTTP status, safe message key (for translation), and optional safe details.
- The shared error vocabulary: not found, unauthorized, forbidden, validation failed, conflict, rate limited, payment required, upstream failed, unavailable, internal.
- Helpers `assertFound`, `safeTry`, `safeFetch` (a `ky` instance with an 8 second timeout, retries only on `GET`), and `sanitizeDatabaseError` mapping Postgres error codes (unique violation to conflict, foreign key to validation, and so on).
- A leaf package: no internal imports and no runtime dependencies beyond `ky`.

Acceptance
- A database error never exposes SQL, table names, or constraint names.
- Every `AppError` code maps to one HTTP status.
- `errors` has no internal imports (dependency-cruiser passes).

Tests
- Tests for each code and each Postgres error mapping, and for the retry-only-GET rule.

Decisions needed
- Whether error messages are translated (S2 probes).

#### T02.04 `@saas/security` utilities
Milestone M0. Depends on T02.01, T02.03.

Build
- Secure random helpers (`randomBytes`, `randomInt`) wrapping `node:crypto` only.
- HMAC signing and verification with `crypto.timingSafeEqual`.
- Signed single-use token helpers (used later for booking links, unsubscribe, confirmation, lead magnet downloads): payload, expiry, purpose, signature.
- Field encryption helpers for Google tokens (AES-GCM via `node:crypto`, key from environment, versioned key id).
- Safe comparison and constant-time helpers, and `nanoid` wrappers for short codes.

Acceptance
- No file outside this package imports `node:crypto` directly (ast-grep rule).
- Tokens fail verification after expiry, with a wrong purpose, or if altered.
- Encryption round-trips and a tampered ciphertext is rejected.

Tests
- Unit tests, property tests for round-trips, and the 90 percent mutation gate.

Decisions needed
- None.

#### T02.05 SSRF-safe fetchers
Milestone M0. Requirement PGE-14 (rules). Depends on T02.03, T02.04.

Build
- `fetchUserUrl(url, options)`: HTTPS only, resolves DNS and rejects private, loopback, link-local, and metadata addresses (IPv4 and IPv6), re-checks on every redirect, follows at most 3 redirects, pins the resolved IP for the request, caps response size, enforces a timeout, and sets a clear user agent.
- A structured block result so callers can tell the creator why a URL was rejected.
- Logging of blocked attempts without personal data.

Acceptance
- Requests to `http://`, `https://127.0.0.1`, `https://169.254.169.254`, `https://[::1]`, and a hostname that resolves to a private address are rejected.
- A redirect from a public host to a private host is rejected.
- A fourth redirect is rejected.
- Responses above the size cap are cut off and rejected.

Tests
- A test suite with a local test server and a stub resolver covering every case above, including DNS rebinding.

Decisions needed
- SSRF allowlist exceptions, if any (S2 probes).

#### T02.06 Rate limiting and bot protection
Milestone M0. Requirement PLT-03. Depends on T02.01, T02.03.

Build
- A sliding-window rate limit hook on Upstash Redis, with a key built from route name and identity (user id or hashed IP), limits read from `limits.ts`, and a standard `rate limited` response with a retry time.
- A bot protection helper used by public forms (sign-up, signup forms, booking, quiz, contact): the method decided in the grilling (honeypot, proof of work, or a hosted challenge).
- Integration points as functions each later spec calls. This ticket wires them to no feature.

Acceptance
- Exceeding a limit returns the rate limited error with a retry time.
- Limits apply per route and are configurable without a code change.
- The hook fails closed or open as decided, and logs when Redis is unavailable.

Tests
- Tests with a Redis test instance for window boundaries and key isolation, plus an "abuse test" script that floods a route.

Decisions needed
- S2-2 limit values, and the bot protection method and provider (S2 probes).

#### T02.07 Role checks
Milestone M0. Depends on T02.03.

Build
- A small role model: creator, admin, and any support role decided in the grilling.
- `requireRole` and `requireOwner` helpers used by the API and the admin area.

Acceptance
- A creator cannot act on another creator's data.
- Admin-only routes reject creators.

Tests
- Unit tests for each role and resource combination.

Decisions needed
- Which roles exist (S2 probes).

---

## 8. Spec 3. Database, API, and platform scaffold

Milestone M0. Depends on specs 1 and 2. 8 tickets.

What this spec must cover. The database package, the API application, webhooks, background jobs, logging and error tracking, deployment of all three apps, and the platform monitoring that keeps the free plans alive. It builds no product feature.

What this spec must not cover. Feature tables other than the platform tables listed in T03.02. Each feature spec owns its own tables.

#### T03.01 `@saas/db` foundation
Milestone M0. Depends on T01.02, T02.03.

Build
- `packages/db`: Drizzle ORM and `pg` pool configured for Neon Postgres 18 (pooled connection string from the environment), pool size and timeout settings, one automatic retry for connection errors `57P01` and `ECONNRESET`.
- Id conventions: `uuid` primary keys with a `uuidv7()` database default, and a `$defaultFn(() => uuidv7())` fallback if the database is on Postgres 16 or 17. Public short ids use `nanoid` with a config alphabet and length.
- Column conventions: `created_at`, `updated_at` in UTC (timestamptz), a soft-delete convention only for the tables the grilling marks as soft-delete.
- An owner-scoping helper so repositories always add the owner filter, and a test that fails on a query without it.
- `docker-compose.yml` running the official Postgres 18 image for local work, with a documented seed command that creates development data only (never production data).
- Drizzle config and the `generate` and `migrate` scripts.

Acceptance
- `pnpm db:up` starts local Postgres 18 and `pnpm db:migrate` applies migrations.
- A query without an owner filter fails the scoping test.
- The pool survives a restarted database connection.

Tests
- Real-Postgres tests for id defaults, UTC timestamps, retry, and the scoping helper.

Decisions needed
- Soft delete or hard delete per data type (S3 probes). Whether Neon is already on Postgres 18 (S3-1 related).

#### T03.02 Migration workflow and platform tables
Milestone M0. Depends on T03.01.

Build
- Migration rules in `packages/db/AGENTS.md`: forward-only migrations, one concern per migration, zero-downtime rule (add nullable then backfill then constrain), and a rollback note in each migration description.
- CI job that applies all migrations to a fresh Postgres 18 and compares the schema to the Drizzle schema.
- Platform tables: `webhook_events` (provider, event id unique per provider, type, raw payload, signature verified flag, received at, processed at, status, error), `settings` (key and JSON value, for admin-set values), `job_runs` (job name, run id, started, finished, status, error).
- Database invariants as constraints (not only application checks): unique event id per provider, check constraints for enumerated statuses.
- Rule that `webhook_events` is append-only (no updates except processing status columns).

Acceptance
- Applying all migrations on an empty database succeeds, and re-running is a no-op.
- Inserting the same provider event id twice fails with a unique violation.
- The schema drift check fails when a migration and the Drizzle schema disagree.

Tests
- Migration tests against real Postgres, plus constraint tests.

Decisions needed
- Backup and restore policy (S3 probes).

#### T03.03 API contract and Fastify skeleton
Milestone M0. Depends on T03.01, T02.03.

Build
- `packages/api-contract`: oRPC contracts with Zod, OpenAPI generation, shared error shape. It must stay free of Node core modules because the edge imports it.
- `apps/api`: Fastify on Node.js with `fastify-raw-body`, oRPC router mounting, a request id on every request, structured request logging, CORS rules for the two frontends and subdomains, CSRF protection for cookie-authenticated routes, security headers, graceful shutdown, and an esbuild production bundle.
- Error mapper from `AppError` to the response shape (code, message key, request id) with no internals leaked.
- `GET /health` (no database query, used by the keep-awake cron) and `GET /health/ready` (checks database and Redis, used by monitoring).
- Versioning approach and the rule for breaking changes, written in `apps/api/AGENTS.md`.

Acceptance
- A route defined in the contract is callable with a typed client and appears in the OpenAPI output.
- Every error response has the same shape and includes the request id.
- `GET /health` makes zero database queries.

Tests
- Contract tests, error mapping tests, and a test that `GET /health` does not touch the database.

Decisions needed
- API error format and versioning (S3 probes), CORS and CSRF specifics.

#### T03.04 Webhook framework
Milestone M0. Depends on T03.02, T03.03, T02.04.

Build
- One reusable pipeline: read the raw body, verify the provider signature (HMAC with `timingSafeEqual`), check the replay window, store the event in `webhook_events` by event id, return 2xx quickly, then process through a handler registered by provider and event type.
- Handler registry: `registerWebhookHandler(provider, eventType, handler)`. Specs 9 (Brevo) and 13 (Dodo) register their handlers. This ticket ships the pipeline and a test-only provider.
- Ordering rule: events for one subject are processed in a safe order, and out-of-order events are handled by comparing state versions.
- Replay: a replayed event id is acknowledged and changes nothing.
- Failed processing is retried by a job (T03.05) with a retry limit, then marked failed and alerted.

Acceptance
- A valid signed event is stored once and processed once.
- A bad signature is rejected and not stored as processed.
- Replaying the same event id changes nothing.
- A handler that throws leaves the event retryable.

Tests
- Tests for valid, invalid, replayed, out-of-order, and failing events.

Decisions needed
- Replay window and ordering rules per provider (S9, S13 probes).

#### T03.05 Background jobs
Milestone M0. Requirement PLT-02. Depends on T03.02, T03.03.

Build
- Inngest client and function registry mounted on Fastify at `/api/inngest`.
- A job wrapper that records each run in `job_runs`, applies a retry policy with backoff, makes steps idempotent, and sends a failure alert (Sentry plus the alert channel decided in the grilling).
- Rules in `AGENTS.md`: jobs never hold state in memory, every job is safe to run twice, and scheduled jobs state their cron in config.
- One real platform job: a daily platform heartbeat that writes a `job_runs` row and is checked by monitoring.
- A manual retry path for failed jobs (admin task listed in T15.01).

Acceptance
- A job survives an API restart mid-run and completes after retry.
- A failing job retries, then alerts.
- The heartbeat job shows runs in `job_runs`.

Tests
- Tests with the Inngest dev server for retry, idempotency, and restart behavior.

Decisions needed
- S3-2 Inngest cloud or self-hosted. Alert channel and who is paged (S3 probes).

#### T03.06 Observability
Milestone M0. Depends on T03.03, T02.02.

Build
- `pino` logging with redaction of tokens, passwords, and email addresses, request ids, and log levels from config.
- Sentry SDK in `apps/api`, `apps/web`, and `apps/marketing`, with release tagging, source maps, and scrubbing of personal data.
- PostHog (our own product analytics and feature flags): server and client setup, consent handling, a typed wrapper so event names come from one list, and a rule that creator-facing analytics never use PostHog (they use the `events` table, spec 14).
- Log retention and access notes in `docs/adr/`.

Acceptance
- A thrown error in each app reaches Sentry with the release and no personal data.
- Logs never contain a password, token, or full email address.
- PostHog events go out only after consent where consent is required.

Tests
- Tests that run the redaction function over sample payloads, and a Sentry test event per app.

Decisions needed
- Log retention and who can read production logs (S3 probes). Which flags PostHog owns versus config (S15-3).

#### T03.07 Deployment and environments
Milestone M0. Depends on T03.03, T02.02, T01.06.

Build
- `render.yaml` for `apps/api` (build command, start command, health check path, environment groups).
- Cloudflare Workers configuration (`wrangler` files) for `apps/marketing` and `apps/web`, with the build output only (never `.astro` source) uploaded.
- Environment matrix: local, preview, production (and staging if decided), what each uses (database branch, Redis, provider test keys).
- Preview environments with the Better Auth `bearer()` gate, unreachable in production.
- DNS on Cloudflare: apex and subdomains, records for email authentication (the values come from T09.04), and a written cutover guide.
- CI deploy workflows with a manual approval for production and a documented rollback.
- Secret sync from Infisical to Render and Cloudflare.

Acceptance
- A merge to main deploys the API to Render and both frontends to Cloudflare.
- A preview deploy is reachable only with the preview gate.
- Rolling back to the previous release is documented and tested once.

Tests
- A smoke test that hits the deployed health route and each frontend root after deploy.

Decisions needed
- S3-1 domain. Number of environments and preview database branches (S3 probes). S3-4 always-on Render instance timing.

#### T03.08 Edge cache, keep-awake, and platform monitoring
Milestone M0. Depends on T03.07.

Build
- A Cloudflare Cache Rule (or explicit cache call) so creator pages are cached at the edge, verified on a real deploy by checking cache headers. Deploy-versioned cache key (`/{slug}?v=<deployId>`) and the purge-by-URL helper that calls the Cloudflare API from Fastify (used by T07.02).
- A cron Worker that pings `/health` every 13 minutes so the free Render instance does not sleep.
- Uptime monitoring for public pages, the API, and booking, with alerts, targeting the 99.9 percent target.
- Budget watches with alerts: Neon compute hours, Cloudflare daily request cap, Upstash commands, Inngest runs and steps, Brevo and SES limits, and Dodo fees.
- Backup and restore: Neon point-in-time restore window recorded, and a restore drill document that someone performs once before launch.
- An incident process note: who is on call and how creators are told about downtime.

Acceptance
- The first request to a creator page misses the cache and the second hits it (checked in a deploy test).
- The API does not sleep for 24 hours with only the cron ping.
- Each watch fires a test alert.

Tests
- A deploy-time cache header test and a monitor test alert for each watch.

Decisions needed
- S3-3 availability and speed targets, S3-4 always-on timing, status page need (S16-3).

---

## 9. Spec 4. Auth and accounts

Milestone M0 to M2. Depends on specs 2 and 3. 8 tickets.

What this spec must cover. Everything about who a creator is: sign-up and sign-in backend, security features, page slugs, the onboarding flow, data export and deletion, and Linktree import. The screens for sign-in and settings are built in spec 5 and call these APIs.

What this spec must not cover. The visual design of auth screens (T05.05), the billing customer (T13.02), or the content policy text (T15.06).

#### T04.01 Better Auth server and sessions
Milestone M0. Requirement ACC-01. Depends on T03.01, T03.03, T02.04, T02.06.

Build
- `packages/auth`: Better Auth with the Drizzle adapter, email and password, Google OAuth, and `generateId: false` so Postgres creates ids.
- Better Auth tables (`user`, `session`, `account`, `verification`) in `packages/db`, plus a user profile table for fields the product needs (name, avatar asset, language, time zone, onboarding state reference).
- Password hashing by Better Auth. Record and confirm the algorithm and settings meet current OWASP guidance in `packages/auth/AGENTS.md`.
- Session cookies: cross-subdomain domain from config, secure, httpOnly, same-site, session length from config.
- Preview-host gate using the `bearer()` plugin, enabled only in preview environments.
- Better Auth rate limiter backed by the same Upstash instance, with limits from `limits.ts`.
- Mount routes on Fastify and generate the typed auth client for the frontends.
- A hook point `onUserCreated` that later tickets use (billing customer, onboarding start).
- No magic links and no passkeys.

Acceptance
- A new creator signs up with email and password, and again with Google.
- A returning creator signs in with either method.
- Wrong password attempts are rate limited.
- The bearer gate does not exist in production builds.

Tests
- Tests for sign-up, sign-in, Google callback (with the provider's test setup), rate limits, and cookie flags. The 100 percent mutation gate applies to this package.

Decisions needed
- S4-5 launch country restrictions, domain for cookies (S3-1), session length and remember me (S4 probes).

#### T04.02 Email verification and account security backend
Milestone M3. Requirement ACC-01. Depends on T04.01, T09.02.

Build
- Email verification at sign-up through the Messaging service, with an expiring link and resend limits. Which actions require a verified email is set by the grilling.
- Password reset: request, expiring single-use link, new password, all sessions revoked afterward.
- Change password and change email (with confirmation to the new address and notice to the old).
- Link and unlink Google sign-in when the account has another method; handle an existing account with the same email.
- Session list with device and last-seen, revoke one, sign out everywhere.
- Lockout and suspicious-login rules from the grilling, and a breached-password check if chosen.
- Security notification emails (password changed, email changed, new sign-in) as templates for T09.03.

Acceptance
- A reset link works once and expires.
- Changing the password revokes other sessions.
- An unverified creator is blocked from exactly the actions the decision lists.

Tests
- Flow tests for each case above, including expired and reused links.

Decisions needed
- S4 probes: what needs a verified email, password rules, lockout, breached-password check.

#### T04.03 Two-factor authentication
Milestone M0. Requirement ACC-04. Depends on T04.01.

Build
- Better Auth two-factor plugin: enable with an authenticator app (secret, QR payload, confirm with a code), recovery codes generated and shown once, challenge at sign-in, use of a recovery code, disable with re-authentication, regenerate recovery codes.
- Admin accounts must use two-factor (enforced in the admin guard of T15.01), if the grilling confirms.
- Recovery process when the device and codes are lost (admin-assisted, audited).

Acceptance
- A creator turns on two-factor and the next sign-in asks for a code.
- A recovery code works once.
- Recovery codes are never shown again after the first view.

Tests
- Tests with generated TOTP codes, recovery code single use, and disable-with-reauth.

Decisions needed
- S4-3 whether two-factor is needed at launch, admin reset policy (S4 probes).

#### T04.04 Slug service
Milestone M1. Requirement ACC-02. Depends on T06.01 (page table), T02.01.

Build
- Slug rules in one module: lowercase letters, digits, and hyphens, length range, no leading or trailing hyphen, no double hyphen, Unicode policy as decided, reserved words from `routes.ts` and `site.ts`, and a profanity and impersonation check list from config.
- A database unique index on the lower-cased slug across all pages.
- API: `slugs.check` (availability while typing, rate limited) and the slug setter used by page creation.
- Behavior on change: allowed or not, redirect from the old slug, cooldown, and release after deletion (decided in the grilling).
- Suggestions when a slug is taken.

Acceptance
- A reserved word, an invalid format, and a taken slug are each refused with a clear reason.
- Two simultaneous claims for one slug produce exactly one winner.
- Availability responses are rate limited.

Tests
- Property tests on the validator and a concurrency test on claims.

Decisions needed
- S4 probes: slug change policy, redirects, release after deletion, Unicode, offensive slugs.

#### T04.05 Onboarding flow
Milestone M2. Requirement ACC-03. Depends on T04.04, T06.03, T08.01, T08.09, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- An XState machine with the steps slug, theme, first links, publish, with the current step and completed steps persisted on the server so the creator can leave and resume on any device.
- Screens for each step, a progress indicator, back and skip behavior, and an exit that lands on the dashboard home with the checklist (T05.07).
- Step 1 slug with live availability. Step 2 theme preview from presets. Step 3 add first links (paste URL with preview, T07.04, plus optional Linktree import, T04.08). Step 4 publish, which respects the subscription rule from BIL-01.
- Events: `onboarding_step_completed` for each step, and `account_created` at sign-up.

Acceptance
- A creator can reach a published page by following the wizard without leaving it.
- Closing the browser mid-flow and returning shows the same step.
- The wizard does not allow publishing when the subscription rule blocks it, and explains why.

Tests
- A Playwright flow for the complete wizard, and state machine tests for every transition.

Decisions needed
- S4-1 and S4-2 whether a creator can build before paying and whether the onboarding "one sitting" includes paying. S6, S8 for theme and block details.

#### T04.06 Data export
Milestone M8 (can start earlier). Requirement ACC-05. Depends on T03.05, T09.02.

Build
- A background job that builds a creator data export (JSON and CSV in a ZIP): profile, pages and page versions, links, assets list, subscribers with consents, tags, quiz definitions and responses, bookings, issues, and billing history references.
- Delivery by an expiring signed download link sent by email, with the delivery decided in the grilling.
- Subscriber-side export: a subscriber requests their data through the unsubscribe or privacy page and receives it after email verification.
- Completion within the configured time, status shown in settings, and an `export_requested` and `export_ready` event.

Acceptance
- A creator receives a complete export within the configured time.
- Export links expire and work once or as decided.
- A subscriber export contains only that person's data.

Tests
- Tests that build an export from a seeded account and check every table is represented.

Decisions needed
- S4 probes: export format, delivery, size limits, identity checks.

#### T04.07 Account and subscriber data deletion
Milestone M8 (can start earlier). Requirement ACC-05. Depends on T04.06, T13.06, T07.03.

Build
- Creator deletion: confirmation with re-authentication, a grace period if decided, cancel the Dodo subscription, unpublish pages, remove or anonymize personal data, handle the creator's subscribers' data, release slugs, and handle short links (404 or redirect as decided).
- Retention rule: keep hashed suppression and consent proof where law requires it, and say so in the privacy text.
- Subscriber deletion: a verified request removes that person's data across creators, keeps a hashed suppression entry so they are not emailed again.
- Admin visibility of deletion requests in the audit log.

Acceptance
- After deletion no personal data remains except what the retention rule keeps.
- The deleted creator's public page returns the decided response.
- A deleted subscriber is never emailed again.

Tests
- Tests that seed every table, delete, and assert no personal data remains.

Decisions needed
- S4 probes: grace period, subscriber data handling, short link behavior, slug release.

#### T04.08 Linktree import
Milestone M2. Requirement ACC-06. Depends on T02.05, T06.01, T06.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- API and dashboard entry (in onboarding and the pages area) where the creator pastes a Linktree URL.
- Fetch the page with `fetchUserUrl`, parse the public data, and map links, titles, and order to link blocks. List unsupported items (for example embeds, forms, or products) with a reason.
- A preview of what will import, then confirm to create blocks in a draft. Images are copied through the asset pipeline (T06.11) or skipped as decided.
- Rate limit and size limits, and clear failures for private or missing pages.
- No automatic publish.

Acceptance
- A public Linktree page imports its links, titles, and order into the draft.
- Unsupported items are listed.
- Private, empty, or non-Linktree URLs fail with a clear message.

Tests
- Tests using saved sample HTML fixtures of several Linktree page shapes.

Decisions needed
- S4 probes: image handling, copyright, partial import, rate limits.

---

## 10. Spec 5. UI/UX scaffold

Milestone M0 to M8 (shell in M0, marketing site in M8). Depends on spec 1, and on specs 2 to 4 for screen wiring. 18 tickets.

What this spec must cover. Everything that is the shared look and feel and every non-feature screen. That means: the design system, the dashboard shell, the sign-in and sign-up screens, account and profile settings, the dashboard home, the template for standalone public pages, the whole marketing website (landing page, features pages, pricing page, blog, legal and contact pages, error pages), localization, the installable web app, and the accessibility baseline. Feature screens (page editor, newsletter, quizzes, booking, analytics, billing, admin) are built by their own specs but must use what this spec provides.

What this spec must not cover. The creator's public page itself (T07.01) and the editor (T06.03). It does not write legal text (T15.06) or blog posts (T16.01).

Blocked by. S5-1 (visual design: `design.md` was removed), S5-2 and S5-3 (translation approach and languages), S5-4 (product name).

#### T05.01 Design tokens and Tailwind theme
Milestone M0. Depends on T01.02.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- `packages/ui` setup with Tailwind CSS v4, theme defined in CSS with `@theme`, exported as source.
- Tokens: color roles (background, surface, border, text, muted text, primary, accent, success, warning, danger, focus ring) in light and dark values, type scale and families, spacing, radius, shadows, z-index scale, motion durations, breakpoints.
- A `prefers-reduced-motion` rule that disables non-essential animation globally.
- A tokens documentation page (dev-only) showing every token.
- Contrast check: a script that fails when any text and surface token pair is under 4.5 to 1.

Acceptance
- Every color pair used for text meets 4.5 to 1 in light and dark.
- Switching color mode changes all surfaces with no flash on load.
- Tokens are the only place hex values appear (ast-grep rule).

Tests
- The contrast script runs in `pnpm verify`.

Decisions needed
- S5-1 brand palette, type, radius, whether dark mode is the default (S5 probes).

#### T05.02 Component library
Milestone M0. Depends on T05.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- shadcn/ui components on Radix in `packages/ui`, themed by the tokens, exported through entry points: Button, IconButton, Input, Textarea, Select, Combobox, Checkbox, Radio group, Switch, Slider, Label, FormField (label, hint, error), Tabs, Accordion, Dialog, Alert dialog, Sheet or drawer, Popover, Tooltip, Dropdown menu, Toast, Badge, Avatar, Card, Table (TanStack Table wrapper with sort, filter, pagination), Pagination, Skeleton, Spinner, Progress, Stepper, Date picker (react-day-picker), Tag input, File dropzone, Code or text area for CSS, Empty state, Alert banner, Breadcrumb, Separator, Scroll area, Copy button, and Sidebar (one shared sidebar component used by the dashboard and the admin area).
- Phosphor Icons exported through one icon entry point, with a rule that only that entry is used.
- Every component supports keyboard use, focus visible, disabled and loading states, and text from props (never hard-coded text).

Acceptance
- Each component has all its states in the dev gallery (T05.18).
- No component contains a hard-coded user-facing string.
- Bundle imports are tree-shakeable.

Tests
- Testing Library tests for keyboard operation and ARIA for each interactive component.

Decisions needed
- Whether a Storybook-style catalog is wanted (S5 probes).

#### T05.03 Feedback and data patterns
Milestone M0. Depends on T05.02, T02.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Form pattern: React Hook Form with the Zod resolver, shared `FormField` wiring, mapping of API `AppError` to field and form errors, submit and loading states, and an unsaved changes guard.
- Feedback pattern: toast rules (success, error, with undo), confirmation dialog for destructive actions, typed-confirmation dialog for the highest-risk actions (delete account, delete page).
- State patterns: empty, loading (skeletons), error with retry, offline banner, permission denied, and a plan-locked state with an explanation of what is locked and how to restore it.
- Data conventions: TanStack Query key factory, standard error handling, optimistic update with rollback, pagination and filter patterns for tables.
- Chart wrapper using Recharts with an accessible table alternative toggle.

Acceptance
- A form submit that returns a validation error highlights the right field and keeps typed values.
- Every list view has defined empty, loading, and error states.
- The plan-locked state names the feature and links to billing.

Tests
- Component tests for each pattern, and a test that a chart has a table alternative.

Decisions needed
- None beyond S5-1.

#### T05.04 Dashboard app shell and navigation
Milestone M0. Depends on T05.03, T02.01, T04.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- `apps/web`: Vite and React with the React Compiler, React Router data router with routes built from `routes.ts`, an auth guard, route-level error boundaries, a not-found route, and per-route titles.
- Layout: desktop sidebar, mobile bottom bar or drawer, top bar with a page switcher (a user can own many pages), account menu, and a status chip for the plan.
- A navigation registry: feature specs register their routes and nav items. An unbuilt feature never appears in the navigation. Planned sections: Home, Pages, Audience, Newsletter, Quizzes, Booking, Analytics, Billing, Settings, and Admin (visible only to admins).
- Banner slots at the top for system messages: verify email, plan locked, sending paused, calendar disconnected.
- Breadcrumbs and a consistent page header component with title, description, and primary action.
- Dashboard never indexed (robots and meta).

Acceptance
- Signing in lands on the dashboard home inside the shell.
- Navigation works by keyboard and on a 360 pixel wide screen.
- A route not registered shows the not-found page.
- Non-admin users never see the Admin entry and get forbidden on its routes.

Tests
- Playwright tests for navigation at desktop and mobile sizes, and a guard test for unauthenticated access.

Decisions needed
- S5 probes: navigation structure and the mobile pattern.

#### T05.05 Authentication screens
Milestone M0 (the verify email and reset password screens finish in M3, after T04.02). Requirements ACC-01, ACC-04. Depends on T05.04, T04.01 to T04.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Sign up (email, password, optional name, Google button, terms and content policy checkbox that records acceptance through T15.06).
- Sign in (email, password, Google button, forgot password link).
- Forgot password and reset password screens, with expired and reused link states.
- Verify email screen with resend, and the post-sign-up "check your inbox" state.
- Two-factor challenge screen and recovery code entry.
- Layout for auth screens: centered card, product name from config, language switcher, links to terms and privacy.
- Password field with show or hide, strength guidance as decided, and rate-limited error messages that do not reveal whether an email exists.

Acceptance
- Every state of every screen is reachable and has text from message files.
- Screens work with keyboard only and with a password manager.
- Error messages for unknown email and wrong password are identical.

Tests
- Playwright tests for sign up, sign in, reset, verify, and two-factor flows.

Decisions needed
- S4 probes: password rules and verification requirement.

#### T05.06 Account, profile, and settings screens
Milestone M0 to M8 (each screen appears when its API exists). Requirements ACC-04, ACC-05, LOC-04. Depends on T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Each settings section is added when its API ticket ships: Account and Security (T04.02, T04.03), Data and privacy (T04.06, T04.07), Sender details (T09.07). Sections without an API yet do not appear.
- Settings area with sub-navigation: Profile, Account, Security, Language and region, Notifications, Sender details, Data and privacy.
- Profile: name, display name, avatar (upload through T06.11), bio if used.
- Account: change email (with confirmation), change password, connected Google account, account created date.
- Security: two-factor setup (QR, confirm code, recovery codes shown once), disable two-factor, active sessions list with revoke and sign out everywhere.
- Language and region: interface language (shipped languages), time zone (used for scheduling and reports), date and number format preview.
- Notifications: which creator operational emails are sent (new subscriber, new booking, report outcomes), within what the law allows.
- Sender details: link to T09.07 postal and contact details form.
- Data and privacy: request data export (status and download), delete account with the typed confirmation dialog.

Acceptance
- Each settings change saves, confirms with a toast, and persists after reload.
- Two-factor recovery codes appear once and cannot be viewed again.
- Deleting an account requires re-authentication and typed confirmation.

Tests
- Playwright tests for each settings screen and for the delete confirmation.

Decisions needed
- S4 probes: email change flow, session length, export format.

#### T05.07 Dashboard home
Milestone M2. Depends on T05.04, T04.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Home screen with: the onboarding checklist (slug, theme, first links, publish, then newsletter, quiz, booking, calendar), a page status card (published or draft, last published, link to view and share), shortcuts (edit page, new issue, new quiz, new event type), and an alerts area.
- A quick stats area that shows counts from analytics when data exists (T14.06) and an empty state before then.
- The page switcher context applies to all cards.

Acceptance
- A brand new creator sees the checklist and no stats.
- Checklist items link to the exact place to complete them and mark done automatically.
- An alert appears for unverified email, locked plan, paused sending, or disconnected calendar.

Tests
- Playwright tests for the new-creator view and the alert states.

Decisions needed
- Which stats appear on home (S14 probes).

#### T05.08 Public utility page template
Milestone M3. Depends on T05.01, T05.02.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- An Astro layout for standalone public pages (signup, quiz, booking, confirm, unsubscribe, download, booking manage, unavailable page).
- Two modes: creator-owned (uses the creator's theme tokens from T08.01) and platform-owned (neutral platform look).
- Footer with legal links and the report link (T07.06).
- Result states: success, expired link, already used link, error, rate limited.
- Zero JavaScript by default, enhanced only by the block that needs it.

Acceptance
- Each standalone page uses this layout and passes the page speed budget.
- Expired and used link states read clearly in each shipped language.

Tests
- Axe and responsive checks for each state.

Decisions needed
- None beyond S5-1.

#### T05.09 Marketing site shell
Milestone M8 (a basic shell exists from M0). Depends on T05.01, T05.15.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- `apps/marketing` layouts: header (logo, Features, Pricing, Blog, Sign in, Get started), footer (product links, legal links, contact, language switcher), skip link, responsive menu.
- SEO component: title, description, canonical, Open Graph and Twitter tags, hreflang when more than one language ships, structured data for the organization.
- Not found and server error pages (404, 500).
- Cookie or consent notice only if the grilling requires it for marketing analytics.
- Default social preview image.
- Page weight and speed: no client JavaScript except the mobile menu.

Acceptance
- Every marketing page uses the shell and reaches the speed budget.
- The 404 page shows for any unknown route and returns status 404.
- The shell works in all shipped languages.

Tests
- Playwright and Lighthouse checks on the shell, and an SEO tags test.

Decisions needed
- S5 probes: cookie banner, logo and brand assets.

#### T05.10 Landing page
Milestone M8. Depends on T05.09, T16.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Sections: hero (headline, subhead, primary call to action to sign up, secondary to see an example), a product visual (static image or example page link), the four product areas (Pages, Newsletter, Quizzes, Booking), how it works in three steps, an example pages gallery if decided, pricing teaser linking to `/pricing`, FAQ, and a final call to action.
- All copy from message files, images optimized and sized, no layout shift.
- Structured data for FAQ if used.

Acceptance
- The page passes the speed budget on a mid-range phone.
- Every call to action goes to the correct sign-up route from config.
- No placeholder text remains.

Tests
- Playwright smoke test, link check, and Lighthouse budget check.

Decisions needed
- S16-2 landing page content and positioning, S5-4 product name.

#### T05.11 Features pages
Milestone M8. Depends on T05.09, T16.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A features overview page and one detail page for each area: Pages and customization, Newsletter, Quizzes, Booking, Analytics.
- A shared template: headline, benefits, screenshots or illustrations, how it works, related features, call to action.

Acceptance
- Each page links to sign-up and to related pages, and is in the sitemap.
- Every claim on a page matches what phase one actually ships.

Tests
- Link check and a content review checklist run in the launch ticket (T16.07).

Decisions needed
- S16-2 number of features pages and content.

#### T05.12 Pricing page
Milestone M8. Depends on T05.09, T02.01, T13.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- One plan card that reads name, price, currency, billing period, and included limits from `plans.ts`.
- What is included (pages, newsletter, quizzes, booking, analytics) and the limits as configured.
- Billing FAQ (cancellation, refunds, taxes, payment methods) and a sign-up call to action.
- No free plan and no comparison table in phase one.

Acceptance
- Changing the plan in config changes the page with no code change.
- The price shows in the format of the visitor's locale.

Tests
- A test that renders the page from a sample config and checks each value.

Decisions needed
- S13-1 plan name, price, and trial (Q4).

#### T05.13 Blog templates
Milestone M8. Depends on T05.09.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Astro content collections for MDX posts with a schema (title, description, date, author, category, cover image, draft flag).
- Index page with pagination, post template (title, date, author, reading time, table of contents, share links), category pages, related posts, RSS feed, per-post social image, and typography styles for prose and code.
- Unknown posts return 404. Draft posts are excluded from builds.
- Blog entries are included in the sitemap (T07.10).

Acceptance
- A sample post builds and is listed, with correct metadata and RSS entry.
- Draft posts never appear.

Tests
- Build tests for the content schema and the RSS output.

Decisions needed
- S16-1 topics, authors, categories, schedule.

#### T05.14 Legal and information page templates
Milestone M8. Depends on T05.09.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A long-text page layout with a table of contents, last updated date, version label, and print styles.
- Pages for Terms of service, Privacy policy, Content policy, Cookie notice, Refund policy, and a Contact and support page (support email from config).
- Each page renders from a content file so text can change without code changes. The legal text is written in T15.06.
- A version history note and a link from the sign-up screen.

Acceptance
- Each page renders with its date and version.
- The footer and sign-up screen link to each page.

Tests
- Link check and a content-present check (no empty page).

Decisions needed
- S15 probes: the list of legal documents and the support channel.

#### T05.15 Localization infrastructure
Milestone M0. Requirements LOC-01, LOC-02, LOC-03, LOC-04. Depends on T02.01, T05.04.

Build
- The Astro loader is wired into the marketing app shell by T05.09. This ticket provides the loader itself and tests it with a minimal Astro page.
- Message files per language and per app or package (JSON), with a key naming rule, type-safe keys, and a loader for React (dashboard) and Astro (marketing and public pages). Email message catalogs for T09.01 use the same format.
- `Intl` helpers: number, currency, date, time, relative time, list, plural, country names (`Intl.DisplayNames`), and `date-fns` for relative dates. No manual formatting.
- Fallback chain: requested language, then the configured fallback, then default. A missing key fails tests and falls back in production with a log.
- A pseudo-locale for testing and a script that finds components with literal strings (ast-grep rule from T01.04 enforces).
- A test that every key exists in each shipped language or has a configured fallback.
- Adding a language needs only configuration and translation files.

Acceptance
- Changing a string in a message file changes it everywhere with no code change.
- Adding a second language by adding a file and a config entry works with no code change.
- Numbers, dates, and plurals format by locale.

Tests
- Tests for fallback, missing keys, plural rules, and the add-a-language scenario.

Decisions needed
- S5-2 translation approach (Q14), S5-3 shipped languages (Q6).

#### T05.16 Language switcher and locale handling
Milestone M3. Requirements LOC-03, LOC-04. Depends on T05.15.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Locale detection order: saved account preference, cookie, `Accept-Language`, default.
- Switcher in the dashboard settings and the marketing footer, persisting to the account or cookie.
- Marketing URL structure per language and `lang`, `dir`, and `hreflang` attributes.
- Creator public pages: a page-level language setting decided in the grilling.
- Right-to-left support only if the grilling includes it.

Acceptance
- Changing language changes the interface and persists after reload.
- The marketing site serves each language at its own URL with correct `hreflang`.

Tests
- Playwright tests for detection, switching, and persistence.

Decisions needed
- S5-3 languages, S5-5 right-to-left, public page language rule.

#### T05.17 Installable web app
Milestone M3. Requirement PLT-01. Depends on T05.04.

Build
- Web app manifest (name and icons from config), maskable icons, theme and background colors, standalone display mode, and iOS meta tags.
- A service worker that caches only the app shell and an offline fallback page. It never caches private data.
- Install prompt guidance for supported browsers and an update flow when a new version ships.

Acceptance
- The dashboard can be added to a phone home screen and opens standalone.
- Offline shows the fallback page and no stale private data.
- A new deploy prompts for an update.

Tests
- A manifest validation test and a service worker test that asserts no API responses are cached.

Decisions needed
- S5 probes: offline behavior and push notifications.

#### T05.18 Accessibility, responsive, and visual quality baseline
Milestone M0 and ongoing. Depends on T05.02, T05.04.

Build
- A dev-only gallery route listing every component and state (the component catalog).
- Playwright and axe tests for every shell screen, auth screen, and settings screen.
- Keyboard tests for navigation, dialogs, menus, and tabs, focus management on route change, skip links, labelled landmarks.
- Responsive checks at 360, 768, and 1280 pixel widths, 200 percent zoom, forced-colors mode, and reduced motion.
- A shared checklist feature tickets must pass before closing a UI ticket.

Acceptance
- Axe reports no serious or critical violations on the covered screens.
- Every interactive element is reachable and usable by keyboard.
- No horizontal scroll at 360 pixels on any covered screen.

Tests
- The suites above run in CI.

Decisions needed
- None.

---

## 11. Spec 6. Page builder and blocks

Milestone M1. Depends on specs 3, 4, and 5. 13 tickets.

What this spec must cover. The page data model, the pages list, the editor (add, reorder, hide, pin, schedule blocks), live preview with undo and redo, every block type except the three that other specs own, the contact form, and the asset (upload) pipeline. Styling is spec 8. Public rendering is spec 7.

What this spec must not cover. Themes, fonts, custom CSS, embeds, and drafts and publishing (spec 8). Public rendering, short links, QR codes, and SEO (spec 7). The newsletter, quiz, and booking blocks themselves (specs 10, 11, 12), though this spec reserves their slots.

Blocked by. S6-1 (page fields, link fields, theming wait for the PRD), S6-2 (empty slots or ship with services).

#### T06.01 Page data model and block schema
Milestone M1. Requirements PGE-02, PGE-10. Depends on T03.01, T02.01.

Build
- Tables: `page` (id, owner user id, title, slug with a unique index on the lower-cased value, status, published version id, language, settings JSON, created and updated times) and `page_version` (id, page id, version number, content JSON, kind draft or published, label, created by, created at).
- Page statuses: draft, published, unpublished, suspended, locked. Allowed transitions are written as a table and enforced in code and by a database check.
- The page content schema in `packages/api-contract` (it is shared by the dashboard, the API, and the edge): `schemaVersion`, ordered `blocks`, theme reference, page settings. Each block has an id, a type, type-specific props, visibility (hidden, pinned, schedule), and style (filled by spec 8).
- Block types registered in a registry: link, social, text, image, divider, video, music, contactForm now; newsletter, quiz, booking, embed, section registered by later tickets.
- Schema migration functions from each `schemaVersion` to the next, with fixtures of old pages.
- Limits read from config: maximum blocks per page, maximum content size.

Acceptance
- A page row cannot exist without an owner and a unique slug.
- Invalid content is rejected by the schema with a field-level error.
- An old-version fixture migrates to the current version and validates.

Tests
- Schema tests for every block type, a migration test per version, and a status transition test.

Decisions needed
- S6-1 the actual page and link fields. Whether a new package is wanted for the schema instead of `api-contract` (ADR).

#### T06.02 Pages list and management
Milestone M1. Requirement PGE-10. Depends on T06.01, T05.04, T04.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Canvas detail pending: the canvas has a richer Pages screen. See candidate ticket C07 in section 28.
- Dashboard Pages screen listing every page of the creator with title, slug, status, last published time, and a view link. The creator can own any number of pages and the plan does not limit them.
- Actions: create (title and slug with live availability), rename title, duplicate (copies content to a new page and a new slug), unpublish and republish, delete (confirmation, soft or hard as decided, slug released as decided).
- Empty state for a creator with no pages and a prompt to create the first.
- The page switcher in the dashboard top bar uses this list.

Acceptance
- A creator can create, duplicate, rename, and delete pages, each with its own slug and settings.
- Deleting a page asks for typed confirmation.
- A duplicate has no short links or analytics from the original.

Tests
- Playwright tests for each action and API tests for ownership.

Decisions needed
- S4 probes on slug release, and soft versus hard delete.

#### T06.03 Editor shell and block management
Milestone M1. Requirements PGE-02, PGE-03. Depends on T06.01, T05.04, T05.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Canvas notes from the page editor screenshot (the canvas screen still governs):
  - Top bar: back to Dashboard, a page switcher showing the page name and address (for example "Meera Iyer [domain]/meera"), a Mobile and Desktop toggle, undo and redo, a publish status ("All changes published"), a Preview button, and the primary "Publish changes" button.
  - A rail of nine tabs: Blocks, Themes, Colours, Fonts, Backdrop, Buttons, Layout, Effects, Advanced. The last eight are the design controls built in spec 8 (T08.12).
  - The Blocks tab lists every block with its title, its type, state tags (pinned, scheduled, hidden), up and down buttons, and a Hide or Show control. Hidden blocks appear dimmed.
  - "Add a block" grid in the screenshot shows Link, Header, Newsletter, Meeting, Video, Social icons, Divider, and Text. The names Newsletter and Meeting are the signup and booking blocks.
  - The center is a phone frame (or desktop frame) preview. The profile (avatar, name, bio, social icons) and every block are selectable on the page.
  - The right panel with nothing selected shows the hint "Tap your profile or any block on the page to change it. Use the tools on the left for things that apply to the whole page." and a summary: page name, address, theme, blocks shown and hidden, and status.
- Editor route layout: a block list on the left, the preview in the center (T06.04), and an inspector on the right (stacked panels on mobile).
- Add-block menu grouped by category (Links, Content, Media, Forms, Growth). A block type appears in the menu only when its owning ticket has registered it.
- Reorder with dnd-kit and a keyboard-only alternative (move up and move down controls announced by screen readers). Hide and show, pin to top (maximum pinned set in config), duplicate, delete with undo.
- Block selection, a common inspector frame (title, visibility, schedule link to T06.10), and a registration API so every block provides its schema, default props, form, and preview.
- Editor top bar: page name, status, save indicator, device toggle, and the Publish control wired by T08.09.
- Page settings panel entry points (SEO is T07.08, design is T08.12).
- Handling of two tabs editing one page (warn and offer to reload).

Acceptance
- A creator can add every available block, reorder it with mouse and keyboard, hide it, pin it, duplicate it, and delete it.
- Unregistered block types never appear.
- The editor works at 360 pixels wide.

Tests
- Playwright tests for add, reorder (mouse and keyboard), hide, pin, delete and undo, plus tests for the registration API.

Decisions needed
- S6 probes: maximum pinned blocks, multi-tab behavior, bulk edit.

#### T06.04 Live preview and undo/redo
Milestone M1. Requirement CUS-09. Depends on T06.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Preview in phone and desktop frames. The recommended approach is an iframe that loads a draft preview route of `apps/marketing`, signed for the creator, so the real renderer (T07.01) is the single source of truth, updated live by `postMessage`.
- Undo and redo over a command history of every edit in the session (blocks, props, order, visibility, settings), with keyboard shortcuts and visible buttons.
- Preview shows blocks as they will look including scheduled and hidden state indicators.
- Edits show in the preview without a full reload.

Acceptance
- Every edit type can be undone and redone in order.
- The preview matches the published rendering (same renderer).
- The preview cannot be loaded by anyone except the owner.

Tests
- Command history property tests (do then undo returns the original) and a Playwright test comparing preview and published output.

Decisions needed
- Preview approach (iframe to the marketing renderer versus a React renderer) is an architecture decision to record in an ADR. Undo depth (S6 probes).

#### T06.05 Link block
Milestone M1. Requirements PGE-02, PGE-04. Depends on T06.03, T07.03, T07.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Block props: title, URL, icon or thumbnail, highlight (an option the style system renders), open in new tab.
- URL rules from the grilling (http and https only, whether mailto and tel are allowed).
- Thumbnail from upload (T06.11) or from the link preview (T07.04); thumbnails are resized by the platform.
- On save, the link gets a short code (T07.03). The inspector shows the short URL, copy button, and the QR download (T07.07).
- Inline status: checking, safe, blocked with the reason (T07.05).
- Renders as a button or card in the public renderer.

Acceptance
- A link can have a title, an icon or thumbnail, and a highlight.
- Pasting a URL fills title and image from the preview.
- A blocked URL cannot be saved as published and explains why.

Tests
- Block schema tests, editor Playwright tests, and renderer snapshot tests.

Decisions needed
- S6 probes: URL schemes, thumbnail crop and aspect ratios.

#### T06.06 Text, divider, image, and social icons blocks
Milestone M1. Requirement PGE-02. Depends on T06.03, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A Header block (a section title such as "Start here") with a heading text and alignment. The page editor canvas shows it.
- Text block: heading level options, paragraph text, alignment, and inline links. Content is sanitized with DOMPurify on save and on render.
- Divider block: a few style variants from the theme.
- Image block: upload (T06.11), required alt text (as decided), optional caption, optional link, cropping or aspect ratio presets.
- Social icons block: a list of networks from a config list (with Phosphor icons), each with a URL or handle and validation per network, order, and icon style.

Acceptance
- Each block validates input and renders on phone and desktop.
- Script tags and unsafe attributes in text are removed.
- An image without alt text follows the decided rule (blocked or warned).

Tests
- Schema and sanitizer tests (including malicious input), and renderer snapshots.

Decisions needed
- S6 probes: alt text required, list of social networks, allowed text formatting.

#### T06.07 Video and music embed blocks
Milestone M1. Requirement PGE-02. Depends on T06.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Allowed providers set in config (for example YouTube, Vimeo, Spotify, Apple Music, SoundCloud). A parser turns a pasted URL into a provider embed URL and rejects others.
- Privacy-friendly rendering: a static poster with a play control that loads the provider frame on click, so no provider script loads by default.
- Responsive aspect ratios, a title for accessibility, and a fallback link if the provider fails.
- No network call to the provider at save time (parse only).

Acceptance
- Valid URLs from allowed providers produce an embed. Other URLs are rejected with a clear message.
- The public page ships no provider JavaScript until the visitor presses play.

Tests
- URL parser tests with many URL shapes per provider, and a renderer test for the click-to-load behavior.

Decisions needed
- S6-1 allowed providers.

#### T06.08 Contact form block
Milestone M3. Requirements PGE-09, PGE-02. Depends on T06.03, T02.06, T09.02.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Block props: title, field labels, button text, success message.
- Public endpoint that accepts name, email, and message, validates lengths, applies the bot protection method and rate limits (PLT-03), and checks for spam by the decided method.
- Sends the message to the creator's verified email through the Messaging service with the sender's address as reply-to, using a transactional template (T09.03).
- Storage of messages only if the grilling decides it. The creator can block a sender if decided.
- Events and an abuse report link.

Acceptance
- A valid submission reaches the creator by email.
- Too many submissions from one source are rate limited.
- A spam submission is rejected or flagged by the decided method.

Tests
- API tests for validation, rate limiting, and spam rejection, and a Playwright test of the form.

Decisions needed
- S6-3 spam check method, plus whether messages are stored (S6 probes).

#### T06.09 Slots for newsletter, quiz, and booking blocks
Milestone M1. Requirement PGE-02. Depends on T06.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Block types `newsletter`, `quiz`, and `booking` in the schema, each with a single reference (form id, quiz id, event type id) and display options.
- Inspector pickers that list the creator's forms, quizzes, or event types, with a "create one" link, and a "not set up" state.
- Publish validation (T06.12) refuses a page that contains an unconfigured slot.
- Renderers come from T10.02, T11.04, and T12.08. Until a renderer is registered the block type is not offered in the add menu.

Acceptance
- A slot block can be configured to reference an existing item once its feature exists.
- An unconfigured slot blocks publishing with a clear message.

Tests
- Schema and publish validation tests.

Decisions needed
- S6-2 whether the slots ship as empty slots or only with their services.

#### T06.10 Block visibility and scheduling
Milestone M1. Requirement PGE-03. Depends on T06.03, T03.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Per-block schedule: start and end, entered in the creator's time zone and stored as absolute instants with the creator's time zone name.
- The block appears and disappears at those instants. Because pages are cached and ship no JavaScript, a scheduled job purges and re-renders the page at each start and end instant (T07.02).
- Editor indicators for scheduled, hidden, and expired blocks.
- Behavior when a schedule overlaps a page-level scheduled publish.

Acceptance
- A block scheduled for a future time is absent before it and present after it, within the time allowed by the decision.
- An end time removes the block and purges the cache.
- Daylight saving changes do not shift the instant.

Tests
- Property tests on time zone conversion and a job test that fires the purge.

Decisions needed
- The requirement says "in the visitor's time zone". Confirm it means one absolute instant shown in the visitor's time zone, not a per-visitor local time (S6 probes). Maximum delay allowed for the purge.

#### T06.11 Asset upload pipeline and media library
Milestone M1. Requirements PGE-04 (thumbnails), CUS-03 and NWS-12 (file rules reuse). Depends on T03.01, T03.05, T02.02.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- `assets` table: id, owner, kind (image, font, file), R2 key, original name, mime type, size, SHA-256, width and height, scan status (pending, clean, infected, failed), created at.
- Upload flow: the dashboard asks the API for a signed upload to Cloudflare R2, uploads directly, then confirms. Allowed types and sizes per kind from config (decide GIF, WebP, AVIF, SVG).
- Image processing with `sharp` in a job: EXIF removal, resize to responsive variants, WebP or AVIF output, thumbnail sizes for links.
- ClamAV run as a separate service: files stay `pending` until scanned. Infected files are deleted and the creator is told. Scan failure handling is decided.
- Serving through Cloudflare with long cache headers and no hotlink abuse.
- Per-creator storage quota and a job that deletes orphaned assets.
- Dashboard Media library: grid with search, usage info (where an asset is used), delete with a warning if in use, and a picker used by blocks.

Acceptance
- An uploaded image is stripped of EXIF, resized, and served from R2.
- A file with the EICAR test signature is rejected.
- A pending asset shows a clear state and cannot be published until clean.
- Deleting an in-use asset warns first.

Tests
- Pipeline tests with sample images, an EICAR test, and quota tests.

Decisions needed
- S6 probes: file types, sizes, quota, scan failure behavior, alt text.

#### T06.12 Block validation and publish checks
Milestone M1. Requirement PGE-02. Depends on T06.01, T06.05 to T06.09.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A single `validatePage(content)` that runs per-block validation, page limits, link rules, and returns a list of blocking errors and warnings with block ids.
- Server-side sanitization applied on every save and on publish, never trusting the client.
- Editor display of issues next to the block, and a summary panel used by Publish (T08.09).
- The list of blocking checks: unsafe or unchecked links, unconfigured slots, missing required fields, assets not clean, schedule conflicts.

Acceptance
- A page with a blocking issue cannot publish, and every issue links to its block.
- Warnings do not block.

Tests
- Table-driven tests for every issue type.

Decisions needed
- What blocks publishing versus only warns (S8 probes).

#### T06.13 Page profile and header
Milestone M1. No requirement ID (taken from the page editor canvas). Depends on T06.01, T06.03, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The page profile at the top of every page: avatar (upload through T06.11, with initials fallback), display name, and a short bio. The profile is selectable on the page canvas and edited in the right panel.
- Social icons shown in the header area (the canvas shows small round icons such as IG, YT, and in). They use the social block data from T06.06.
- Profile fields belong to the page, with a default taken from the creator's account profile. Whether they are per page or per account is decided in the grilling.
- Validation and length limits from config, and sanitization of the bio.
- Rendering in the public page (T07.01) and in the preview.

Acceptance
- A creator can set an avatar, name, and bio, and see them in the preview at once.
- A page without an avatar shows initials.
- The bio cannot contain markup.

Tests
- Schema, sanitizer, and renderer tests.

Decisions needed
- S6-6 whether the profile is per page or per account.

---

## 12. Spec 7. Public pages and links

Milestone M1 to M3. Depends on specs 3 and 6. 11 tickets.

What this spec must cover. Everything a visitor and a crawler see of a creator's page: server rendering, caching, the publish pipeline, short links and click recording, link previews, link safety, the report button, QR codes, SEO, share images, the sitemap, and the pages for unpublished or suspended states.

What this spec must not cover. Editing and styling (specs 6 and 8), and click reports for creators (spec 14).

Blocked by. S7-1 and S7-2 (page view counting, Q13).

#### T07.01 Public page rendering
Milestone M1. Requirement PGE-01. Depends on T06.01, T05.01, T03.07.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Canvas detail pending: a desktop split layout for the public page (section 28.3). Build the single-column layout first, then match the canvas.
- The marketing app skeleton (deployed by T03.07) hosts this route. The full marketing shell arrives with T05.09.
- Astro route `/[slug]` in `apps/marketing` with `prerender = false` (server rendered on Cloudflare Workers). It reads the published version for the slug through a public read-only API and renders every block through a block renderer registry.
- Renderers for the blocks from spec 6 now, and registration points for spec 10, 11, 12 and spec 8 blocks.
- Theme applied through CSS variables from the theme JSON (T08.01).
- Zero client JavaScript by default. A block that needs interactivity declares it and loads only its own small script.
- Response headers: long edge cache TTL, deploy-versioned cache key, `Vary` rules, and security headers with a Content Security Policy for public pages.
- A strict HTML escaping layer for all creator text.

Acceptance
- A published page renders at `/{slug}` and is served from cache on the second request.
- A page with only static blocks ships no JavaScript.
- Creator-supplied text can never inject markup or script.

Tests
- Renderer snapshot tests per block, an XSS test suite, and a check that the output contains no script tag for a static page.

Decisions needed
- S7-1, S7-2 how views are counted. S7 probes: URL rules (trailing slashes, case, www).

#### T07.02 Publish pipeline and cache purge
Milestone M1. Requirements PGE-01, PGE-15, PGE-16. Depends on T06.01, T03.08, T13.01.

Build
- Server operation `publishPage(pageId)` called by T08.09: validates (T06.12), checks the entitlement that a subscription is active (BIL-01), saves the published snapshot, sets `published_version_id`, and sets status to published.
- Side effects as idempotent jobs: ensure short links exist for every link block (T07.03), regenerate the share image (T07.09), update sitemap data (T07.10), purge the page URL at Cloudflare, emit `page_published`.
- Unpublish, suspend, lock, and delete use the same purge path.
- Failure handling: the page state is never half-published; failed side effects retry and alert.

Acceptance
- After publish, the public URL shows the new content within the "at once" time the grilling sets.
- Publishing twice with no change is a no-op.
- A creator without an active subscription cannot publish.

Tests
- Tests for each side effect, idempotency, and a failure-injection test.

Decisions needed
- How fast "at once" must be (S7 probes), what purges on unpublish, suspend, and unsubscribe.

#### T07.03 Short links and redirect
Milestone M1. Requirements PGE-12, PGE-13. Depends on T03.01, T03.03, T14.02.

Build
- Tables: `short_link` (id, owner, page id, block id, code, target URL, status active or disabled, created) and `click_count` (link id, period, count).
- Code generation with `nanoid` (URL-safe, length from config) with collision retry.
- API route `GET /l/{code}` on Fastify: look up the code (with a short Redis cache), check safety status, record the click into the Redis buffer (T14.02) with source info, then respond with a redirect using the status code from the grilling. The response is never cached (`Cache-Control: no-store`).
- Editing a link target updates the same code, and the change takes effect on the next click.
- Behavior for unknown, disabled, deleted, or blocked codes: a clear page or 404 as decided.
- Rate limiting against abuse and bot handling.

Acceptance
- Codes are unique and URL safe.
- A changed target is used by the very next click.
- A redirect response is never cached anywhere.
- Every redirect records exactly one click event.

Tests
- Tests for collision handling, no-store header, edited target, disabled codes, and click recording.

Decisions needed
- Redirect status code, code length, deleted link behavior (S7 probes).

#### T07.04 Link previews
Milestone M1. Requirement PGE-14. Depends on T02.05, T06.11.

Build
- API `links.preview(url)`, rate limited, using `fetchUserUrl` only (HTTPS, private addresses rejected after DNS resolution and on every redirect, at most 3 redirects, response size cap, timeout).
- Parse with `cheerio`: Open Graph title and image, then `<title>`, then favicon.
- Fetch the preview image through the asset pipeline (T06.11) so it is resized and scanned, or skip it as decided.
- Cache results in Redis for a short time and expose a refresh action.
- Failure fallback: the creator keeps typing the title manually.
- Never render fetched HTML in the dashboard.

Acceptance
- Pasting a normal HTTPS link returns a title and image.
- A private address, an `http` URL, or a too-large response is refused with a clear reason.
- A page that blocks the fetch returns a graceful empty result.

Tests
- Tests with a local server for success, redirect chains, private targets, huge bodies, and timeouts.

Decisions needed
- S7 probes: when previews are fetched and refreshed, robots rules, user agent.

#### T07.05 Link safety
Milestone M1. Requirement PGE-07. Depends on T06.05, T03.05.

Build
- A safety service called when a link is saved and by a recheck job: Google Safe Browsing lookup plus open blocklists stored locally (updated by a job), and scheme rules.
- Result states: safe, blocked, unknown (service unavailable). Behavior for unknown is decided.
- Blocked links cannot be published and are not redirected. The creator is told the reason in plain words.
- Recheck job frequency from config. A previously safe link that turns unsafe is disabled and the creator is notified.
- Appeal action that creates an admin queue item (T15.04) for false positives.
- Event for each block.

Acceptance
- A known test unsafe URL is blocked at save and at redirect.
- A link that becomes unsafe after publishing stops redirecting after the next recheck.
- The creator sees why and can appeal.

Tests
- Tests with a Safe Browsing test URL and a blocklist fixture, plus the recheck job.

Decisions needed
- Recheck frequency, handling when the service is down, appeal process (S7 probes).

#### T07.06 Visitor report
Milestone M3. Requirement PGE-07. Depends on T05.08, T02.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A "Report this page" control in the footer of every public page and standalone page, opening a form: reason category (list from config), optional details, optional reporter email.
- Public API endpoint with bot protection and rate limits.
- Table `abuse_reports` (id, page id, reporter contact, category, details, status, outcome, created, resolved) created here. The admin queue is built by T15.04.
- The report control cannot be removed or hidden by creator custom CSS (see T08.07).

Acceptance
- A report appears in the admin queue data with page and category.
- Report spam is rate limited.

Tests
- API tests and a Playwright test of the form.

Decisions needed
- S15 probes: categories, reporter anonymity, report spam protection.

#### T07.07 QR codes
Milestone M1. Requirement PGE-05. Depends on T07.03, T06.05.

Build
- QR generation with `node-qrcode` for the page URL and for each link's short URL, as SVG and PNG, with size and error correction from config.
- The encoded URL can include a source parameter such as `?src=qr` so scans are counted as the QR source (ANL-04).
- Dashboard buttons: download page QR in the page header, download link QR in the link inspector.
- Cached generation and a limit on size options.

Acceptance
- The downloaded QR image opens the right address when scanned.
- A page QR and a link QR are different and correct.

Tests
- Tests that decode generated QR images and compare to the expected URL.

Decisions needed
- S7 probes: format options, color, logo, static versus dynamic.

#### T07.08 SEO settings
Milestone M1. Requirement PGE-08. Depends on T07.01, T06.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Page SEO fields: title, description, social preview image (upload or the auto share image), and a no-index toggle.
- Meta in the public page: title, description, canonical URL, Open Graph, Twitter card, robots (noindex when set), `lang`, and structured data for a person or page.
- Editor panel with a live search result and social card preview.
- Defaults generated from the page content when fields are empty.

Acceptance
- Settings apply to the public page and its preview cards.
- Setting no-index outputs the robots meta and excludes the page from the sitemap.

Tests
- Tests of rendered head tags for each setting.

Decisions needed
- S7 probes: no-index default for new pages, structured data.

#### T07.09 Share images
Milestone M1. Requirement PGE-15. Depends on T07.02, T06.11.

Build
- A job on Render that builds the image at publish: Satori lays out an SVG from a template (page title, avatar, theme colors), resvg renders 1200 by 630 PNG.
- Fonts bundled with the job, including scripts such as Devanagari.
- Stored in R2 at `og/{slug}.png`, served cached, regenerated on each publish.
- Fallbacks when the avatar is missing, the title is long, or rendering fails (the previous image stays).

Acceptance
- A published page has a share image within the job time.
- Republishing regenerates it.
- A page with Devanagari text renders correctly.

Tests
- Image snapshot tests with several titles and scripts.

Decisions needed
- S7 probes: fonts and scripts, size, regeneration limits.

#### T07.10 Sitemap and robots
Milestone M1. Requirement PGE-16. Depends on T07.02.

Build
- Blog entries are added to the sitemap index when T05.13 ships. Until then the index lists the marketing pages that exist.
- Marketing and blog URLs in a build-time sitemap index using `@astrojs/sitemap`.
- A Worker route `/sitemap-creators.xml` listing published, indexable, non-suspended creator pages from the database through the API, paginated at the protocol limit, edge cached, and purged on publish.
- `robots.txt`: allow public pages, disallow the dashboard and API paths, and reference the sitemap index.
- `lastmod` from the publish time.

Acceptance
- A newly published page appears in the creators sitemap after the purge.
- A no-index, unpublished, or suspended page does not appear.

Tests
- Tests for sitemap content for each page status and for pagination.

Decisions needed
- None beyond S7 probes.

#### T07.11 Public page states, compatibility, and speed budget
Milestone M3. Requirements PGE-01. Depends on T07.01, T05.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Responses for unpublished, suspended, locked (subscription lapsed), deleted, and unknown slugs, using the neutral utility template. Status codes decided (404 or 410) and `noindex` for non-public states.
- In-app browser compatibility: Instagram, TikTok, and YouTube in-app browsers (tests by user agent emulation and a manual device checklist).
- Speed budget enforcement: LCP within 2.5 seconds for 75 percent of visits on a mid-range Android phone, the JavaScript budget in config, and a CI check on a sample page.
- Hotlinking protection and abuse limits for preview endpoints.

Acceptance
- Each state returns the intended status and content.
- The sample page meets the speed budget in the CI check.
- Pages work in the three in-app browsers.

Tests
- A Lighthouse CI check, state tests, and the device checklist.

Decisions needed
- S7 probes: how the budget is measured, adult content labels, cookie banner on public pages.

---

## 13. Spec 8. Customization and publishing

Milestone M2. Depends on specs 6 and 7. 12 tickets.

What this spec must cover. Everything about how a page looks and how it goes live: themes, scenes and backgrounds, fonts, layouts, block styling, sections, custom CSS, custom embeds, drafts, publishing, scheduled publishing, version history, contrast checks, and the design panel that holds these controls.

What this spec must not cover. Block content (spec 6) and the public renderer (spec 7), which this spec feeds through the theme.

Blocked by. S5-1 and S8-1 (visual design and theme presets), S8-2 (plan entitlements with one plan).

#### T08.01 Theme model and presets
Milestone M2. Requirement CUS-01. Depends on T06.01, T05.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Theme JSON schema: colors, typography, radius, spacing, button style, shadow style, default layout, background reference (T08.02), surface style (paper or flat).
- A mapping from theme to CSS variables used by the public renderer.
- A set of preset themes with the names and looks from the visual design (S5-1). Selecting a preset sets all values, and the creator can change any value.
- Design panel Themes tab: preset gallery, editable controls, reset to preset, live preview.
- Option to save a custom theme as decided.

Acceptance
- Selecting a preset restyles the preview immediately.
- Every value is editable and the preview updates live.
- Themes validate and are stored in the page content.

Tests
- Schema tests, a theme-to-CSS test, and a Playwright test of changing presets.

Decisions needed
- S5-1, S8-1 what presets exist and what they look like.

#### T08.02 Scenes and backgrounds
Milestone M2. Requirement CUS-02. Depends on T08.01, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Background types: solid color, gradient (type, stops, angle), image (upload, position, size, overlay, blur), and scenes (as defined by the visual design).
- Light and dark settings: follows the visitor's system setting, fixed light, or fixed dark.
- Time-based scenes that follow the visitor's local time or are locked. Implementation must keep pages cacheable. Use CSS `prefers-color-scheme` where possible and a tiny script only if needed.
- Background images pass the asset pipeline and are sized responsively.

Acceptance
- Each background type renders on phone and desktop.
- A locked scene never changes. A time-based scene changes with the visitor's time as defined.
- Page speed budget still passes with a background image.

Tests
- Renderer tests per type and a Lighthouse check with an image background.

Decisions needed
- S8 probes: scene assets and licensing, how time-based scenes work without breaking the cache.

#### T08.03 Fonts
Milestone M2. Requirement CUS-03. Depends on T08.01, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A font library in config (font names, licenses, scripts covered including Indic scripts), self-hosted as subsetted woff2 files. No requests to third-party font hosts.
- Font loading with `font-display` and preload of the primary font, with fallback stacks.
- Uploaded fonts (plan entitlement): file check (format, size, magic bytes), conversion to woff2, license acknowledgement, scan, and storage as assets of kind font.
- Font pairing controls for headings and body.

Acceptance
- A page loads only its own fonts and no third-party font host.
- An invalid or oversized font file is rejected.
- Uploaded fonts load fast and respect the entitlement.

Tests
- Tests for the file check and a network test that no third-party font request occurs.

Decisions needed
- S8 probes: which fonts and licenses, upload formats, loading strategy.

#### T08.04 Layouts
Milestone M2. Requirement CUS-04. Depends on T08.01, T07.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Layouts for a group of blocks or links: list, grid (column counts), carousel (CSS scroll snap, no JavaScript, keyboard and touch accessible), cards, and a full-width banner.
- Layout selection per block group and as a theme default.
- Responsive behavior on phone and desktop.

Acceptance
- Each layout adapts to phone and desktop without horizontal scroll of the page.
- The carousel works by keyboard and screen reader.

Tests
- Renderer snapshots at three widths and an axe test on the carousel.

Decisions needed
- None beyond S8 probes.

#### T08.05 Block styling and flat look
Milestone M2. Requirements CUS-05, CUS-12. Depends on T08.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Block style schema: color, border, corner radius, shadow, spacing, and animation (entrance and hover), with inherited defaults from the theme.
- Style inspector UI in the editor.
- All animation respects `prefers-reduced-motion`.
- The flat look option: the same theme renders with flat surfaces and a plain border instead of paper, tape, and hard-shadow styling.

Acceptance
- Style changes apply to a single block or its type and update the preview live.
- With reduced motion on, animations do not play.
- The flat switch changes the surface style without changing colors.

Tests
- Tests for style resolution (block over theme) and a reduced motion test.

Decisions needed
- S5-1 definition of the paper style, and whether flat is the default (S8 probes).

#### T08.06 Sections
Milestone M2. Requirement CUS-06. Depends on T08.04, T06.09.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A section container block that groups blocks: hero, links, newsletter, quiz, FAQ, booking, and text.
- FAQ section using native `details` and `summary` elements so it needs no JavaScript.
- Section anchors and an optional in-page navigation bar as decided.
- Ordering and visibility for sections, and performance for long pages.

Acceptance
- A page made of sections reads as a small website and passes the speed budget.
- Each section type renders correctly and is reorderable.

Tests
- Renderer tests and a long-page performance test.

Decisions needed
- S8 probes: navigation anchors and SEO effect.

#### T08.07 Custom CSS
Milestone M2. Requirement CUS-07. Depends on T08.01, T07.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A CSS editor in the design panel (entitlement gated) with validation and a length limit.
- Server-side CSS parsing and scoping: every selector is prefixed with the page scope, and these are rejected: `@import`, external `url()`, `expression`, `behavior`, and rules that target elements outside the page container.
- Protected elements: custom CSS cannot hide or move the report control, the legal footer, or unsubscribe and consent text.
- Custom CSS loads only on the public page and never in the dashboard. The editor preview runs in the isolated iframe.
- A way for an admin to disable one creator's CSS (T15.03).

Acceptance
- CSS cannot change anything outside the creator's page or the dashboard.
- A rule that tries to hide the report control is neutralized.
- Invalid CSS shows a clear error and is not saved.

Tests
- A hostile CSS test suite (selectors escaping scope, imports, fixed overlays) and a Playwright check of the isolation.

Decisions needed
- S8 probes: sandbox method, banned features, admin review.

#### T08.08 Custom embed block
Milestone M2. Requirement CUS-08. Depends on T06.03, T07.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A block that takes custom HTML or script and runs it in a sandboxed frame (`sandbox` attribute without `allow-same-origin`, served from a separate origin or `srcdoc` with an opaque origin), with a Content Security Policy.
- Height resizing through a validated `postMessage` channel.
- Entitlement gating, size limits, and a warning shown to the creator about third-party code.
- Embedded code cannot read the page, cookies, or the creator's session.
- Admin ability to disable an embed.

Acceptance
- Script in the embed cannot access the parent document or any cookie.
- The embed renders and resizes in the public page.

Tests
- A hostile embed test that tries to read `parent`, cookies, and local storage and must fail.

Decisions needed
- S8 probes: allowed domains, iframe attributes, behavior when an embed breaks.

#### T08.09 Drafts and Publish
Milestone M2. Requirement CUS-10. Depends on T06.03, T06.12, T07.02, T03.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Draft storage in three tiers: browser `localStorage` on every change, Upstash Redis sync every 10 minutes, Postgres only when the creator presses Publish. When the editor opens, the newer draft wins. If both changed, the local draft wins and a clear warning appears.
- Draft API endpoints (read, write, discard) with ownership checks and size limits.
- Publish flow: run page validation, show blocking issues and warnings (including contrast warnings from T08.11), call the publish pipeline (T07.02), show progress and result, and link to the live page.
- Editing never changes the live page, only Publish does.
- Unsaved edits survive a browser reload. A save indicator shows state. A discard draft action reverts to the published version.

Acceptance
- Closing and reopening the browser restores unsaved edits.
- The live page is unchanged until Publish.
- Publish saves the full state and clears the cached copy.

Tests
- Playwright tests for reload recovery, conflict handling, and publish, plus tests for the sync job.

Decisions needed
- S8 probes: what blocks publishing, behavior when Redis is unavailable.

#### T08.10 Scheduled publishing and version history
Milestone M2. Requirement CUS-10. Depends on T08.09, T03.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Schedule a publish at a time in the creator's time zone through an Inngest job. If the job is missed it runs when the system recovers, and the creator is told.
- Version history: a list of published versions with time, author, and a label. Preview any version. Restore recreates the page exactly as it was.
- Retention of versions by the plan's version history length entitlement.
- Restore does not change short links or analytics.

Acceptance
- A scheduled publish happens at the set time and survives an API restart.
- Restoring a version recreates the page exactly.
- Versions beyond the entitlement are removed as defined.

Tests
- Job tests for scheduling, missed run recovery, and restore equality.

Decisions needed
- S8 probes: how many versions are kept, whether restore goes to draft or publishes directly, diff view.

#### T08.11 Contrast and accessibility checks in the editor
Milestone M2. Requirement CUS-11. Depends on T08.01, T06.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A WCAG contrast function in a shared package (no Node modules) used by the editor and by tests.
- Contrast checks for every text and surface pair, including text over gradients and images (sampled), with a warning under 4.5 to 1.
- Warnings appear inline in the editor and in the Publish summary.
- Additional checks: missing image alt text, very small text.

Acceptance
- A pair under 4.5 to 1 shows a warning and shows the ratio.
- A passing pair shows no warning.

Tests
- Property tests on the contrast function against known values.

Decisions needed
- S8 probes: whether warnings block publishing, handling of text on images.

#### T08.12 Design panel assembly and plan states
Milestone M2. Requirements CUS-01 to CUS-08. Depends on T08.01 to T08.08, T05.03, T13.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The page editor rail has nine tabs (see T06.03). The design tabs map to tickets like this: Themes (T08.01), Colours (T08.01 editable colours), Fonts (T08.03), Backdrop (T08.02), Buttons (T08.05 button and block styling), Layout (T08.04 and T08.06), Effects (T08.05 animations), and Advanced (T08.07 custom CSS, T08.08 embeds, and other page settings decided in the grilling). The controls inside each tab come from the canvas screens.
- A single Design area in the editor that organizes Themes, Backgrounds, Fonts, Layouts, Styling, Custom CSS, and Embeds into tabs or sections with search.
- Locked states for features the plan does not include (uploaded fonts, custom CSS, embeds, version history length) using the plan-locked pattern from T05.03.
- Mobile layout for the panel, reset controls, and consistent live preview behavior.

Acceptance
- Every design control is reachable from the Design area.
- A locked feature explains what is locked and how to unlock it.

Tests
- Playwright tests across tabs and for each locked state.

Decisions needed
- S8-2 whether the entitlement check stays now.

---

## 14. Spec 9. Messaging and email infrastructure

Milestone M3. Depends on specs 3 and 4. 7 tickets.

What this spec must cover. The only way email leaves the platform: the email package and templates, the Messaging service that applies consent and suppression rules, every transactional email the product sends, sender authentication, provider events, the unsubscribe system, and the creator's legal contact details. It does not build the newsletter editor or broadcasts (spec 10).

What this spec must not cover. Newsletter content, subscribers, or sending an issue (spec 10).

Blocked by. S9-1 (when SES arrives), S9-2 (sending domain model), S9-3 (provider approval), S9-4 (postal details and countries).

#### T09.01 Email package and template system
Milestone M3. Requirement MSG-02. Depends on T02.01, T05.15.

Build
- `packages/email`: a Brevo client (the official SDK or a thin client over `safeFetch`, as decided) behind a provider interface so Amazon SES can be added without changing callers.
- React Email templates with a shared layout: header, body slot, footer with unsubscribe slot and the creator postal details slot (T09.07), and the platform footer.
- Message catalogs per language using the same format as T05.15, with fallback.
- Plain-text version generated for every template, a local preview script, and size limits.
- Link handling: the click tracking approach for marketing messages (a redirect through our domain) decided in the grilling.
- Dark mode friendly styling and images hosted from our asset domain.

Acceptance
- Every template renders to HTML and plain text in each shipped language.
- No template contains hard-coded text.
- The provider interface can be implemented twice (Brevo and a test provider) with the same tests.

Tests
- Render tests for every template and language, and contract tests for the provider interface.

Decisions needed
- S9 probes: link tracking domain, template size, client rendering tests.

#### T09.02 Messaging service
Milestone M3. Requirement MSG-01. Depends on T09.01, T03.05, T03.01.

Build
- A single `sendMessage` entry point with a kind (transactional or marketing), recipient, template, data, creator, and an idempotency key.
- Checks in order: suppression list, consent (marketing requires an active subscriber with consent), sending limits (T10.12), creator paused status, monthly email entitlement, and quiet hours for automated sends (hours and time zone rule from config).
- A `messages` table: id, kind, template, creator, recipient, status (queued, sent, delivered, bounced, complained, failed, suppressed), provider message id, timestamps, error.
- Delivery through a background job with retry policy and a dead-letter state. Behavior at the provider daily cap (queue or reject) as decided.
- An ast-grep rule and a test that fail if any code sends email another way.
- Emits events for sent and failed messages.

Acceptance
- A message to a suppressed address is never sent and is recorded as suppressed.
- A marketing message without consent is refused.
- Sending the same idempotency key twice sends once.
- No file outside this package calls the provider.

Tests
- Table-driven tests for every check, idempotency tests, and a repository-wide test for the single send path.

Decisions needed
- S9 probes: quiet hours, retry policy, provider outage fallback, retention of message records.

#### T09.03 Transactional email set
Milestone M3. Requirement MSG-02. Depends on T09.01, T09.02.

Build
- Every transactional template, with subject and body from catalogs: verify email, reset password, password changed, email changed, new sign-in alert, subscription confirmation request (double opt-in), subscriber welcome (the creator-edited text is T10.05), contact form message to creator, new subscriber notice to creator, booking confirmation, booking notice to creator, booking reminder, booking cancelled, booking rescheduled, data export ready, account deletion confirmation, sending paused notice, sending resumed notice, link flagged notice, report outcome notice, billing notices (payment failed, subscription started, subscription cancelled, grace period warning, plan locked, restored).
- A table of every template with its trigger, recipient, language, and owning ticket, kept in `packages/email/GLOSSARY.md`.
- The copy for every email written and reviewed in the grilling.

Acceptance
- Each template exists, renders, and is referenced by exactly one trigger ticket.
- Each email contains what the law and the creator rules require (unsubscribe and address on marketing, none on transactional).

Tests
- A test that lists the template table and checks each template renders with sample data.

Decisions needed
- S9 probes: the final list, the wording, who writes the copy, languages.

#### T09.04 Sender domain authentication and deliverability
Milestone M3. Requirement MSG-03. Depends on T03.07.

Build
- DNS records at Cloudflare for the sender domain: SPF, DKIM (provider keys), DMARC (start at `p=none` with reporting, then tighten), and a return-path domain.
- A verification script that checks the records and reports each result.
- Test messages to seed inboxes and a header checker confirming SPF, DKIM, and DMARC pass.
- Sender identity rules (from name and address format, reply-to) from config.
- Warm-up plan and deliverability monitoring: bounce and complaint rates shown on an admin view (T15.02).
- The checklist for adding Amazon SES later.

Acceptance
- Test messages pass SPF, DKIM, and DMARC.
- The DMARC reporting address receives reports.

Tests
- The DNS verification script runs in the pre-launch checklist and in a scheduled monitor.

Decisions needed
- S9-1 SES timing, S9-2 sender identity and creator-domain sending.

#### T09.05 Provider events and suppression
Milestone M3. Requirements MSG-04, NWS-08. Depends on T03.04, T09.02.

Build
- Brevo webhook handler registered with the webhook framework: delivered, hard bounce, soft bounce, complaint, provider unsubscribe, and optional open and click events.
- Tables `email_events` (message id, type, raw reference, occurred at) and `suppressions` (email hash, scope, reason, created).
- Processing once and in a safe order: an older event never overwrites a newer state.
- Hard bounce and complaint add to suppression. Soft bounces follow the threshold rule from config.
- Update the message record and the subscriber status (bounced, complained).
- Map provider bounce codes to plain-language reasons (used by T10.13).
- Emit `email_delivered`, `email_bounced`, `email_complained`.

Acceptance
- A hard bounce suppresses the address and it is never sent to again.
- Replaying an event changes nothing.
- Out-of-order events produce the correct final state.

Tests
- Event fixtures for each type, replay, and ordering tests.

Decisions needed
- S9 probes: suppression scope (per creator or global), who can remove a suppression, soft bounce thresholds.

#### T09.06 Unsubscribe system
Milestone M3. Requirement NWS-07. Depends on T02.04, T09.05, T05.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A signed unsubscribe token per subscriber and creator.
- Message headers `List-Unsubscribe` and `List-Unsubscribe-Post` for one-click unsubscribe.
- A POST endpoint for one-click, and a public page `/unsubscribe/{token}` with the behavior from the grilling (immediate or confirm page), optional reason, and a resubscribe option as decided.
- Effect is immediate: status set to unsubscribed and the address suppressed for that creator. The creator cannot reverse it.
- Footer link in every marketing message. Emit `unsubscribed`.

Acceptance
- A click on one-click unsubscribe from a mail client unsubscribes without a page.
- Unsubscribing takes effect at once and the next send skips the subscriber.
- A creator cannot resubscribe someone who unsubscribed.

Tests
- Tests for the token, header presence, one-click POST, and the creator-cannot-reverse rule.

Decisions needed
- S10 probes: one click versus confirm page, global versus per creator, feedback reasons.

#### T09.07 Creator postal and contact details
Milestone M3. Requirement MSG-05. Depends on T05.06, T09.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Settings form: legal or business name, postal address, contact email, country. Validation by country format where practical.
- The details are stored per creator and rendered in the footer of every marketing message.
- A gate: a creator cannot send a marketing message until the details exist (used by T10.07).
- A list of countries and rules from config that decide what is required.

Acceptance
- A marketing message shows the creator's details in the footer.
- A creator without details is blocked from sending with a clear message.

Tests
- Tests for validation, the send gate, and footer rendering.

Decisions needed
- S9-4 who supplies details, which countries' rules apply (Q5).

---

## 15. Spec 10. Newsletter

Milestone M3 and M4. Depends on specs 6 and 9. 27 tickets.

What this spec must cover. Everything about subscribers and issues: the data model, signup forms and pages, double opt-in, the subscriber list and profile, the welcome email, an advanced block-based issue editor (a full-screen editor with Content, Layouts, Design, Send, and Checks tabs, inline editing, a format toolbar, 12 block types, personalization, and pre-send checks), broadcasts and scheduling, segments, statistics, CSV import and export, lead magnets, sending limits and automatic pausing, and failed sends. The archive and custom sending domain are stretch.

What this spec must not cover. The email delivery pipeline and unsubscribe (spec 9).

Blocked by. S10-1 to S10-6.

#### T10.01 Subscriber data model
Milestone M3. Requirements NWS-02, NWS-03. Depends on T03.01.

Build
- Tables: `subscribers` (id, owner, email, name, status, source, language, signup time, confirmed time, status times), `subscriber_tags` (owner tags and links), `consents` (subscriber, wording text and version, time, source form and page URL, proof data per decision, kind), `signup_forms` (owner, page, fields, consent text, double opt-in flag, tags to apply, lead magnet reference, success message, redirect).
- Statuses: pending, active, unsubscribed, bounced, complained, with an allowed transition table enforced in code and a database check.
- Unique (owner, normalized email). Email normalization and validation.
- Entitlement check on the number of subscribers per plan (behavior at the limit from the grilling).
- Indexes for list, filter, and segment queries.

Acceptance
- Duplicate emails per creator are impossible.
- An invalid status transition is rejected.
- Every active subscriber has at least one consent record.

Tests
- Constraint tests, transition tests, and a test that active without consent is impossible.

Decisions needed
- S10 probes: transitions, resubscribe, per-page or per-creator lists, proof data kept.

#### T10.02 Signup block, signup page, and form settings
Milestone M3. Requirement NWS-01. Depends on T10.01, T06.09, T05.08, T02.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Dashboard form settings screen: labels, optional name field, button text, success message, consent wording (default text from catalog, editable), double opt-in switch, tags to apply, lead magnet attachment, redirect after signup.
- Block renderer for the page and a standalone signup page `/{slug}/subscribe`.
- Public `subscribe` API with bot protection and rate limits. Duplicate sign-up responds without revealing whether an address is subscribed. Disposable email handling as decided.
- Consent wording shows next to the form and is stored with the signup.
- Emit `signup_started`.

Acceptance
- A visitor can sign up from the block and from the standalone page.
- The stored consent text matches what was shown.
- Spam submissions are limited.

Tests
- Playwright tests for both entry points and API tests for duplicates and rate limits.

Decisions needed
- S10 probes: fields, spam protection, disposable email, consent wording.

#### T10.03 Double opt-in and confirmation
Milestone M3. Requirement NWS-02. Depends on T10.02, T09.03, T09.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A sign-up creates a `pending` subscriber and sends the confirmation email with a signed expiring token.
- Confirmation page `/confirm/{token}` sets the subscriber to active, records the confirmation time, applies tags, and triggers the welcome email (T10.05) and lead magnet (T10.11).
- Resend limits and a cooldown, expiry handling with a clear page, and a job that removes never-confirmed addresses after the configured time.
- When double opt-in is off (allowed by country rules), the subscriber is active immediately. The default comes from config.
- Handle already active, unsubscribed, and suppressed addresses correctly.
- Emit `subscriber_pending` and `subscriber_confirmed`.

Acceptance
- A subscriber is active only after confirming unless double opt-in is off.
- An expired link shows a clear page and offers a resend.
- A suppressed address is not re-added by signing up again.

Tests
- Flow tests for confirm, expire, resend, and off mode.

Decisions needed
- S10-3 default per country, cleanup timing (S10 probes).

#### T10.04 Subscribers screen and profile
Milestone M3. Requirements NWS-03, BKG-11 (view). Depends on T10.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Audience screen: table with search, filters (status, tag, source, date), sorting, pagination, and a subscriber count against the plan limit.
- Bulk actions: add or remove a tag, delete, and export the selection.
- Subscriber profile: details, status and status history, consent records, tags, quiz outcome, bookings, and recent email events.
- Tag management: create, rename, delete, limits.
- Manual add with consent confirmation, and manual status change rules, as decided.
- Empty state and a prompt to create a signup form.

Acceptance
- A creator can find any subscriber by email or name and filter by status and tag.
- The profile shows tags, source, consent, quiz outcome, and bookings.
- The creator cannot reactivate someone who unsubscribed.

Tests
- Playwright tests for search, filters, bulk tags, and the profile.

Decisions needed
- S10-6 whether the single profile view is in scope, manual add rules.

#### T10.05 Welcome email
Milestone M3. Requirement NWS-04. Depends on T10.03, T09.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A welcome email editor in the form settings: subject and body with variables (name, creator name, lead magnet link, booking link), default text per language from catalogs, live preview, and test send.
- Sending after confirmation, once per subscriber, guarded by an idempotency key.
- Emit `welcome_sent`.

Acceptance
- The creator edits the text and the next confirmed subscriber receives it.
- A subscriber receives the welcome only once even if confirmation runs twice.

Tests
- Tests for idempotency and variable substitution.

Decisions needed
- Whether a creator can turn the welcome email off (S10 probes).

#### T10.06 Newsletter settings, issues data model, and issues list
Milestone M4. Requirement NWS-05. Depends on T10.01, T09.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Newsletter settings: newsletter name (for example "Friday Focus"), default from name, default reply-to, sender avatar (initials fallback), and default audience. Whether a creator can have more than one newsletter is decided in the grilling. The first version assumes one.
- Table `issues`: owner, newsletter, issue number (sequential per newsletter, shown as "Issue 47"), internal name, subject, preheader, from name, reply-to, content JSON (the block model from T10.17), layout and design settings (T10.22, T10.23), audience reference, status (draft, scheduled, sending, sent, failed), scheduled time, sent time, and created and updated times.
- Issues list screen: issue number, subject, audience, status, date, and basic stats for sent issues. Filters by status and search. New issue, duplicate, and delete (drafts only, with confirmation).
- Opening an issue goes to the full-screen editor built in T10.16 to T10.27.
- Empty state with a prompt to write the first issue.

Acceptance
- Issue numbers are sequential per newsletter and never reused.
- A sent issue cannot be edited, only duplicated.
- The list shows each issue's status and audience.

Tests
- Tests for numbering, status transitions, duplicate, and delete rules.

Decisions needed
- S10-7 whether a creator can have several newsletters. S10 probes: issue naming and deletion rules.

#### T10.07 Broadcasts and scheduling
Milestone M4. Requirement NWS-06. Depends on T10.06, T10.08, T10.17, T09.02, T09.07, T03.05.

Build
- Send API: accepts the audience (everyone, a tag, or a segment), then send now or schedule in the creator's time zone. It runs the pre-send checks from T10.25 on the server before it accepts, and refuses when a blocking check fails. The screens are the Send tab (T10.24) and the Checks tab (T10.25).
- Recipients are fixed at the decided moment. Fan out in batches through background jobs with throttling to provider limits. One `issue_sends` row per recipient (status queued, sent, delivered, failed, skipped with reason), unique per issue and subscriber so nobody gets a duplicate.
- Every message goes through the Messaging service. Each recipient's email is rendered with the renderer from T10.17 and the personalization tokens from T10.21 resolved for that recipient.
- Scheduled sends survive restarts. Cancel a scheduled send, and the edit-after-schedule rule from the grilling.
- Partial failure handling and retries. Completion state and `issue_sent` event.

Acceptance
- An issue reaches exactly the selected audience once each.
- A scheduled send fires at the creator's local time and survives an API restart.
- Unsubscribed and suppressed addresses are skipped and recorded.

Tests
- Tests for audience resolution, duplicate prevention, restart recovery, and throttling.

Decisions needed
- S10 probes: when recipients are fixed, edit or cancel after scheduling, send speed.

#### T10.08 Segments
Milestone M4. Requirement NWS-10. Depends on T10.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The quiz outcome rule is enabled when T11.05 ships. Until then the builder offers only tag, source, and signup date rules.
- Segment builder screen: rules by tag, source, signup date range, and quiz outcome, combined with AND and OR as decided, with a live count.
- Saved segments with names, usable as the audience for an issue.
- An evaluation query with proper indexes and a maximum number of segments.

Acceptance
- A segment's count matches the list of subscribers it returns.
- A segment can be chosen as an issue audience.

Tests
- Query tests for every rule and combination.

Decisions needed
- S10 probes: AND and OR, live versus snapshot, size preview.

#### T10.09 Issue statistics
Milestone M4. Requirement NWS-09. Depends on T10.07, T09.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Per-issue screen with delivered, bounced, unsubscribed, and link clicks per link. Clear definitions of each number and the delay in data.
- Optional open tracking, off by default, with a visible statement of its privacy effect and its reliability limits.
- Click tracking through a redirect on our domain, recorded as events (`email_clicked`).
- A chart with a table alternative.

Acceptance
- Numbers match the underlying events.
- Open tracking is off by default and says what it does when enabled.

Tests
- Tests that seed events and assert the totals.

Decisions needed
- S10 probes: click tracking default and consent, definitions.

#### T10.10 CSV import and export
Milestone M4. Requirement NWS-11. Depends on T10.04, T03.05, T09.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Import wizard: upload, map columns (email, name, tags), the creator confirms consent for the list with stored wording, validation, then a background import.
- Rejects invalid and suppressed addresses and duplicates, and provides a downloadable report of rejected rows. Size and row limits from config. Imported status (pending or active) as decided.
- Abuse controls from the grilling (for example an approval before the first send to imported subscribers).
- Export: all or filtered subscribers to CSV, with the consent proof included as decided, delivered as a download or an emailed link for large lists.

Acceptance
- A CSV with valid, invalid, duplicate, and suppressed rows imports only the valid ones and reports the rest.
- Import cannot proceed without the consent confirmation.
- An export contains the selected subscribers with the same fields as the screen.

Tests
- Tests with fixture CSVs for each case.

Decisions needed
- S10 probes: size limits, consent proof, purchased list abuse, delivery of exports.

#### T10.11 Lead magnets
Milestone M4. Requirement NWS-12. Depends on T10.03, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Attach a file to a signup form (asset kind file, allowed types, malware scanned).
- After confirmation, send an email with an expiring download link.
- Download page `/download/{token}` with signed token, expiry, and a download limit.
- Replace a file, handle scan failure, and show status in the form settings.

Acceptance
- A subscriber receives the link after confirmation and can download once or as allowed.
- A link expires. An infected or unscanned file is never delivered.

Tests
- Tests for expiry, limits, and a scan-failure case.

Decisions needed
- S10 probes: file types, size, link expiry, download limit.

#### T10.12 Sending limits and automatic pausing
Milestone M4. Requirement NWS-15. Depends on T09.02, T10.07, T03.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Limits for new accounts from config (per day and per issue), and the rules by which limits rise.
- A job that computes bounce and complaint rates per creator over the configured window and pauses sending when thresholds pass.
- A paused creator is told why by email and a dashboard banner, and can appeal. The appeal creates an admin queue item (T15.04). Admin unpause (T15.03).
- Emit events for pause and unpause.

Acceptance
- A new creator cannot exceed the new-account limit.
- A creator over the threshold is paused automatically and cannot send until cleared.
- The creator sees the reason and the appeal option.

Tests
- Tests for limit enforcement and threshold computation using seeded events.

Decisions needed
- S10-2 limit numbers and thresholds, appeal process.

#### T10.13 Failed sends and bounce reasons
Milestone M4. Requirement ADM-05. Depends on T09.05, T10.07.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Screen listing failed, bounced, complained, and suppressed sends per issue and overall, with plain-language reasons mapped from provider codes, filters, and per-subscriber detail.
- Link from issue statistics and from the subscriber profile.
- Suggested next steps for common reasons.

Acceptance
- Every failed send shows a reason in plain language and the date.
- The creator can filter by reason.

Tests
- Tests that map each provider code to a reason and check no code is unmapped.

Decisions needed
- S10 probes: the mapping table wording.

#### T10.14 Stretch: public newsletter archive
Milestone M4 (stretch). Requirement NWS-13. Depends on T10.07, T07.10.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Public archive page `/{slug}/newsletter` and issue pages for sent issues, with a toggle per issue and a creator setting to hide the archive.
- Sanitized content, SEO tags, and sitemap inclusion unless hidden.

Acceptance
- A sent issue appears in the archive and is crawlable unless hidden.

Tests
- Rendering and sitemap tests.

Decisions needed
- S10-4 whether the archive is in phase one, moderation.

#### T10.15 Stretch: custom sending domain
Milestone M4 (stretch). Requirement NWS-14. Depends on T09.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A creator enters a domain, the system shows the SPF and DKIM records to add and the verification status (polling job with the provider API), and sending uses the domain once verified. Fallback to the platform domain if verification fails or is removed.

Acceptance
- The creator sees the required records and status, and sends from the domain after verification.

Tests
- Tests with provider API responses for each verification state.

Decisions needed
- S10-1 whether it is in phase one (Q3).

#### T10.16 Issue editor shell
Milestone M4. Requirement NWS-05. Depends on T10.06, T05.02, T05.03.

This ticket and T10.17 to T10.27 build one advanced, full-screen issue editor. The layout below is taken from the canvas screenshot.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A full-screen editor route that replaces the dashboard shell (no sidebar), with five areas.
- Top bar: a back link to Newsletter, the issue title block (issue number such as "Issue 47", newsletter name, and audience summary such as "Friday Focus, All 4,860"), a Desktop and Mobile toggle, undo and redo buttons, the autosave status ("Draft saved"), a Send test button, and the primary action button whose label changes with state ("Schedule for Friday 6:00 pm", "Send now", "Update schedule", "Fix checks first").
- A narrow vertical rail of five tabs on the left: Content, Layouts, Design, Send, and Checks. A badge on Checks shows how many items need fixing.
- Left panel that shows the active tab's content.
- Center canvas showing the email preview (T10.19).
- Right panel that shows either the summary (nothing selected) or the settings of the selected block (T10.20).
- Layout behavior at small widths: the rail becomes a bottom bar and the panels become sheets. The canvas stays usable on a tablet.
- Keyboard shortcuts for undo, redo, delete, duplicate, move up and down, and switching tabs, listed in a shortcut help dialog.
- Leave guard when saving fails.

Acceptance
- Opening an issue shows the editor with all five tabs and the issue's current state.
- The primary button reflects the schedule and the checks state.
- Every control is reachable by keyboard.

Tests
- Playwright tests for tab switching, the top bar states, and keyboard shortcuts.

Decisions needed
- S10-8 the exact behavior of the primary button in each state.

#### T10.17 Email block model and renderer
Milestone M4. Requirement NWS-05. Depends on T09.01, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The issue content schema (Zod) in `packages/email`: an ordered list of blocks with ids, and a block type for each of the 12 blocks shown on the canvas:
  - Heading: text and level.
  - Text: rich inline text (bold, italic, underline, links, personalization tokens).
  - Image: asset, alt text, caption, optional link, width.
  - Button: label, URL, style, alignment, width.
  - Divider: style and spacing.
  - Spacer: height.
  - Quote: text and optional attribution, with an accent bar.
  - List: ordered or unordered items.
  - Image + text: an image beside text, with the image on the left or right.
  - Social: networks and links.
  - Video: a thumbnail image with a play button that links to the video URL (email cannot embed video).
  - Signature: name, optional handwriting or image, and role.
- One email-safe renderer built with React Email: table-based HTML, inlined CSS, Outlook-safe patterns, dark mode friendly colors, responsive for mobile, and a generated plain-text version. The same renderer is used by the editor preview, test sends, and real sends.
- Limits from config: maximum blocks, maximum size, and a warning above the size at which Gmail clips a message.
- The editor architecture is recorded in an ADR: each text-capable block uses its own Tiptap instance, and the issue is our own block model, not one Tiptap document.

Acceptance
- Every block type renders the same in the editor preview and in the sent email.
- A schema-invalid issue cannot be saved.
- The plain-text version contains all text and link URLs.

Tests
- Snapshot tests per block type, schema tests, and HTML validity checks.

Decisions needed
- S10-9 the exact fields of each block.

#### T10.18 Content tab: add a block and the outline
Milestone M4. Requirement NWS-05. Depends on T10.16, T10.17.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- "Add a block" grid showing the 12 block types with icons: Heading, Text, Image, Button, Divider, Spacer, Quote, List, Image + text, Social, Video, Signature. Clicking a tile adds the block after the selected block (or at the end). Dragging a tile into the canvas adds it at the drop position.
- "In this email" outline listing every block in order, each row showing the first words of the block and its type label, with up and down buttons to move it. Clicking a row selects the block and scrolls the canvas to it. Rows also support drag to reorder.
- Block actions from the outline and the toolbar: duplicate, delete, move.
- Empty state, and sensible default content for each newly added block.
- All actions are keyboard accessible and announced to screen readers.

Acceptance
- Each of the 12 blocks can be added and appears in the outline and the canvas.
- Reordering in the outline changes the canvas immediately and is undoable.

Tests
- Playwright tests for adding each block, moving, and keyboard-only operation.

Decisions needed
- None beyond S10-9.

#### T10.19 Canvas, inline editing, and format toolbar
Milestone M4. Requirement NWS-05. Depends on T10.16, T10.17.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A canvas showing the email inside a mail-client style frame, scrolling inside the editor. The frame shows the sender avatar and name, the subject, and the preview text exactly as an inbox would, with a hint when the preview text is empty.
- Click a block in the canvas to select it. A selected block shows a highlight. Text blocks edit inline with Tiptap.
- A format toolbar above the canvas with two rows. Row one: Bold, Italic, Underline, Left, Centre, Right, smaller text (A-), larger text (A+), Add name (inserts a personalization token), and Up and Down (move the block). Row two: Copy (duplicate the block), Delete, and the "Showing:" chip from T10.21. The toolbar formats the selected block, and controls that do not apply to the selected block are disabled.
- Link editing for selected text, and image replacement from the block.
- A Desktop and Mobile preview width, switched from the top bar.
- Selecting nothing shows the summary in the right panel.

Acceptance
- A creator edits text directly on the canvas and the formatting applies.
- The toolbar acts on the selected block, and is disabled when nothing is selected.
- The canvas output matches the renderer output.

Tests
- Playwright tests for inline editing, each toolbar action, and selection behavior.

Decisions needed
- S10-10 the font size steps for A- and A+, and which controls apply to which block types.

#### T10.20 Right panel: summary and block settings
Milestone M4. Requirement NWS-05. Depends on T10.19.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- When nothing is selected: the title "Nothing selected", a hint ("Tap a block in the email to edit its text, colours, spacing and links. The toolbar above the email formats the selected block."), and a summary list: subject length in characters, "Sending to" (audience and count), "When" (the scheduled time or "Not scheduled"), the number of blocks, and the checks count ("2 to fix" or "All clear").
- When a block is selected: its settings. Common: text colour, background colour, spacing (padding and margin), alignment, and links. Type specific: image (replace, alt text, caption, width, link), button (label, URL, colours, shape, width), spacer (height), divider (style), list (ordered or unordered), quote (style and attribution), social (networks and links), video (URL and thumbnail), signature (name, role, image), image + text (image side).
- A reset to design defaults control for each block, and validation messages on each field.
- Colour controls use the design colours (T10.23) and warn when contrast is too low.

Acceptance
- The summary numbers update live as the issue changes.
- Every setting changes the canvas immediately and is undoable.
- Invalid settings show an error and are not saved.

Tests
- Component tests per block type and Playwright tests for the summary values.

Decisions needed
- S10-9.

#### T10.21 Personalization and preview as subscriber
Milestone M4. Requirement NWS-05. Depends on T10.19, T10.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Personalization tokens such as `{First name}` with a fallback value (for example `{First name|there}`), inserted through the "Add name" button and a token menu. Available tokens come from the subscriber fields.
- A "Showing:" chip above the canvas (for example "Showing: Asha") that lets the creator preview the email as a chosen real subscriber or a sample, with the tokens resolved in the canvas.
- Tokens are resolved per recipient at send time (T10.07).
- Validation: an unknown token, or a token without a fallback where the field can be empty, is flagged in the Checks tab.
- Forced tokens (unsubscribe link, creator postal details) cannot be removed.

Acceptance
- Changing the previewed subscriber changes the resolved text in the canvas.
- A subscriber with no name receives the fallback value.
- A misspelled token is flagged.

Tests
- Tests for token parsing, fallback, and resolution for each subscriber case.

Decisions needed
- S10-11 which tokens exist and whether tags or custom fields are included.

#### T10.22 Layouts tab and templates
Milestone M4. Requirement NWS-05. Depends on T10.18.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The Layouts tab lists ready-made issue layouts that arrange blocks into a starting structure, and the creator's own saved templates.
- Applying a layout to an empty issue fills it with blocks. Applying to a non-empty issue asks whether to replace or add. Save the current issue as a template.
- Template management: rename and delete.

Acceptance
- A creator starts an issue from a layout and saves a custom template.

Tests
- Tests for applying and saving layouts.

Decisions needed
- S10-12. The canvas screenshot shows the Layouts tab icon only, so the layouts, their number, and their look are still to be decided.

#### T10.23 Design tab
Milestone M4. Requirement NWS-05. Depends on T10.17, T08.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Email-wide design controls: background colour, content colour, text colour, link colour, accent colour, fonts (email-safe stacks with fallbacks), body width, corner radius, default spacing, and default button style.
- An option to import the creator's page theme (T08.01) so the newsletter matches the page.
- Design changes apply to all blocks that do not override them, and render in the canvas immediately. Dark mode behavior is decided.

Acceptance
- Changing a design colour restyles every block that uses the default.
- Importing the page theme applies its colours and fonts.

Tests
- Tests for default inheritance and the theme import.

Decisions needed
- S10-12. The screenshot does not show the Design tab contents, so the controls are a proposal to confirm.

#### T10.24 Send tab
Milestone M4. Requirement NWS-05, NWS-06. Depends on T10.07, T10.16.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A Send tab with: subject line (with character count and emoji support), preview text with a warning when empty, from name and sender avatar, reply-to, audience selector (everyone, a tag, or a segment, each with a live recipient count), and schedule controls (send now, or date and time in the creator's time zone).
- An inbox preview card showing sender, subject, and preview text as shown on the canvas.
- Send test: send a test of the current issue to chosen addresses, limited per day, and rendered with a sample subscriber's tokens.
- The primary button on the top bar triggers the send or schedule, with a confirmation dialog stating the audience, count, and time.
- Editing and cancelling after scheduling follow the rules from T10.07.

Acceptance
- The summary in the right panel matches the Send tab values.
- A scheduled issue shows the right time and can be rescheduled or cancelled.
- Send test delivers a correct email to the entered address.

Tests
- Playwright tests for scheduling, rescheduling, test send, and the confirmation dialog.

Decisions needed
- S10 probes: test send limits and the confirmation wording.

#### T10.25 Checks tab and pre-send checks
Milestone M4. Requirement NWS-05. Depends on T10.17, T07.05, T09.07, T10.12.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The Checks tab lists every check with a status (passed, needs fixing, or advisory), a plain explanation, and a link that selects the affected block or field. The rail badge and the right panel show how many need fixing.
- Blocking checks: empty subject, missing postal details (T09.07), unsubscribe link missing, unsafe or blocked link (T07.05), audience empty, sending paused (T10.12), over the monthly email limit, schedule in the past, unknown or empty personalization token.
- Advisory checks: subject over the recommended length, empty preview text, missing alt text, empty button or link text, message size near the Gmail clipping limit, low text contrast, no test send done, and other items from the grilling.
- The primary button is disabled while a blocking check fails. The same checks run on the server in the send API.

Acceptance
- A blocking check prevents sending and scheduling, in the interface and in the API.
- Each check points to what must be fixed.
- Fixing the issue updates the count immediately.

Tests
- One test per check, for passing and failing cases, and an API test that the server refuses a failing issue.

Decisions needed
- S10-13 the final list of checks and which ones block.

#### T10.26 Preview modes and email client rendering
Milestone M4. Requirement NWS-05. Depends on T10.19, T10.17.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Desktop and Mobile previews at the right widths, with an optional dark mode preview as decided.
- A rendering check that runs the real email HTML in Chromium and WebKit at desktop and mobile widths and compares to expectations, plus HTML validity checks.
- A compatibility table in the docs listing the email clients that matter and the known limits per client.

Acceptance
- The preview matches the sent email at both widths.
- The rendering check passes for every block type.

Tests
- Automated rendering tests for each block type at two widths.

Decisions needed
- S10 probes: which email clients to support and whether to buy a rendering service.

#### T10.27 Editor state, autosave, undo and redo
Milestone M4. Requirement NWS-05. Depends on T10.16, T10.19.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Autosave of the issue to the server on a short delay after changes, with a visible status ("Saving", "Draft saved", "Could not save"), and a local copy that survives a reload or a failed save.
- Undo and redo over a command history of every edit (blocks, content, settings, order, design), with the top bar buttons and shortcuts.
- Conflict handling when the same issue is open in two tabs (warn and offer to reload).
- Issue version history decided in the grilling (restore a previous autosaved state).
- Editing is blocked once the issue is sending or sent.

Acceptance
- Closing the browser mid-edit and returning restores the latest state.
- Every edit can be undone and redone in order.
- Two tabs do not silently overwrite each other.

Tests
- Property tests that undo returns the previous state, and Playwright tests for reload recovery and two-tab conflicts.

Decisions needed
- S10-14 whether issue version history is kept.

---

## 16. Spec 11. Quizzes

Milestone M5. Depends on specs 6 and 10. 8 tickets.

What this spec must cover. The quiz data model and versioning, the builder, outcomes and result pages, the visitor runtime (as a block and as a standalone page), the email gate and tagging, remembered results, and quiz analytics.

What this spec must not cover. Segments and the subscriber list (spec 10) beyond tagging.

Blocked by. S11-1 (gate default), S11-4 (answers map to offers versus points to outcomes).

#### T11.01 Quiz data model and versioning
Milestone M5. Requirement QZ-07. Depends on T03.01.

Build
- Tables: `quizzes` (owner, title, slug, status, current version), `quiz_versions` (quiz, version number, definition JSON, published time), `quiz_responses` (version, visitor session, answers, outcome, subscriber link, started and completed times).
- Definition schema: questions, answers with points per outcome, answer tags, outcomes with result page content and a call to action, email gate settings.
- Editing a published quiz creates a new version. Responses always reference the version they answered.
- Limits from config: questions, answers per question, outcomes, text lengths. Entitlement limit on the number of quizzes.

Acceptance
- Publishing after an edit creates a new version and leaves old responses untouched.
- A response always points to the exact version answered.

Tests
- Schema and version tests, and a test that old responses are unchanged after a new version.

Decisions needed
- S11 probes: limits and scoring rules.

#### T11.02 Quiz builder
Milestone M5. Requirement QZ-01. Depends on T11.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Quizzes list screen with status and response counts.
- Builder: title and intro, add, reorder, and delete questions and answers, outcomes list, a points matrix where each answer awards points to one or more outcomes, and the tie-break rule.
- Validation: at least two outcomes, every outcome reachable, no empty text, within limits. Preview mode that runs the quiz without saving responses.
- Draft autosave, publish to create a version, archive and delete with a warning about blocks that use it.

Acceptance
- A creator can build and publish a quiz with several outcomes.
- The preview returns the highest-scoring outcome.
- An unreachable outcome is flagged.

Tests
- Scoring property tests and Playwright tests for building and previewing.

Decisions needed
- S11-4 the scoring model (points to outcomes versus answer to offer), S11 probes on ties and weights.

#### T11.03 Outcomes and result pages
Milestone M5. Requirement QZ-02. Depends on T11.02, T06.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- For each outcome: title, description, image, and a call to action (label and target: a URL, the newsletter form, or a booking event type).
- Result page layout, preview, and a fallback when a target is unavailable (booking disabled or no newsletter).
- Link safety applies to URL targets.

Acceptance
- Each outcome has a complete result page.
- A call to action works for each target type and degrades gracefully.

Tests
- Rendering tests for each target type and the fallback.

Decisions needed
- S11 probes: shareable result URLs, per-outcome sharing.

#### T11.04 Quiz runtime
Milestone M5. Requirement QZ-05. Depends on T11.01, T06.09, T05.08, T02.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A small client script for the quiz flow (question, progress, back), progressive enhancement, keyboard and screen reader friendly, working in in-app browsers.
- Two entry points sharing one definition: the page block and the standalone page `/{slug}/quiz/{quiz}`.
- Scoring computed on the server when the quiz completes so it cannot be tampered with. A session id ties answers together.
- Bot protection and rate limits. Emit `quiz_started`, `question_answered`, `quiz_completed`, `result_viewed`.
- Handles quiz versions, unpublished quizzes, and content in the shipped languages.

Acceptance
- The block and the standalone page behave the same from one definition.
- A visitor cannot change their score by editing client data.

Tests
- Playwright tests of both views and API tests for scoring.

Decisions needed
- S11 probes: question types, accessibility details, spam limits.

#### T11.05 Email gate and tagging
Milestone M5. Requirements QZ-03, QZ-04. Depends on T11.04, T10.02, T10.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Gate setting per quiz: on or off, shown before the result, with consent wording, skippable as decided.
- The email form uses the signup service so double opt-in, consent records, and rate limits apply. How the result is shown before confirmation follows the decision.
- Tags: each answer can apply tags to the subscriber, and the outcome is saved as a tag. Tags appear on the subscriber and can drive segments.
- Link the response to the subscriber. Emit `email_gate_passed`.

Acceptance
- With the gate on, the result shows only after the email step.
- The subscriber receives the answer and outcome tags.
- A known subscriber is handled as decided.

Tests
- Flow tests for gate on and off and tag application.

Decisions needed
- S11-1 gate default (Q9), S11 probes on skip and known subscribers.

#### T11.06 Remembered results and retake
Milestone M5. Requirement QZ-06. Depends on T11.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Store the visitor's result on their device (storage choice from the grilling) keyed by quiz and version, and show it again on return.
- A retake button and rules for retake limits.
- Privacy and expiry behavior for shared devices.

Acceptance
- A returning visitor sees their previous result and can retake the quiz.

Tests
- Playwright tests for remember, return, and retake.

Decisions needed
- S11 probes: storage, expiry, retake limits.

#### T11.07 Quiz analytics
Milestone M5. Requirement QZ-08. Depends on T11.04, T14.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Per-quiz screen: starts, completions, drop-off by question, answer distribution, outcome distribution, and conversions to signup or booking, with a version filter and date range.
- Numbers computed from raw events so they match them. Export through T14.09.
- Chart with a table alternative.

Acceptance
- Quiz numbers match the raw events.
- Drop-off is shown for every question.

Tests
- Tests that seed events and assert each metric.

Decisions needed
- S11 probes: counting abandoned sessions and bots.

#### T11.08 Stretch: image answers and branching
Milestone M5 (stretch). Requirement QZ-09. Depends on T11.02, T11.04.

Build
- Image answers using the asset pipeline.
- Branching rules in the builder (go to a question based on an answer), runtime support, and validation that every path ends and has no cycle.

Acceptance
- A quiz with branching follows the rules set in the builder.

Tests
- Path and cycle validation tests.

Decisions needed
- S11-2 whether it is in phase one.

---

## 17. Spec 12. Booking

Milestone M6. Depends on specs 6, 9, and 10. 11 tickets.

What this spec must cover. Free session booking: the data model, availability, event types, the slot engine, the Google Calendar connection and sync, booking creation with no double bookings, the booking page and block, emails and reminders, reschedule and cancel, and the creator's booking view. All sessions are free.

What this spec must not cover. Payments (phase three), group sessions, round-robin, and non-Google calendars (BKG-12, not required).

Blocked by. S12-1 (no-show marking), S12-2 (Google verification timing).

#### T12.01 Booking data model
Milestone M6. Requirements BKG-01 to BKG-03, BKG-09. Depends on T03.01.

Build
- Tables: `event_types`, `availability_rules`, `availability_overrides`, `calendar_connections` (encrypted tokens, selected calendars, status), `bookings` (event type, owner, visitor name and email, start and end in UTC, status confirmed, cancelled, rescheduled, completed, no-show, calendar event id, Meet link, link token version, linked subscriber), `booking_answers`.
- Time rules: instants in UTC, and IANA time zone names stored separately. Availability stored as local times with a zone so daylight saving is correct.
- A Postgres exclusion constraint (using `btree_gist`) so two confirmed bookings for one owner cannot overlap in time.
- Entitlement limit on the number of event types.

Acceptance
- A database-level constraint makes a double booking impossible even if code has a bug.
- Instants and zones are stored separately.

Tests
- Constraint tests with overlapping and adjacent bookings.

Decisions needed
- S12 probes: overlap rules across event types, buffers in the constraint or in code.

#### T12.02 Availability setup
Milestone M6. Requirement BKG-01. Depends on T12.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Screen for weekly availability with several intervals per day, a time zone selector, copy hours across days, and a 12 or 24 hour display setting.
- Date overrides: mark a day unavailable, set custom hours, add holidays and out-of-office blocks.
- Preview of the next two weeks. Validation of overlaps and invalid ranges.
- Handling when the creator changes their time zone later.

Acceptance
- A creator sets weekly hours and overrides in their own time zone.
- Slots later appear to visitors in the visitor's time zone.

Tests
- Playwright tests and validation tests.

Decisions needed
- S12 probes: time zone change behavior, display format.

#### T12.03 Event types
Milestone M6. Requirements BKG-02, BKG-06, BKG-10. Depends on T12.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- List and edit screens for event types: name, slug, duration, description, location (Meet, phone, in-person address, custom link), buffers before and after, minimum notice, booking window, daily limit, slot interval, color, active or archived.
- Intake questions builder (text, choice, required) for BKG-06.
- No price or payment field anywhere.
- Copy booking link, and the booking URL rules.
- Archive or delete behavior when future bookings exist.

Acceptance
- A creator can create event types with every listed rule.
- No price field exists.
- An event type with future bookings cannot be deleted silently.

Tests
- Validation tests and Playwright tests.

Decisions needed
- S12 probes: location privacy, archive behavior, slot interval.

#### T12.04 Slot calculation engine
Milestone M6. Requirements BKG-01, BKG-02. Depends on T12.01.

Build
- A pure, well-tested module (in `apps/api` or a new package decided by an ADR) that takes availability, overrides, event type rules, existing bookings, calendar busy times, and the current time, and returns slots in UTC.
- Rules: buffers, minimum notice, booking window, daily limit in the creator's local day, slot interval and alignment, holidays and overrides.
- Correct handling of daylight saving changes, leap days, and offsets such as India +5:30 and Nepal +5:45.
- API endpoint `slots.list` with the visitor's time zone, a short cache, and rate limits.

Acceptance
- Slots follow every rule and never overlap existing bookings or busy times.
- Across a daylight saving change, slots stay at the same local times.

Tests
- Property tests over time zones, daylight saving, leap days, and odd offsets, and example tests per rule.

Decisions needed
- S12 probes: interval alignment, overlapping event types sharing availability.

#### T12.05 Google Calendar connection
Milestone M6. Requirement BKG-03. Depends on T12.01, T02.04.

Build
- Google OAuth flow with the minimum scopes, `googleapis` official client, and a consent screen configured for verification.
- Store tokens encrypted. The creator chooses which calendars count as busy and which calendar receives events.
- Connection status screen, disconnect (with the behavior for existing bookings), and the dashboard alert when the connection breaks.
- Token refresh job. Refresh failure or revocation sets the status to broken, notifies the creator, and stops using the connection.
- The Google OAuth verification submission checklist (start before M5 ends).
- Emit `calendar_connected`.

Acceptance
- A creator connects, picks calendars, and sees the status.
- Revoking access in Google marks the connection broken and alerts the creator.
- Tokens are never logged or returned to the client.

Tests
- Tests with Google's test setup for connect, refresh, and revoke.

Decisions needed
- S12-2 verification timing, S12 probes on scopes and calendars.

#### T12.06 Free/busy and calendar events
Milestone M6. Requirement BKG-03. Depends on T12.04, T12.05.

Build
- Fetch free and busy times for the chosen calendars, cache briefly with a stated staleness limit, and feed busy blocks to the slot engine.
- On booking, create a Google event with a Meet link and the attendee, store the event id, and update or delete the event on reschedule or cancel.
- Decide and implement who sends the invite email so visitors do not get duplicates.
- Failure handling: if Google fails at booking time, the behavior from the grilling (confirm the booking and retry the event, or refuse). Idempotent event creation.
- Handle events the creator removes outside the product as decided.

Acceptance
- A booked slot appears on the creator's calendar with a Meet link.
- Busy times on the calendar block slots.
- A Google failure never produces a booking without a recorded state.

Tests
- Tests with a Google test calendar and failure injection.

Decisions needed
- S12 probes: staleness, invite emails, Meet failure behavior.

#### T12.07 Booking creation and concurrency
Milestone M6. Requirements BKG-04, BKG-09, BKG-10. Depends on T12.04, T12.01, T02.06.

Build
- API `bookings.create`: validate input, re-check the slot inside a transaction, insert the booking (the exclusion constraint is the final guard), and return a clear error if the slot is taken.
- Works without a connected calendar using only availability rules, and sends the creator an email for each booking.
- Rate limits and bot protection, an optional hold while the visitor fills the form as decided, and verification of the booker's email as decided.
- Emit `booking_created`.

Acceptance
- N simultaneous requests for one slot produce exactly one booking, with a calendar connected and without.
- A taken slot returns a clear error and shows other times.

Tests
- A concurrency test with simultaneous requests in both modes.

Decisions needed
- S12 probes: slot hold, email verification, abuse limits.

#### T12.08 Booking page and block
Milestone M6. Requirements BKG-05, BKG-06. Depends on T12.07, T06.09, T05.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Public booking UI: event type selection if several, a date picker (react-day-picker) showing days with availability, time slots in the visitor's time zone with a time zone selector, the form (name, email, notes, intake questions), a confirmation screen.
- Two entry points using the same event type: the page block and `/{slug}/book/{event}`.
- Small client script, mobile layout, keyboard accessible calendar, empty state when no slots, and clear handling when a slot was just taken.
- A newsletter consent checkbox that is off by default and separate from the booking, as decided.
- Emit `slot_viewed`.

Acceptance
- A visitor books from the block and from the standalone page.
- Both views use the same event type rules.
- The calendar is usable by keyboard and screen reader.

Tests
- Playwright tests for both entry points, time zones, and the taken-slot case.

Decisions needed
- S12 probes: consent separation, form fields, confirmation content.

#### T12.09 Booking emails and reminders
Milestone M6. Requirement BKG-07. Depends on T12.07, T09.03, T03.05.

Build
- Confirmation to the visitor, notice to the creator (with intake answers), reminders at the times set in config, cancellation and reschedule messages.
- A calendar file (`.ics`) attached to messages, with correct time zone, a stable UID, and updated sequence numbers when a booking changes.
- Reminders are scheduled jobs. They change or cancel when the booking changes. No reminder is sent for a cancelled booking.
- The time zone appears in every message. Emit `reminder_sent`.

Acceptance
- A booking sends confirmation and reminders at the configured times.
- A rescheduled booking moves its reminders. A cancelled booking sends none.
- The `.ics` file imports correctly into common calendar apps.

Tests
- Job tests for scheduling, change, and cancel, and `.ics` parsing tests.

Decisions needed
- S12 probes: reminder times, who writes the copy.

#### T12.10 Reschedule and cancel
Milestone M6. Requirement BKG-08. Depends on T12.07, T12.09, T02.04, T05.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A signed link per booking that works once per action and expires after the booking ends.
- Manage page `/booking/{token}` showing details, cancel (optional reason), and reschedule (new slot under the same rules).
- Rules: cutoff notice, reschedule limits, as decided.
- Creator-initiated cancel and reschedule from the dashboard (T12.11), notifying both sides.
- Update the Google event, the `.ics`, and the reminders. Emit `booking_cancelled` and `booking_rescheduled`.

Acceptance
- A visitor cancels or reschedules with the link, and each link works once per action.
- A link stops working after the booking has passed.

Tests
- Tests for token single use, expiry, and rescheduling into a taken slot.

Decisions needed
- S12 probes: cutoff notice, reschedule limits, link expiry.

#### T12.11 Creator bookings view and subscriber link
Milestone M6. Requirement BKG-11. Depends on T12.07, T10.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Canvas detail pending: a calendar-style scheduler view. See candidate ticket C06 in section 28.
- Bookings screen: upcoming, past, and cancelled, with filters and search.
- Booking detail: contact, intake answers, Meet link, notes, and actions (cancel, reschedule, mark completed, mark no-show).
- Link the booking to the subscriber record and add a booking tag. A booking does not subscribe the person to marketing unless they consent separately.
- Settings for booking notification emails and the disconnected calendar alert.
- Feed bookings data to analytics (T14.08), including no-shows.

Acceptance
- The creator sees every booking with its answers.
- The booking appears on the subscriber's profile with the tag.
- Marking a no-show is recorded and shows in the summary.

Tests
- Playwright tests for the list and detail, and tests that booking does not create marketing consent.

Decisions needed
- S12-1 whether no-show marking is in scope.

---

## 18. Spec 13. Billing

Milestone M0 (first slice) and M7. Depends on specs 2, 3, and 4. 9 tickets.

What this spec must cover. Creator plan billing with Dodo Payments: the plan and entitlement engine (built first, because M0 needs entitlements), the Dodo customer, checkout, the customer portal, webhooks, the subscription lifecycle (grace period, unpublish, lock, restore), reconciliation, and billing notices. There is one paid plan and no free plan in phase one.

What this spec must not cover. Money moving to creators, payouts, or paid bookings (phase three).

Blocked by. S13-1 (plan name, price, trial), S13-2 (Dodo acceptance), S13-3 (grace period), S13-4 (Dodo checks), S4-1 (build before paying).

#### T13.01 Plan configuration and entitlement engine
Milestone M0. Requirements BIL-01, BIL-02, BIL-07. Depends on T02.01, T03.01.

Build
- The single paid plan in `plans.ts` mapped to a Dodo product id read from the environment. Changing the plan needs no code change.
- Tables `billing_customers` and `billing_subscriptions` (customer id per user, subscription id, status, current period end, cancel at period end, state version, timestamps).
- An entitlement module: `getEntitlements(userId)` combining plan limits with per-creator overrides (T15.05), plus `requireEntitlement(feature)` and `checkLimit(dimension, amount)`. Dimensions: subscribers, emails per month, quizzes, event types, custom CSS and embeds, uploaded fonts, version history length, and team seats (later).
- Usage counters (for example emails sent this month) and a usage endpoint for the dashboard.
- Behavior with no active subscription: a creator can build but cannot publish (BIL-01), as decided in S4-1.
- Hard versus soft limit behavior per dimension, and the message shown at the limit. Emit `plan_limit_reached`.

Acceptance
- Publishing requires an active subscription.
- Changing the plan's limits in config changes behavior with no code change.
- Every limit dimension is checked by the feature that owns it through this module.

Tests
- Tests for each dimension, override precedence, and the no-subscription behavior.

Decisions needed
- S13-1 plan limit values (Q4), S4-1 build before paying, S13 probes on hard versus soft limits.

#### T13.02 Dodo setup and customer creation
Milestone M7. Requirement BIL-04. Depends on T13.01, T04.01, T02.02.

Build
- Dodo Payments official SDK (or thin client) in the API, test and live keys in the environment with a clear switch, and the Better Auth Dodo plugin as chosen in `techstack.md`.
- Create a Dodo customer when a creator signs up (through `onUserCreated`) and store the customer id. Retry through a job on failure and never block sign-up.
- Completion of the pre-build checks with Dodo: Merchant Acceptance Policy, account holder country, Indian payment methods, invoice format, retry behavior, webhook events, and test mode behavior.

Acceptance
- A new account has a Dodo customer id within seconds, or a retry is queued.
- Sign-up still succeeds when Dodo is down.

Tests
- Tests with Dodo test mode and failure injection.

Decisions needed
- S13-2 Dodo acceptance (Q7), S13-4 the checks list.

#### T13.03 Checkout and billing screen
Milestone M7. Requirement BIL-03. Depends on T13.02, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Billing screen: plan card (name, price, period from config), what is included, and a Subscribe button.
- API creates a Dodo checkout session and returns its URL (or overlay token). Return page with a pending state that polls until the webhook updates the subscription, then shows success. A payment success activates the account within seconds.
- Trial display if a trial exists. Auto-renewal and terms disclosure text. Error and cancelled-checkout states.
- Subscribed view: status, renewal date, link to the portal (T13.04), and invoice access.
- Emit `checkout_started`.

Acceptance
- A creator pays through the Dodo checkout and the account shows as active quickly.
- A delayed webhook shows a clear pending state, not an error.

Tests
- Playwright flow in Dodo test mode and a delayed webhook test.

Decisions needed
- S13 probes: hosted page versus overlay, return handling, pricing and taxes display.

#### T13.04 Customer portal
Milestone M7. Requirement BIL-05. Depends on T13.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A button that creates a Dodo customer portal session and opens it. Plan changes, payment method updates, and cancellation work from the portal.
- After return, refresh the subscription state. Show the scheduled cancellation date if the creator cancelled.

Acceptance
- A creator updates a payment method and cancels from the portal, and the dashboard reflects the result.

Tests
- Tests in test mode for portal session creation and state refresh.

Decisions needed
- S13 probes: what the portal allows.

#### T13.05 Dodo webhook processing
Milestone M7. Requirement BIL-06. Depends on T03.04, T13.01.

Build
- Handlers registered with the webhook framework for Dodo events: payment succeeded, payment failed, subscription active, renewed, on hold, cancelled, expired, plan changed, and refund events (final list confirmed in S13-4).
- Each event updates `billing_subscriptions` with a state version so out-of-order events never move the state backward.
- Events are verified, stored by event id, and processed once. Replaying changes nothing.
- Emit `subscription_activated`, `subscription_changed`, `subscription_cancelled`, and `payment_failed`.
- Access never depends on a live Dodo call.
- Unknown event types are stored and alerted, not dropped.

Acceptance
- Replaying any stored event leaves the state unchanged.
- An older event arriving late does not overwrite a newer state.
- A payment failure moves the subscription into the lifecycle grace state.

Tests
- Fixtures for every event, replay, and out-of-order tests.

Decisions needed
- S13-4 the confirmed event list and retry rules.

#### T13.06 Subscription lifecycle: grace, unpublish, lock
Milestone M7. Requirement BIL-08. Depends on T13.05, T07.02, T05.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A subscription state machine: none, active, grace (payment failed or cancelled), ended, locked. The grace period length comes from config.
- At the end of grace: unpublish the creator's pages (through the publish pipeline purge), pause scheduled sends and decide what happens to future bookings, as decided. Content is kept and never deleted. Editing is locked until the creator subscribes again.
- Dashboard: a persistent banner and a locked state explaining what is locked and how to restore it. Data export stays available while locked.
- On resubscribe: unlock, and republish pages automatically or on request as decided.
- Jobs for transitions with idempotency. Emails from T13.08.

Acceptance
- A failed payment enters grace and the creator is told.
- At the end of grace pages go offline and editing is locked, with no content deleted.
- Resubscribing restores access.

Tests
- State machine tests, a time-travel test for grace end, and a restore test.

Decisions needed
- S13-3 grace period and how long locked content is kept (Q8), what happens to bookings and scheduled sends.

#### T13.07 Reconciliation job
Milestone M7. Requirement BIL-09. Depends on T13.05, T03.05.

Build
- A scheduled job (frequency from config) that fetches subscription states from Dodo and compares them to stored state.
- Differences are corrected through the same state machine and logged with before and after values. A high mismatch count raises an alert.
- Handles missed webhooks. Idempotent. Shows the last run and results in the admin area.

Acceptance
- A subscription changed in Dodo without a webhook is corrected by the next run.
- Every correction is logged.

Tests
- Tests with seeded mismatches and a failing Dodo API.

Decisions needed
- S13 probes: frequency and mismatch resolution policy.

#### T13.08 Billing notices, invoices, and tax details
Milestone M7. Requirements BIL-03, BIL-08. Depends on T13.06, T09.03.

Build
- Billing emails and banners: subscription started, payment failed (with the retry schedule), grace ending soon, plan locked, restored, and receipt links.
- Who sends dunning emails (Dodo or us) as decided, with the schedule in config.
- Invoice access for creators and fields for business name and tax id (GST details for Indian creators) passed to Dodo as supported.
- Refunds on creator plans from the Dodo dashboard and the admin tool (T15.05).

Acceptance
- Each lifecycle step sends the right notice once.
- A creator can enter business details for invoices.

Tests
- Tests for notice triggers and idempotency.

Decisions needed
- S13 probes: dunning owner, invoice and tax fields, refund policy.

#### T13.09 Stretch: discount codes
Milestone M7 (stretch). Requirement BIL-11. Depends on T13.03.

Build
- Discount codes created in Dodo and shown at checkout. Applied discounts show in the billing screen.

Acceptance
- A valid code reduces the price at checkout.

Tests
- A test mode checkout with a code.

Decisions needed
- S13-6 whether discount codes or referral credits are in phase one.

---

## 19. Spec 14. Analytics and reporting

Milestone M1 to M8. Depends on specs 3 and 7. 9 tickets.

What this spec must cover. The event log, click buffering, bot filtering, source detection, page view counting, and every creator-facing analytics screen and export.

What this spec must not cover. Our own product analytics in PostHog (T03.06).

Blocked by. S7-1, S14-1 (page view counting, Q13).

#### T14.01 Events table and logging API
Milestone M1. Requirement ANL-01. Depends on T03.01.

Build
- Append-only `events` table: id, creator, actor (visitor session hash, subscriber, or creator), event name, source, time, entity references (page, link, quiz, booking, issue), and a properties JSON.
- The event catalog in code with a Zod schema per event (names and properties from `phase-one.md` section 11), exported through the contract package.
- `recordEvent()` used by every feature. Append-only is enforced at the database level, with one anonymization path for deletion requests (T04.07).
- Indexes for the report queries, a partitioning plan, a retention period, and rules that keep personal data out of properties.

Acceptance
- Recording an event with an unknown name or invalid properties fails.
- Updating or deleting an event row fails except through the anonymization path.

Tests
- Schema tests for every event and an append-only test.

Decisions needed
- S14 probes: schema versioning, retention, partitioning, personal data rules.

#### T14.02 Click buffering and flush
Milestone M1. Requirements ANL-03, PGE-12. Depends on T07.03, T14.01, T03.05.

Build
- On each redirect, increment counters in Redis keyed by link, day, and source, and keep the per-click detail needed for events.
- A job every six hours flushes the buffered counts into `click_count` and writes the corresponding `link_clicked` events in batch. The flush is atomic and idempotent, so a retry never double counts.
- Reports show how old the data is, since they can lag by up to six hours.
- Handle Redis loss as decided (accepted loss window or durable queue).

Acceptance
- Counts in the database equal the clicks recorded after each flush.
- Running the flush twice does not double count.
- The dashboard states the data lag.

Tests
- Tests for flush atomicity, idempotency, and crash recovery.

Decisions needed
- S14 probes: durability of the buffer, per-click detail kept.

#### T14.03 Bot filtering
Milestone M1. Requirement ANL-03. Depends on T14.02.

Build
- Rules from config: known bot and preview-fetcher user agents, headless browser signals, abnormal request rates, and IP reputation if used.
- Bot clicks are flagged and excluded from reports and counts. Raw events keep the flag.
- A fixtures file of real user agents for tests.

Acceptance
- Known bot and preview fetcher requests are excluded from click counts.
- Real browser and in-app browser requests are counted.

Tests
- Table-driven tests with user agent fixtures.

Decisions needed
- S14 probes: the rule lists and IP reputation.

#### T14.04 Source detection
Milestone M1. Requirement ANL-04. Depends on T07.03.

Build
- A source resolver: tracking parameters (`utm_*`, `src`), the referrer, and in-app browser user agent signals for Instagram, TikTok, YouTube, and Facebook, with the QR parameter from T07.07.
- A normalized source list: instagram, tiktok, youtube, email, qr, direct, other. Precedence rules written and tested.
- Store the resolved source on events and keep it for the visitor session so later signups are attributed (window from config).

Acceptance
- Instagram, TikTok, YouTube, email, and QR traffic are distinguished.
- A request with conflicting signals follows the documented precedence.

Tests
- Table-driven tests of many real-world request shapes.

Decisions needed
- S14 probes: attribution window, first or last touch, parameter names, handling of stripped referrers.

#### T14.05 Page view counting
Milestone M3. Requirements ANL-02, ANL-04. Depends on T07.01, T14.01.

Build
- Implement the method chosen in the grilling for counting views of cached pages with no client script. The leading option is a counter in the Cloudflare Worker that runs on every request (even cache hits) and records views with `waitUntil`. Other options are a tiny beacon script or a log-based count.
- Unique visitor approach without cookies (for example a daily salted hash), bot filtering, and buffering like clicks.
- Decide the fate of `block_viewed` events (needs client observation).
- Emit `page_viewed`.

Acceptance
- A cached page view is counted exactly once and bots are excluded.
- Counting adds no measurable delay to the page.

Tests
- Tests for the counter and a performance check.

Decisions needed
- S7-1, S7-2, S14-1 (Q13). This ticket cannot start until they are answered.

#### T14.06 Analytics overview and link reports
Milestone M3. Requirement ANL-03. Depends on T14.02, T14.04, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Analytics overview screen: date range, page selector, totals (views if available, clicks, signups, quiz completions, bookings), trend chart with a table alternative, and the data lag notice.
- Links report: per-link clicks (bot filtered), source breakdown, sorting, and search.
- Reports use the creator's time zone for days. Empty states.

Acceptance
- Totals and per-link numbers match the underlying counts.
- The report states how current the data is.

Tests
- Tests that seed counts and assert the screen values and Playwright tests for the filters.

Decisions needed
- S14 probes: date ranges, comparison periods, time zone.

#### T14.07 Funnel view
Milestone M6. Requirement ANL-02. Depends on T14.01, T14.04, T11.04, T12.07.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A funnel from click to signup, quiz completion, and booking, per page and per source, with drop-off at each step. Page views join once T14.05 ships.
- Definition of the funnel (sessions or people, step order) as decided.
- Numbers match raw events within the documented tolerance.

Acceptance
- Funnel numbers match raw events within the tolerance.
- A visitor who skips a step is handled as defined.

Tests
- Tests with seeded event streams for each path.

Decisions needed
- S14-2 the tolerance, funnel definition (S14 probes).

#### T14.08 Newsletter and booking summaries
Milestone M6. Requirement ANL-05. Depends on T10.09, T12.11, T14.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Newsletter summary: subscribers gained, unsubscribed, issues sent, and recent issue performance.
- Booking summary: bookings made, cancelled, rescheduled, and no-shows when marked, by event type.
- Date range and links to detail screens.

Acceptance
- Summary numbers match the detail screens and the raw events.

Tests
- Seeded data tests.

Decisions needed
- S12-1 no-show marking.

#### T14.09 CSV export of reports
Milestone M8. Requirement ANL-06. Depends on T14.06 to T14.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Export buttons on every report producing CSV with the same fields as the screen and the same filters.
- Large exports run as background jobs with a download link. ISO dates and a stated time zone.

Acceptance
- An export has exactly the fields and rows of the screen.

Tests
- Tests comparing each screen's data to its export.

Decisions needed
- S14 probes: export size limits.

---

## 20. Spec 15. Trust, admin, and compliance

Milestone M8. Depends on specs 4, 7, 10, and 13. 7 tickets.

What this spec must cover. The admin area and audit log, finding and viewing creators, moderation actions, the abuse report queue, per-creator overrides, the legal documents and policy acceptance, and compliance operations.

What this spec must not cover. The visitor report button and report intake (T07.06), which this spec's queue reads.

Blocked by. S15-1 to S15-4 and Q5.

#### T15.01 Admin area, access control, and audit log
Milestone M8. Requirement ADM-01. Depends on T05.04, T02.07, T04.03.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Overview screen as the admin landing page, showing a summary of platform state. Its exact contents come from the canvas (see section 28.3).
- An Admin section in `apps/web` visible only to admins (two-factor required), with navigation: Overview, Creators, Reports, Overrides, Audit log, Jobs, Platform health, using the shared Sidebar from T05.02.
- `audit_log` table (actor, action, target type and id, before and after, reason, request id, time), append-only, with retention and no update path.
- An `auditLog.write` helper required by every admin action (a test fails for an admin action without an audit entry).
- Jobs panel: failed jobs with a manual retry (T03.05). Platform health: deliverability rates (T09.04), webhook failures, reconciliation status.
- Decision on read-only "view as creator" and whether it is audited.

Acceptance
- A non-admin cannot reach any admin route or API.
- Every admin action writes an audit entry.

Tests
- Authorization tests for every admin route and an audit coverage test.

Decisions needed
- S15 probes: roles, IP restrictions, audit retention, view-as.

#### T15.02 Creator search and detail
Milestone M8. Requirement ADM-01. Depends on T15.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Search by email, slug, name, or id.
- Creator detail: account, pages (with links), subscriber counts and list view, plan and subscription status, sending status and deliverability, and recent audit entries.
- Subscriber data is visible only for support needs, and each view is logged as decided.

Acceptance
- An admin finds a creator and sees their pages, subscribers, and plan.

Tests
- Tests for search and access logging.

Decisions needed
- S15 probes: what admin sees of subscriber data.

#### T15.03 Moderation actions
Milestone M8. Requirement ADM-01. Depends on T15.02, T07.02, T10.12.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Actions: suspend a page and unsuspend, pause and unpause a creator's sending, disable custom CSS or an embed, disable a link.
- A reason is required for each. Suspension purges the cache, makes the public page unavailable (T07.11), and notifies the creator by email.
- Effects on billing and subscribers as decided. Every action writes an audit entry.
- Whether suspend also serves as the takedown tool (S15-1).

Acceptance
- A suspended page is unavailable publicly within the purge time and the creator is told.
- A paused creator cannot send.

Tests
- Tests for each action and its audit entry.

Decisions needed
- S15-1 takedown, suspension effects (S15 probes).

#### T15.04 Abuse report queue
Milestone M8. Requirements ADM-02, PGE-07. Depends on T07.06, T15.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Queue screen over `abuse_reports` (created in T07.06): status (new, in review, resolved), filters, and sorting by age.
- Detail view with the reported page, category, details, and history. Outcomes: no action, warning, link removed, page suspended, account suspended. Resolution notes.
- Resolution time shown per report and overall.
- The same queue also holds appeals from link safety (T07.05) and sending pauses (T10.12).
- Notices to creators and optionally to reporters (T09.03).
- Repeat offender view.

Acceptance
- A report shows status and resolution time, and the outcome is recorded.
- Appeals appear in the queue.

Tests
- Tests for status changes, outcomes, and notices.

Decisions needed
- S15 probes: categories, response times, appeals, legal takedowns.

#### T15.05 Per-creator overrides and flags
Milestone M8. Requirements BIL-10, ADM-04. Depends on T13.01, T15.01.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Table `entitlement_overrides` (creator, key, value, reason, expires at, created by).
- Admin screen to override a creator's plan, limits, or features, applied by the entitlement engine without a deploy. Every change is audited and can expire.
- Feature flags: the owner (config or PostHog) as decided, with the same override path.
- Refund action for creator plans linked to Dodo (T13.08).

Acceptance
- An override takes effect immediately without a deploy and appears in the audit log.
- An expired override stops applying.

Tests
- Tests for precedence and expiry.

Decisions needed
- S15-3 flag ownership, S15-2 refunds in the admin tool.

#### T15.06 Content policy, acceptance, and legal documents
Milestone M8. Requirement ADM-03. Depends on T05.14, T05.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- The documents: Terms of service, Privacy policy, Content policy (spam, phishing, adult content, misleading claims), Cookie notice, and Refund policy, written for the grilled answers and reviewed by a qualified person before launch. Plus a subprocessor list and the grievance officer details if required.
- Tables for policy versions and acceptances (user, document, version, accepted at). Acceptance at sign-up is recorded with the date.
- Re-acceptance flow when a document changes (blocking modal).
- Documents render through the templates in T05.14 and are linked from the footer and sign-up.

Acceptance
- A new account cannot sign up without accepting, and the acceptance is stored with date and version.
- A changed document prompts existing creators.

Tests
- Tests for acceptance recording and re-acceptance.

Decisions needed
- S15 probes: document list, data processing terms (creator as controller), re-acceptance rules.

#### T15.07 Compliance operations
Milestone M8. Requirements ACC-05 (operations), ADM-03. Depends on T15.06, T04.06, T04.07.

Build
- A handling process and tooling for privacy requests (access, deletion, correction) from creators and subscribers, with a log and time limits.
- Retention rules enforced by jobs: logs, events, messages, export files, expired tokens.
- A written data location and cross-border transfer statement, and a breach response runbook with notification timelines.
- Support channel setup: the support address from config, templates, and response targets.
- Age and country rules from the grilling enforced at sign-up.

Acceptance
- A privacy request can be tracked from received to completed with timestamps.
- Retention jobs delete data past its limit and record what they deleted.

Tests
- Tests for retention jobs and request tracking.

Decisions needed
- S15-4 launch countries and data location (Q5), S15 probes on breach process and support.

---

## 21. Spec 16. Marketing content and launch readiness

Milestone M8. Depends on all other specs. 7 tickets.

What this spec must cover. The content, measurement, reviews, tests, approvals, and beta needed to launch. The marketing website pages themselves are built in spec 5 (T05.09 to T05.14).

What this spec must not cover. New features.

#### T16.01 Marketing content production
Milestone M8. Depends on T05.10 to T05.14.

Build
- Final copy for the landing page, features pages, pricing FAQ, and contact page, in every shipped language.
- Product screenshots or short clips from the real product, and a public example creator page to link as the demo.
- The first blog posts (number and topics decided in the grilling) and social preview images.
- A review that every claim matches what phase one ships.

Acceptance
- No placeholder or draft text remains on any marketing page.
- Every feature claim maps to a shipped ticket.

Tests
- A content check that finds placeholder strings and a claim review checklist.

Decisions needed
- S16-2 content and positioning, S16-1 blog plan.

#### T16.02 Marketing SEO and measurement
Milestone M8. Depends on T16.01, T07.10.

Build
- Verify sitemap, robots, canonical, structured data, and Core Web Vitals on all marketing pages.
- Marketing analytics (our PostHog) with consent where required, and events for sign-up clicks and pricing views.
- RSS and search engine webmaster registration.

Acceptance
- All marketing pages pass the speed budget and have correct metadata.
- Conversion events are recorded.

Tests
- Lighthouse and metadata checks in CI.

Decisions needed
- S16 probes: SEO plan, consent banner.

#### T16.03 External security review
Milestone M8. Depends on all feature specs.

Build
- A scoped review covering authentication, authorization (access to other creators' data), public forms, custom CSS and embeds, SSRF, uploads, webhooks, and rate limits.
- A findings tracker with severity, fixes, and a retest.
- `security.txt` and a responsible disclosure policy page.

Acceptance
- No open critical or high finding at launch.

Tests
- Retest evidence for each fixed finding.

Decisions needed
- S16-1 who performs the review and when.

#### T16.04 Accessibility audit and fixes
Milestone M8. Depends on all UI tickets.

Build
- An audit of every creator flow and public page against WCAG 2.2 AA, with automated tools and manual screen reader testing on desktop and mobile.
- Fixes and regression tests added to the suites from T05.18 and T17.03.
- An accessibility statement if decided.

Acceptance
- No serious or critical issue remains on the covered flows.

Tests
- The audit checklist results and the new regression tests.

Decisions needed
- S16 probes: who audits.

#### T16.05 Load and performance testing
Milestone M8. Depends on all feature specs.

Build
- Scenarios with k6 or similar: one creator page going viral, many simultaneous redirects, signup floods, concurrent bookings on one slot, a broadcast to a large list, and the editor under load.
- Results measured against the speed budget, the 99.9 percent availability target, and the free plan limits of Neon, Render, Cloudflare, and Upstash.
- A written report with fixes made and limits that remain.

Acceptance
- The sample page meets the speed budget under the agreed load.
- No scenario breaks the booking or redirect guarantees.

Tests
- The scripts are committed and repeatable.

Decisions needed
- S3-3 targets and expected peak numbers (S16 probes).

#### T16.06 Provider approvals and production readiness
Milestone M8. Depends on T03.07, T09.04, T12.05, T13.02.

Build
- A checklist with owner and evidence for each: Brevo production access, Amazon SES if used, Google OAuth verification complete, Dodo account approved and live keys set, Google Safe Browsing key, domain and DNS and email authentication final, production Sentry and PostHog projects, backup restore drill done, Render always-on instance, monitoring alerts tested, secrets rotated, rollback tested, support inbox live, status page if decided.

Acceptance
- Every item has evidence and a date.

Tests
- The checklist is itself reviewed in the go or no-go meeting.

Decisions needed
- S16-3 status of each approval.

#### T16.07 Private beta and launch
Milestone M8. Depends on T16.01 to T16.06.

Build
- Private beta plan: size (20 to 50 proposed), invitation method, feedback channel, success measures (including paid conversion), and a daily review routine.
- The ten exit criteria from `phase-one.md` each with its evidence.
- Launch runbook: order of steps, rollback plan, monitoring during launch week, and owners for go or no-go.

Acceptance
- All ten exit criteria are met with evidence.
- A written go or no-go decision exists.

Tests
- The exit criteria checklist.

Decisions needed
- S16 probes: beta size, success metrics, rollback plan.

---

## 22. Spec 17. Cross-cutting tests and scope control

Milestone M0 to M8. Depends on spec 1, then every spec. 5 tickets.

What this spec must cover. The tests that prove whole journeys and non-functional targets, the checks that nothing in the plan is missing, and the controls that keep phase one scope intact.

What this spec must not cover. Feature code.

#### T17.01 Creator journey end-to-end tests
Milestone M8 (grows with each milestone). Depends on the specs each step uses.

Build
- A Playwright journey for the eight steps in `phase-one.md` section 7.1: sign up, create a page and slug and theme, add links and a newsletter signup and a booking block, customize and publish, build a quiz and place it, connect Google Calendar and set availability, send a first issue, subscribe to the paid plan.
- Provider test modes: Dodo test mode, a Google test user, and a mail catcher for email. No mocks of our own code.
- Runs on release and nightly. A flaky test policy: a flaky test is fixed or quarantined with an owner within a set time.

Acceptance
- The whole journey passes on a clean environment with real flows.

Tests
- The journey is the test.

Decisions needed
- S17 probes: devices and browsers, test data.

#### T17.02 Visitor journey end-to-end tests
Milestone M8. Depends on the specs each step uses.

Build
- A Playwright journey for section 7.2: open the page with an Instagram in-app browser user agent, take the quiz and enter an email, receive and click the confirmation, receive the welcome email with a booking link, book a free session and receive the invite and a reminder, receive the next newsletter issue.
- Email checks read from the mail catcher, and time-based steps use controllable time in the test environment.

Acceptance
- The visitor journey passes end to end with consent recorded and every email received once.

Tests
- The journey is the test.

Decisions needed
- None beyond S17 probes.

#### T17.03 Non-functional test suite
Milestone M0 and ongoing. Depends on T01.07.

Build
- Suites run in CI or nightly with thresholds from config: speed budget (Lighthouse), accessibility (axe on every screen), browser and in-app compatibility matrix, security headers, rate limit abuse tests for each protected route (PLT-03), email authentication checks, and availability monitor checks.
- A report listing each non-functional requirement from `phase-one.md` section 10 and its current result.

Acceptance
- A failing threshold fails the build or opens an alert, as set per suite.

Tests
- The suites themselves, plus one deliberate failure per suite to prove it can fail.

Decisions needed
- S3-3 the targets.

#### T17.04 Completeness and traceability checks
Milestone M0 and ongoing. Depends on T01.06.

Build
- A script that checks: every table in `phase-one.md` section 8 exists with an owning ticket, every event in the catalog is emitted by at least one test, every template in the email table has a trigger, every route in `routes.ts` has a file, every config key is used, and every requirement ID appears in a ticket's "Requirements" line (the traceability table in section 23 of this file).
- Runs in `pnpm verify` or CI.

Acceptance
- Adding a requirement or a table without an owner fails the check.

Tests
- Tests that remove an owner and expect failure.

Decisions needed
- None.

#### T17.05 Scope guard, decision log, and documentation sync
Milestone M0 and ongoing. Depends on T01.02.

Build
- A decision log file where each answered grilling question is recorded with its ID, answer, date, and who decided. Tickets reference it.
- A scope guard check (ast-grep or a script) that fails on phase-two terms in code: store, product checkout, payout, WhatsApp, Instagram DM, unified inbox, public API, AI, directory.
- A documentation sync procedure: when a decision changes scope, update `phase-one.md`, `prd.md`, `feature.md`, `techstack.md`, `architecture.md`, and `opensource.md` in the same change. `phase-one.md` wins for phase one.
- The extras (22) approval record, a risk register reviewed on a set cadence, and the definitions of ready for beta and done for a ticket.

Acceptance
- Every ticket's "Decisions needed" item either links to a logged decision or the ticket is not started.
- The scope guard fails on a deliberate phase-two term.

Tests
- Tests for the scope guard and the decision log format.

Decisions needed
- S17-2 which extras are approved, S17 probes on cadence and definitions.

---

## 23. Requirement traceability

Every requirement ID in `phase-one.md` and the tickets that build it. A requirement is done only when all its tickets are done.

| Requirement | Tickets |
|---|---|
| ACC-01 | T04.01, T04.02, T05.05 |
| ACC-02 | T04.04 |
| ACC-03 | T04.05 |
| ACC-04 | T04.03, T05.05, T05.06 |
| ACC-05 | T04.06, T04.07, T05.06, T15.07 |
| ACC-06 | T04.08 |
| PGE-01 | T07.01, T07.02, T07.11 |
| PGE-02 | T06.01, T06.03, T06.05, T06.06, T06.07, T06.08, T06.09, T06.12 |
| PGE-03 | T06.03, T06.10 |
| PGE-04 | T06.05, T06.11 |
| PGE-05 | T07.07 |
| PGE-06 | Deferred, no ticket (only needed if a free plan is added after launch) |
| PGE-07 | T07.05, T07.06, T15.04 |
| PGE-08 | T07.08 |
| PGE-09 | T06.08 |
| PGE-10 | T06.01, T06.02 |
| PGE-11 | Deferred, no ticket (needs a separate design) |
| PGE-12 | T07.03, T14.02 |
| PGE-13 | T07.03 |
| PGE-14 | T07.04, T02.05 |
| PGE-15 | T07.09, T07.02 |
| PGE-16 | T07.10, T07.02 |
| CUS-01 | T08.01 |
| CUS-02 | T08.02 |
| CUS-03 | T08.03 |
| CUS-04 | T08.04 |
| CUS-05 | T08.05 |
| CUS-06 | T08.06 |
| CUS-07 | T08.07 |
| CUS-08 | T08.08 |
| CUS-09 | T06.04 |
| CUS-10 | T08.09, T08.10 |
| CUS-11 | T08.11 |
| CUS-12 | T08.05 |
| NWS-01 | T10.02 |
| NWS-02 | T10.01, T10.03 |
| NWS-03 | T10.01, T10.04 |
| NWS-04 | T10.05 |
| NWS-05 | T10.06, T10.16, T10.17, T10.18, T10.19, T10.20, T10.21, T10.22, T10.23, T10.24, T10.25, T10.26, T10.27 |
| NWS-06 | T10.07, T10.24 |
| NWS-07 | T09.06 |
| NWS-08 | T09.05 |
| NWS-09 | T10.09 |
| NWS-10 | T10.08 |
| NWS-11 | T10.10 |
| NWS-12 | T10.11 |
| NWS-13 | T10.14 (stretch) |
| NWS-14 | T10.15 (stretch) |
| NWS-15 | T10.12 |
| MSG-01 | T09.02 |
| MSG-02 | T09.01, T09.03 |
| MSG-03 | T09.04 |
| MSG-04 | T09.05 |
| MSG-05 | T09.07 |
| QZ-01 | T11.02 |
| QZ-02 | T11.03 |
| QZ-03 | T11.05 |
| QZ-04 | T11.05 |
| QZ-05 | T11.04 |
| QZ-06 | T11.06 |
| QZ-07 | T11.01 |
| QZ-08 | T11.07 |
| QZ-09 | T11.08 (stretch) |
| BKG-01 | T12.01, T12.02, T12.04 |
| BKG-02 | T12.03, T12.04 |
| BKG-03 | T12.05, T12.06 |
| BKG-04 | T12.07 |
| BKG-05 | T12.08 |
| BKG-06 | T12.03, T12.08 |
| BKG-07 | T12.09 |
| BKG-08 | T12.10 |
| BKG-09 | T12.01, T12.07 |
| BKG-10 | T12.03, T12.07 |
| BKG-11 | T12.11 |
| BKG-12 | Not required for phase one, no ticket |
| ANL-01 | T14.01 |
| ANL-02 | T14.05, T14.07 |
| ANL-03 | T14.02, T14.03, T14.06 |
| ANL-04 | T14.04 |
| ANL-05 | T14.08 |
| ANL-06 | T14.09 |
| BIL-01 | T13.01 |
| BIL-02 | T13.01 |
| BIL-03 | T13.03, T13.08 |
| BIL-04 | T13.02 |
| BIL-05 | T13.04 |
| BIL-06 | T13.05 |
| BIL-07 | T13.01 |
| BIL-08 | T13.06, T13.08 |
| BIL-09 | T13.07 |
| BIL-10 | T15.05 |
| BIL-11 | T13.09 (stretch) |
| ADM-01 | T15.01, T15.02, T15.03 |
| ADM-02 | T15.04 |
| ADM-03 | T15.06, T15.07 |
| ADM-04 | T15.05 |
| ADM-05 | T10.13 |
| LOC-01 | T05.15 |
| LOC-02 | T05.15 |
| LOC-03 | T05.15, T05.16 |
| LOC-04 | T05.15, T05.16 |
| PLT-01 | T05.17 |
| PLT-02 | T03.05 |
| PLT-03 | T02.06 |

## 24. Table ownership

Every table from `phase-one.md` section 8 and the ticket that creates it.

| Table | Ticket |
|---|---|
| user, session, account (and verification) | T04.01 |
| page | T06.01 |
| page_version | T06.01 |
| short_link, click_count | T07.03 |
| assets | T06.11 |
| subscribers, subscriber_tags, consents, signup_forms | T10.01 |
| issues | T10.06 |
| issue_sends | T10.07 |
| messages | T09.02 |
| email_events, suppressions | T09.05 |
| quizzes, quiz_versions, quiz_responses | T11.01 |
| event_types, availability_rules, availability_overrides | T12.01 |
| calendar_connections | T12.01 |
| bookings, booking_answers | T12.01 |
| billing_customers, billing_subscriptions | T13.01 |
| webhook_events, settings, job_runs | T03.02 |
| events | T14.01 |
| abuse_reports | T07.06 (queue UI in T15.04) |
| audit_log | T15.01 |
| entitlement_overrides | T15.05 |
| policy versions and acceptances | T15.06 |

## 25. Event ownership

Every event from `phase-one.md` section 11 and the ticket that emits it. T14.01 owns the catalog and logging function.

| Event | Emitted by |
|---|---|
| page_viewed, block_viewed | T14.05 |
| link_clicked | T14.02 (recorded by T07.03) |
| signup_started | T10.02 |
| subscriber_pending, subscriber_confirmed | T10.03 |
| welcome_sent | T10.05 |
| issue_sent | T10.07 |
| email_clicked | T10.09 |
| unsubscribed | T09.06 |
| email_delivered, email_bounced, email_complained | T09.05 |
| quiz_started, question_answered, quiz_completed, result_viewed | T11.04 |
| email_gate_passed | T11.05 |
| result_cta_clicked | T11.03 |
| slot_viewed | T12.08 |
| booking_created | T12.07 |
| booking_rescheduled, booking_cancelled | T12.10 |
| reminder_sent | T12.09 |
| checkout_started | T13.03 |
| subscription_activated, subscription_changed, subscription_cancelled, payment_failed | T13.05 |
| account_created | T04.01 |
| onboarding_step_completed | T04.05 |
| page_published | T07.02 |
| calendar_connected | T12.05 |
| plan_limit_reached | T13.01 |

## 26. Build order

The order tickets are built in, grouped by milestone. Inside a milestone, follow each ticket's "Depends on" line.

| Milestone | Tickets |
|---|---|
| M0 Foundation | T01.01 to T01.08, T02.01 to T02.07, T03.01 to T03.08, T04.01, T04.03, T05.01 to T05.06, T05.15, T05.18, T13.01 |
| M1 Pages | T06.01 to T06.07, T06.09 to T06.13, T04.04, T07.01 to T07.05, T07.07 to T07.10, T14.01 to T14.04 |
| M2 Customization | T08.01 to T08.12, T04.05, T04.08, T05.07 |
| M3 Email, signup, and public utility pages | T09.01 to T09.07, T04.02, T06.08, T07.06, T07.11, T05.08, T05.16, T05.17, T10.01 to T10.05, T14.05, T14.06 |
| M4 Newsletter | T10.06 to T10.13, T10.16 to T10.27, T10.14 and T10.15 if stretch is approved |
| M5 Quizzes | T11.01 to T11.07, T11.08 if approved |
| M6 Booking | T12.01 to T12.11, T14.07, T14.08 |
| M7 Billing | T13.02 to T13.08, T13.09 if approved |
| M8 Trust and launch | T15.01 to T15.07, T05.09 to T05.14, T04.06, T04.07, T14.09, T16.01 to T16.07, T17.01 to T17.05 (T17 grows from M0) |

## 27. Notes for the person using this file

- Tickets that say "Decisions needed" cannot be started until the matching grilling answers exist in the decision log (T17.05).
- A few tickets own work that `phase-one-specs.md` placed in a different spec. The abuse report table is created in T07.06 so the visitor report button works at M3, and the queue screen is T15.04.
- Stretch tickets (T10.14, T10.15, T11.08, T13.09) are built only if you approve them.
- Requirements PGE-06, PGE-11, and BKG-12 have no tickets on purpose.
- Section 28 lists canvas screens that are not in the plan. They are candidate tickets, not approved, and are built only after you decide.
- Where a ticket says "as decided", the grilling must give the actual answer before the ticket is built, and the answer is written into the ticket.

---

## 28. Canvas items beyond the current plan

These come from comparing the design canvas with this file. They are not part of phase one as `phase-one.md` defines it. They stay out until you decide, in the grilling, whether each one is in phase one, later, or dropped. Each candidate ticket is written so it can be built if approved. Questions are in `phase-one-specs.md` section 13 (SC-1 to SC-13).

### 28.1 Canvas screens and where they stand

| Canvas screen | Current status in the plan | Candidate tickets |
|---|---|---|
| Custom domains | Deferred (PGE-11). The design uses one origin with path-based slugs | C01 |
| Pixels | An unapproved extra (extra 14). Conflicts with the zero-JavaScript default | C02 |
| Landings (creator landing pages) | Not planned. Related to extras 1 and 9 and to sections (CUS-06) | C03 |
| Queues (scheduled sends, link go-lives, form open and close) | Not planned. Scheduling exists per feature, with no combined view | C04 |
| Referrals | An open question (S13-6, extra 19) | C05 |
| Meetings as a calendar-style scheduler | Booking exists (spec 12). The calendar view is new | C06 |
| Pages (multiple pages in one account) | A basic pages list exists (T06.02) | C07 |
| Form editor (Typeform-style) | An unapproved extra (extra 17). Only the signup form and contact form exist | C08, C09, C10, C11 |

### 28.2 Candidate tickets (not approved)

#### C01 Custom domains for pages
Not in phase one until approved. Requirement PGE-11. Depends on T07.01, T07.02, T03.07.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Domain management screen in the page settings: add a domain, see the DNS records to create, and see verification status (pending, active, failed).
- Hostname routing in the Cloudflare Worker: map a hostname to a page, issue and renew TLS automatically (Cloudflare for SaaS custom hostnames or an equivalent chosen by an ADR), and use a per-host cache key.
- Canonical URL, sitemap, share image, and QR codes use the custom domain. The default slug URL redirects to the custom domain or stays alive, as decided.
- Short links work on the custom domain (`/l/{code}`).
- Ownership verification by a DNS record to prevent domain takeover. Removal, expiry, and DNS failure handling.
- Entitlement gating and the number of domains per page or per account, as decided.

Acceptance
- A verified domain serves the page over HTTPS with the right canonical URL.
- An unverified or removed domain serves nothing for that page.
- Another creator cannot claim a domain already verified by someone else.

Tests
- Tests for hostname routing, verification states, cache key separation, and takeover attempts.

Decisions needed
- SC-1. This changes the one-origin design, so it needs an ADR and a change to `architecture.md`.

#### C02 Tracking pixels
Not in phase one until approved. Extra 14. Depends on T07.01, T05.09.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Per-page pixel settings for the providers chosen in the grilling (for example Meta, Google Analytics, TikTok), with an id field each and validation of the id format.
- Loading only when configured, and only after visitor consent where the law requires it, through a consent control on public pages.
- A Content Security Policy that allows only the chosen provider hosts, and a rule that creators cannot paste arbitrary scripts here.
- Events sent to the pixel for page view, link click, and signup as decided.
- Entitlement gating.

Acceptance
- A page with no pixel configured still ships no extra JavaScript.
- A configured pixel does not load before consent where consent is required.
- The speed budget is checked with a pixel enabled.

Tests
- Tests for consent gating, CSP, and the page weight check.

Decisions needed
- SC-2. The zero-JavaScript default and the speed budget conflict with pixels, so the grilling must accept a tradeoff.

#### C03 Creator landing pages
Not in phase one until approved. Extras 1 and 9. Depends on T06.02, T08.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A landing page type created from the Pages screen, built from sections (hero, benefits, signup, quiz, booking, FAQ, testimonials) with its own slug and SEO.
- Starter landing templates (number and look decided in the grilling), including a waitlist or launch variant.
- A conversion goal per landing (signup, booking, or quiz) and a conversion rate in analytics.

Acceptance
- A creator can create a landing page from a template and publish it at its own slug.
- The landing page reports views and its conversion goal.

Tests
- Tests for template creation, publishing, and the goal metric.

Decisions needed
- SC-3. Whether a landing is a separate type or just a page built with sections.

#### C04 Scheduled queue view
Not in phase one until approved. Depends on T10.07, T08.10, T06.10, T03.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A dashboard screen listing every upcoming scheduled item for the creator: newsletter sends, scheduled page publishes, block start and end times, and form open and close times (if C11 ships).
- Each row shows the item, the type, the time in the creator's time zone, the status (scheduled, running, done, failed), and actions (reschedule, cancel, send now) that call the owning feature.
- A read model over the existing schedule records, built as a query or a view. No second scheduling engine.
- Failed items show the reason and a retry where allowed.

Acceptance
- Every scheduled item from the supported features appears once with the right time.
- Cancelling from the queue cancels the underlying job.

Tests
- Tests that seed each scheduled type and assert one row each, plus cancel and reschedule tests.

Decisions needed
- SC-4. What counts as a queue item, and whether a single table is needed.

#### C05 Referrals
Not in phase one until approved. Extra 19. Depends on T13.03, T04.01.

Build (version for creators referring creators)
- A personal referral link per creator, attribution stored at sign-up, and a rule for when a referral counts (for example the referred creator's first paid month).
- Rewards through Dodo discount codes or credits as the grilling decides, with fraud rules (no self-referral, one reward per referred creator).
- Referrals screen: the link, referred creators and their status, rewards earned and applied.
- Events for referral signup and reward.

Acceptance
- A signup through a referral link is attributed and rewarded once under the rules.
- Self-referrals are rejected.

Tests
- Tests for attribution, reward timing, and abuse cases.

Decisions needed
- SC-5. Which referral model is meant (creators referring creators, or subscribers referring subscribers). If subscribers, this ticket is rewritten and depends on spec 10.

#### C06 Meetings calendar scheduler view
Not in phase one until approved. Depends on T12.02, T12.06, T12.11.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A calendar view (day, week, month, and an agenda list on mobile) inside the Booking area showing bookings, availability, and busy blocks from the connected calendar.
- Actions from the view as decided: open a booking, cancel or reschedule, add a manual blocked time, and create a booking by hand.
- Time zone shown clearly. A list alternative for accessibility.

Acceptance
- Bookings and busy times appear at the right times in the creator's time zone.
- Every action in the view matches the same action in the bookings list.

Tests
- Rendering tests across time zones and daylight saving, and Playwright tests of the actions.

Decisions needed
- SC-6. Whether drag to reschedule and manual bookings are included.

#### C07 Pages screen (multi-page management)
Not in phase one until approved. Extends T06.02. Depends on T06.02, T07.08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A richer Pages screen: cards with a preview thumbnail, status, URL, views and clicks, last published, and quick actions.
- Per-page settings (slug, language, SEO, default forms), duplicate, archive, sort and filter, and starter templates when creating a page.
- Plan limits on the number of pages if the grilling adds any.

Acceptance
- A creator manages several pages from one screen and sees each page's status and basic numbers.

Tests
- Playwright tests for each action.

Decisions needed
- SC-7. The exact contents of the canvas Pages screen.

#### C08 Forms data model and forms list
Not in phase one until approved. Extra 17. Depends on T03.01, T05.04.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Tables: `forms` (owner, title, slug, status, open and close rules, settings), `form_versions` (definition JSON: fields, display mode, thank you screen), `form_responses` (version, answers, created, submitter info, linked subscriber).
- Field types as decided (for example short text, long text, email, phone, number, single choice, multiple choice, dropdown, date, rating, consent checkbox).
- Forms list screen: name, type, status (draft, open, closed), responses count, last response, and actions.
- The signup form and contact form relate to this model as decided.
- Limits and an entitlement on the number of forms.

Acceptance
- A form and its versions can be created, listed, and archived.
- Responses always reference the version answered.

Tests
- Schema, versioning, and list tests.

Decisions needed
- SC-8. Whether the signup form becomes a kind of form.

#### C09 Form editor
Not in phase one until approved. Extra 17. Depends on C08.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A Typeform-style editor: add, reorder, and configure fields, required flags, helper text, validation rules, optional logic (skip rules) as decided, display mode (one question at a time or all on one page), thank you screen or redirect, preview.
- Draft autosave and publish creating a version.
- Notification email settings for new responses.

Acceptance
- A creator builds a multi-field form, previews it, and publishes it.
- Validation rules are enforced on the server.

Tests
- Editor and validation tests.

Decisions needed
- SC-8. Field types, logic, and display modes.

#### C10 Form runtime page and block
Not in phase one until approved. Extra 17. Depends on C08, T06.09, T05.08, T02.06.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- A page block and a standalone page `/{slug}/form/{form}` using one definition.
- Small client script, keyboard and screen reader support, server-side validation, bot protection, rate limits.
- Optional creation of a subscriber with consent from an email field, through the signup service.
- Events for view, start, and submit.

Acceptance
- A visitor submits the form from the block and from the standalone page and the response is stored.
- Spam is limited.

Tests
- Playwright tests of both views and API tests.

Decisions needed
- SC-8.

#### C11 Form responses and open/close rules
Not in phase one until approved. Extra 17. Depends on C10, T03.05.

Canvas
- Open the canvas screens listed for this ticket in `docs/canvas/INDEX.md` before grilling and before building. The canvas decides layout, controls, states, and copy (rule 16). Record what the canvas adds under "Canvas details" in the decision log.

Build
- Responses screen: table with search and filters, a response detail view, delete, and CSV export.
- Open and close rules: manual, scheduled start and end through jobs, and a response limit. Closed forms show a clear message.
- Retention and privacy rules for responses and a data deletion path.
- Notification emails to the creator.

Acceptance
- A form opens and closes at the scheduled times and stops accepting responses when closed or full.
- A creator can export all responses.

Tests
- Tests for rule evaluation, scheduled jobs, and export.

Decisions needed
- SC-8, SC-4 (form open and close in the queue view).

### 28.3 Details inside screens that already exist

These are on the canvas but their exact content is not in this file. Each affected ticket has a "Canvas detail pending" line. The shared sidebar and the admin Overview screen are already added to T05.02 and T15.01.

| Canvas detail | Ticket to extend | What is still needed |
|---|---|---|
| Public page desktop split layout | T07.01, T08.04 | What the split looks like, whether it is the default or an option, and the mobile layout |
| Shared sidebar component | T05.02, T05.04, T15.01 | Added. Confirm its states and behavior |
| Forms list with fields, responses, and open/close rules | C08 to C11 | Approval (SC-8) |
| Page editor rail with nine tabs: Blocks, Themes, Colours, Fonts, Backdrop, Buttons, Layout, Effects, Advanced | T06.03, T08.12 | Tab names added from the screenshot. The controls inside each design tab come from the canvas screens |
| Newsletter editor: 12 block types, a format toolbar, and checks | T10.16 to T10.27 | Added from the screenshot. Still needed: the Layouts and Design tab contents (S10-12) |
| Admin Overview and Platform health | T15.01 | The contents of Overview. Platform health is already in T15.01 |
