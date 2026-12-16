# Spec 4 — Auth and accounts

Status: ready-for-agent
Category: enhancement
Source requirements: `ACC-01` to `ACC-06`
Source decisions: `.scratch/stack-reconciliation/decisions_H.md` D182–D203 (the settled Spec 4 range), plus inherited D7, D10, D24, D44, D46–D48, D60, D67, D73, D81, D83–D88, D95–D96, D102–D105, D108–D111, D118–D119, D124, D126–D135, D138–D142, D146–D147, D151, D153–D155, D159, D162–D164
Architecture: `docs/ARCHITECTURE.md` §4.2–4.5, §4.7–4.8, §5.1–5.5, §7, §9
Implementation ticket: `.scratch/spec-4-auth-accounts/issues/01-spec-4-auth-accounts.md`
Milestone: M0
Depends on: Spec 1, Spec 2, and Spec 3 (landed on `dev` at `00262e4` / `fa246eb`; O-S2-01 and O-S3-01..O-S3-08 remain open infra/owner verifications)
Builds: `@saas/auth` Better Auth + Drizzle configuration, role/ownership enforcement helpers, Postgres auth/page/slug/export tables + migration, Fastify `/api/auth/*` mount with Origin CSRF and Upstash rate limiting + Turnstile, oRPC account/onboarding/slug/session/2FA/deletion/export procedures, Inngest account deletion & data export jobs, private R2 export adapter, server-side ID-only PostHog analytics, and `apps/web` auth, consent, XState onboarding, and account settings routes.

## 0. How to read this spec

### 0.1 The decision source

The working decision log for this workspace is `.scratch/stack-reconciliation/decisions_H.md` (and synced in `.scratch/stack-reconciliation/decisions.md` from Round 15 onward). A decision row wins over `phase-one-specs`, `docs/ARCHITECTURE.md`, and this spec. If two rows answer the same question, the higher decision ID wins unless the lower row explicitly notes an amendment.

The Spec 4 decision frontier (`D182`–`D203`) is empty. Every product question (`S4-1` to `S4-5`), probe, and downstream branch from Rounds 15–16 is closed. If implementation discovers a missing product value, stop and record an open item in `decisions_H.md` naming `01-spec-4-auth-accounts`; never invent a literal.

### 0.2 What is fixed before this spec

- **Node 26 and pnpm 12.8.1** (D60). Strictness lives in `tsconfig.base.json` (D38).
- **Cookie-only auth everywhere** (D133, D185). No `bearer()` plugin, no `isPreviewHost`, no `authorization` CORS header, no `Domain=.splashh.me` cookie attribute.
- **Database ownership & migrations** (D10, D124, D127, D139). Only `@saas/db` configures `pg`/Drizzle; only `apps/api` imports `@saas/db`. Primary keys use Postgres `uuidv7()` defaults (`generateId: false` in Better Auth). Migrations are generated via `drizzle-kit generate` only and never hand-edited.
- **Package boundaries** (`.dependency-cruiser.cjs`, D39, D147). `@saas/api-contract` stays browser-safe (`z.strictObject` everywhere). `apps/web` and `apps/marketing` must never import `@saas/db`, `@saas/auth`, `@saas/email`, or `@saas/security`. Better Auth tables stay private behind `@saas/db` / `@saas/auth`.
- **No stubs or internal mocks** (D67, D73). Clear `"stub": true` on `@saas/auth` only when every acceptance test and its 100% Stryker mutation gate pass. (`apps/web` retains `"stub": true` until Spec 5 delivers `@saas/ui` and the i18n layer.)
- **Real boundaries in tests** (D73, D138, D146). Database tests hit real Postgres 18 (`TEST_DATABASE_URL`, no skips). Rate-limit tests hit the Upstash Redis HTTP shim. Job handshake tests hit the real Inngest handler. MSW is allowed only for external third-party HTTP (Turnstile, Resend, Google OAuth, PostHog, R2 error/presigned flows where applicable).

### 0.3 Precedence

1. `.scratch/stack-reconciliation/decisions_H.md` (newest row for the topic).
2. `docs/ARCHITECTURE.md`.
3. Source spec/tickets (`phase-one-specs (3).md` Spec 4).
4. This spec and its implementation ticket.

## 1. Problem

Spec 3 delivered the database pool, platform tables (`webhook_events`, `settings`, `job_runs`), Fastify server, oRPC skeleton (`system.info`), webhook pipeline, Inngest worker, and observability. However, the platform has no users, no authentication, no sessions, no onboarding, no slug ownership, and no account lifecycle:

- `packages/auth` is `stub: true`. `index.ts` exports only `isPreviewHost` (which D133 and D185 superseded and dropped), and `roles.ts` defines only pure types (`RequireRole`, `RequireOwner`) without runtime enforcement helpers.
- `packages/db` has no `user`, `session`, `account`, `verification`, `two_factor`, `pages`, `slug_claims`, `data_exports`, or `reauth_challenges` tables.
- `apps/api` mounts `/health`, `/api/rpc`, `/api/inngest`, and `/api/webhooks/*`, with no `/api/auth/*` handler (D154), no Turnstile guard on auth endpoints, no auth rate-limiter wiring, no slug/onboarding/account/2FA/export/deletion procedures, no private R2 export adapter, and no PostHog server-side client.
- `packages/config/routes.ts` has no `/api/auth` entry and no `app` routes for sign-in, sign-up, reset password, onboarding, consent, reactivation, or account settings.
- `apps/web` renders a single placeholder `<h1>Dashboard</h1>` with no router, no TanStack Query provider, no oRPC/Better Auth client, no Turnstile widget, and no XState onboarding machine (`xstate` and `@xstate/react` are not yet installed).

Without Spec 4, no creator can register, claim a `/@{slug}`, manage 2FA or sessions, export or delete their data, or resume onboarding—blocking Specs 6, 7, 8, 10, 11, 12, 13, 14, and 15.

## 2. Solution

When Spec 4 is done:

- **`@saas/db`** owns the Better Auth tables (`user`, `session`, `account`, `verification`, `two_factor`), the minimal `pages` table (preserving D7's 1:N `user` → `page` model), `slug_claims` (single namespace for active claims and 30-day cooldowns), `data_exports`, and `reauth_challenges`, plus generated migration `0001_auth_accounts.sql` and scoped query helpers (`ownedBy` enforced everywhere).
- **`@saas/auth`** removes `isPreviewHost`, configures Better Auth with `@better-auth/drizzle-adapter` (`generateId: false`), email+password (15–128 chars, local blocklist, no email verification gate), Google OAuth (strict pre-hijack protection against unverified password accounts), `admin` plugin (`creator` default, `admin` role, impersonation disabled), `twoFactor` plugin (TOTP + hashed recovery codes), Upstash `secondary-storage` for rate limits (`limits.rate.auth`), signed `cookieCache` (5 min), 30-day rolling sessions, and exports runtime `requireRole`, `requireOwner`, and session/freshness helpers—with Stryker mutation at 100%.
- **`@saas/config`** adds `routes.api.auth`, `routes.app.*` auth/onboarding/settings paths, `limits.auth` (reset token TTL 60 min, recent-auth window 10 min, slug cooldown 30 days, export throttle 24h, export download link TTL 24h, slug check rate limit 30/min), and password length bounds (`15`–`128`).
- **`@saas/api-contract`** declares strict Zod v4 contracts (`z.strictObject`) for onboarding, slug availability & claiming, session/profile/timezone/consent updates, 2FA policy/freshness challenges, account reactivation, data export requests/status, account deletion requests, and shared `Role`/`SessionView` DTOs so `apps/web` never imports `@saas/auth`.
- **`apps/api`** mounts `/api/auth/*` with Origin-based CSRF protection, Turnstile verification on sign-up/sign-in/reset, security-notice emails via Resend REST, server-side ID-only PostHog tracking (`POSTHOG_API_KEY` / `POSTHOG_HOST`), oRPC procedures enforcing `requireRole`/`requireOwner` and 10-minute live session freshness, a private R2 export adapter (`@aws-sdk/client-s3` + presigner), a new `exportAccountData` Inngest function, and a daily `purgeDeletedAccounts` step in `maintenance`.
- **`apps/web`** implements React Router data routes, TanStack Query + oRPC client + Better Auth browser client, Turnstile integration, 5-step XState onboarding persisted on `user`, blocking post-OAuth 18+/Terms consent gate, blocking 14-day deletion-grace reactivation screen, and account settings (profile/timezone, email/password, Google link/unlink, TOTP 2FA + recovery codes, active sessions + sign out all other devices, data export, account deletion) with all user-facing strings sourced from `src/messages/en.ts`.

## 3. Current state

### 3.1 Inventory

| Area                      | What exists today                                                                                                                                                                                                                                                                                                       | Consequence for Spec 4                                                                                                                                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@saas/auth`              | `index.ts` exports `isPreviewHost`; `lib/preview.ts` + `tests/preview.test.ts`; `roles.ts` has pure types (`Role`, `CAPABILITIES`, `can`, `RequireRole`, `RequireOwner`); `stryker.config.mjs` (100% gate); `better-auth@^1.7.29`, `@upstash/redis@^1.41.1`; `stub: true`                                               | Remove `isPreviewHost` + tests; implement Better Auth config, session/freshness helpers, runtime `requireRole`/`requireOwner`, and retarget Stryker to 100% over `lib/**/*.ts`. Keep `roles.ts` pure or move shared DTOs to `@saas/api-contract`. |
| `@saas/db`                | `0000_platform.sql` (`webhook_events`, `settings`, `job_runs`); `ownedBy`, `pool`, `retry`, `seed-guard`; `drizzle.config.ts` (`casing: "snake_case"`); `stub: false`                                                                                                                                                   | Add auth schema, `pages`, `slug_claims`, `data_exports`, `reauth_challenges`, scoped repositories, `0001_auth_accounts.sql`, and real-Postgres tests.                                                                                             |
| `@saas/config`            | `site`, `plans`, `routes` (`home` + Spec 3 API routes), `limits` (`rate.auth`, `deletionGraceDays: 14`, `exportHours: 1`), `defaults` (`turnstile`), `validateSlug` + `RESERVED_SLUGS`                                                                                                                                  | Add auth/account routes, `limits.auth` (password bounds, reset TTL, freshness window, slug cooldown, export limits, slugCheck rate limit).                                                                                                        |
| `@saas/security`          | `verifyTurnstile`, `honeypotIsClean`, `newToken`, `safeEqual`, `encrypt`/`decrypt`, `createUpstashCheck`, `scrubSensitive`                                                                                                                                                                                              | Reuse `verifyTurnstile`, `newToken`, `safeEqual`, `createUpstashCheck`, `scrubSensitive`. Add password-blocklist helper or keep pure blocklist check in `@saas/auth` (no raw `node:crypto` outside `@saas/security`).                             |
| `@saas/api-contract`      | `system.info` + `errorCodeSchema`; `strict-objects.test.ts` rejects `z.object`; `stub: false`                                                                                                                                                                                                                           | Add `auth`/`account`/`onboarding`/`slug` oRPC contracts and shared `Role`/`SessionState` schemas.                                                                                                                                                 |
| `apps/api`                | Fastify (`server.ts`), `env.ts`, `jobs/functions.ts` (`maintenance`, `processWebhookEvent`), `webhooks`, `observability/sentry.ts`, `cache/purge.ts`; `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` + `better-auth` already installed; `stub: false`                                                           | Mount `/api/auth/*`, wire Origin CSRF + Turnstile + security notices, add oRPC procedures, add R2 export adapter, add `exportAccountData` + `purgeDeletedAccounts` jobs, add optional PostHog env + client.                                       |
| `apps/web`                | Minimal `main.tsx` + `app.tsx`; `env.ts` (`VITE_API_URL`, `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE`); `index.html` (`noindex, nofollow`); `wrangler.jsonc` (`preview_urls: false`); `react-router`, `@tanstack/react-query`, `@orpc/client`, `@orpc/react-query`, `react-hook-form`, `zod`, `ky` installed; `stub: true` | Add `VITE_TURNSTILE_SITE_KEY` (optional), install `xstate` + `@xstate/react` (plus ZIP/PostHog deps in `apps/api`), add React Router routes, XState onboarding machine, auth/consent/reactivation/settings views, and `src/messages/en.ts`.       |
| `.dependency-cruiser.cjs` | Enforces `no-server-packages-in-web` (`apps/web` cannot import `packages/(db                                                                                                                                                                                                                                            | auth                                                                                                                                                                                                                                              | email | security)`) and `auth-tables-are-private` (`apps/`cannot import`packages/db/lib/schema/auth.ts`) | Keep both boundaries intact! Expose auth schema to `@saas/auth` via `@saas/db` root entry (and guard that entry from `apps/`), and place shared role/session types for `apps/web` in `@saas/api-contract`. |

### 3.2 Gaps this spec closes

| Gap                          | Today                                                   | Settled by                                                                                                                   |
| ---------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Auth engine & sessions       | `packages/auth` is a stub with obsolete `isPreviewHost` | D185, D187–D190: Better Auth Drizzle adapter, cookie-only, 30d rolling + 5m `cookieCache`, no `bearer()`.                    |
| 2FA & recent auth            | None                                                    | D183, D196, D202(c): TOTP + recovery codes, mandatory for admins, 10m live session freshness + Google `auth_time`/challenge. |
| Legal consent & countries    | None                                                    | D184, D200: Global sign-up, explicit 18+ & Terms/Privacy recorded on `user`, blocking post-OAuth consent gate.               |
| Password & Google linking    | None                                                    | D188, D189, D197: 15–128 chars, local blocklist, 60m single-use reset + session revocation, strict pre-hijack guard.         |
| Slugs & minimal `pages`      | `validateSlug` exists, no DB tables                     | D191, D201: minimal `pages` + `slug_claims` (30d cooldown), atomic claim, authenticated rate-limited check.                  |
| Guided onboarding            | No XState, no routes                                    | D182, D199: 5-step XState machine persisted on `user`, build/preview free, pay-to-publish in Spec 13.                        |
| Deletion & Data export       | Config durations only (`14d`, `1h`)                     | D192, D193, D202, D203: explicit reactivation gate, daily Inngest hard-delete, real private R2 ZIP export + 24h signed link. |
| Analytics & security notices | PostHog absent (`D135`)                                 | D194, D195, D198: optional server-side ID-only PostHog, plain Resend security notices, welcome email deferred to Spec 9.     |

### 3.3 Verified facts that shape the work

- **`.dependency-cruiser.cjs` `no-server-packages-in-web`:** `apps/web` is forbidden from importing `@saas/auth`, even `@saas/auth/roles`. Any `Role`, `Resource`, `Action`, or session DTO needed by `apps/web` must live in `@saas/api-contract` (or `@saas/config`), while `@saas/auth` retains runtime `requireRole`, `requireOwner`, and `can`.
- **`.dependency-cruiser.cjs` `auth-tables-are-private`:** `apps/` is forbidden from importing `packages/db/lib/schema/auth.ts` directly. `@saas/db` should expose its auth schema tables exclusively through a dedicated root entry point (or factory consumed by `@saas/auth`) and add a dependency-cruiser rule forbidding `^apps/` from importing that entry too, so application routes only go through `@saas/auth` and typed `@saas/db` repositories.
- **Installed dependencies already in `apps/api/package.json`:** `@aws-sdk/client-s3@^3.1184.0`, `@aws-sdk/s3-request-presigner@^3.1184.0`, `better-auth@^1.7.29`, `@upstash/ratelimit@^2.2.4`, `@upstash/redis@^1.41.1`, `ky@^2.2.0`. Not yet installed anywhere: `@better-auth/drizzle-adapter`, `posthog-node`, `xstate`, `@xstate/react`, and a ZIP writer (e.g. `fflate` or `jszip` — verify license/maintenance and document per `AGENTS.md` Dependency intake).
- **`apps/api/src/server.ts` Origin CSRF hook:** Currently checks `!request.url.startsWith(RPC_PREFIX)` (line 221). Spec 4 must extend this exact check to unsafe requests targeting `routes.api.auth()` (`/api/auth/*`) using the same exact `origins` allowlist (`site.urls.app`, `site.urls.marketing`, dev origins) — except browser GET OAuth initiation/callback redirects which are `GET`.
- **`tests/repo.test.ts` and `packages/config/routes.ts`:** Every path declared in `declaredPaths.app` must have a matching route module in `apps/web`, and `declaredPaths.api` must match mounted routes in `apps/api`.
- **`apps/api/tests/jobs/handshake.integration.test.ts`:** Asserts the exact `functionsFound` count (`2` at M0). Adding `exportAccountData` brings `functionsFound` to `3`; update `handshake.integration.test.ts` and `apps/api/AGENTS.md` accordingly.
- **`packages/db/lib/schema/settings.ts`:** `settings.updated_by` is nullable `text` ("no FK until `user` exists"). Either keep it as nullable `text` (since `ops.alerts.neon` is written by a system job with `null`) or keep `updated_by` as `uuid` / `text` without breaking existing rows; keeping `settings.updated_by` untouched avoids breaking existing M0 tests/migrations unless a separate migration alters it.
- **`R2_*` env keys:** Already present as optional in `apps/api/src/env.ts` (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`). No new required boot env vars are needed for R2; missing R2 keys at runtime during export trigger `UPSTREAM_UNAVAILABLE` (D203).

### 3.4 What this spec must not assume

- That `apps/web` has `@saas/ui` components or a full translation library yet (those belong to Spec 5). Use clean, semantic, accessible HTML/CSS primitives (WCAG 2.2 AA labels, keyboard focus, no hardcoded copy in TSX—read from `apps/web/src/messages/en.ts`).
- That Spec 6 (`blocks`), Spec 8 (`themes`), Spec 9 (`@saas/email` templates), or Spec 13 (`billing_subscriptions` / Dodo checkout) exist in code yet. Define clean injected ports for Dodo subscription cancellation (Spec 13) and R2 media purge (Spec 6), and model Steps 3–5 of onboarding as resumable step slots in the XState machine.
- That Docker is running on the developer machine locally; database/integration tests still have zero skips and run in CI against Postgres 18 + Redis shim + Inngest dev server.

## 4. User stories

### 4.1 Authentication, passwords, and Google OAuth (`ACC-01`)

1. As a creator, I can sign up with email and password (15–128 characters, not on the local common-password blocklist), confirm I am 18+ and accept Terms/Privacy, pass Turnstile (when configured), and enter onboarding immediately without an email verification block.
2. As a creator, I can sign up or sign in with Google OAuth, and if I enter through Sign-In as a brand-new user without having checked 18+/Terms, I am gated on a blocking consent screen before claiming a slug or entering the dashboard.
3. As a security reviewer, an attacker cannot pre-hijack a Google user's email by registering an unverified password account first: Better Auth refuses to auto-link Google onto an unverified password account, and rejects password sign-up on an existing Google-only email.
4. As a creator, I can request a password reset (rate-limited + Turnstile-protected), receive a single-use 60-minute link, set a new 15–128 character non-blocklisted password, have all existing sessions across every device invalidated, and be sent back to sign-in.
5. As a creator, I can link or unlink Google OAuth from account settings (blocked from unlinking Google if I have no password set), change my email (requiring recent auth + uniqueness check, notifying my old email), and receive plain security notices on password/email/2FA changes.
6. As a user, my session uses `SameSite=Lax; Secure; HttpOnly` host-only cookies on `api.splashh.me` with 30-day rolling expiry, 5-minute signed `cookieCache`, an active-sessions list, and "Sign out all other devices".

### 4.2 Two-factor authentication and admin security (`ACC-04`)

7. As a creator, I can enroll a TOTP authenticator app, receive one-time recovery codes shown once (stored hashed), sign in with TOTP or a recovery code, regenerate recovery codes, or disable 2FA using recent auth + my enrolled factor.
8. As an admin, TOTP 2FA is mandatory before I can access any admin operation; if I or a creator lose both authenticator and recovery codes, only an audited operator/admin reset after manual verification can clear 2FA.
9. As a passwordless Google-only user performing a sensitive action (export, deletion, email change, 2FA regenerate), the API enforces a live 10-minute recent-auth check (bypassing `cookieCache`), accepting a fresh verified Google `auth_time` or falling back to TOTP or a one-time code emailed to my verified address.

### 4.3 Slugs and guided onboarding (`ACC-02`, `ACC-03`)

10. As an authenticated creator, I can check live slug availability (`validateSlug` + `slug_claims` check, rate-limited per user, returning non-identifying reasons: format/reserved, `"taken"`, or `"cooldown"`).
11. As a creator, claiming my slug atomically inserts my first `pages` row and active `slug_claims` row in one transaction; releasing or renaming a slug places the old slug into a 30-day cooldown (`404` during cooldown, no redirect).
12. As a creator, I progress through a 5-step XState onboarding flow persisted on `user` (`Account & consent` → `Claim slug` → `Theme [skippable]` → `Links [skippable]` → `Subscribe & Publish`), and if I leave and come back on any device, I resume at my saved step.

### 4.4 Account deletion and data export (`ACC-05`)

13. As a creator, requesting account deletion (after recent auth) immediately unpublishes my pages (`404` + Cloudflare purge), invokes the subscription-cancellation port, and starts a 14-day grace period (`deletionScheduledFor`).
14. As a creator signing back in during the 14-day grace period, I see a blocking "Account scheduled for deletion" screen with **Reactivate account** and **Sign out** (enforced by API and UI); reactivation restores access without auto-republishing pages or resuming billing.
15. As an operator, a daily Inngest job atomically claims expired deletion accounts (`deletionScheduledFor <= now()`), runs hard deletion (retaining only hashed suppression proofs and accounting billing records, while keeping `slug_claims` in 30-day cooldown), and never races an explicit reactivation.
16. As a creator, I can request a data export (recent auth required, throttled to 1 per 24 hours); an Inngest job bundles my account/pages/slugs JSON+CSV into a ZIP on private R2 within 1 hour and emails me a 24-hour signed download link (or returns `UPSTREAM_UNAVAILABLE` if R2 is unconfigured).

### 4.5 Analytics & boundaries

17. As a product owner, `account_created` and `onboarding_step_completed` emit server-side via PostHog (`userId` only, no PII) when `POSTHOG_API_KEY` is configured, with zero client JS on public pages.

## 5. Requirement & topic coverage

| Source ID      | Topic                                                                   | How Spec 4 satisfies it                                                                                                                                                              |
| -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ACC-01`       | Email+password, Google OAuth, sessions, cookies, rate limits, Turnstile | Better Auth + Drizzle adapter, cookie-only (`D185`), Turnstile (`D102`/`D159`), Upstash rate limits (`D86`), Origin CSRF (`D133`).                                                   |
| `ACC-02`       | Page slug rules, uniqueness, live availability, reserved words          | `pages` + `slug_claims` with 30-day cooldown (`D191`), authenticated rate-limited check (`D201`), `validateSlug` + `RESERVED_SLUGS` (`D96`).                                         |
| `ACC-03`       | Guided onboarding on XState with progress & resume                      | 5-step XState machine + server-side `onboardingStep`/`onboardingCompletedAt` on `user` (`D182`, `D199`).                                                                             |
| `ACC-04`       | 2FA with TOTP + one-time recovery codes                                 | Better Auth `twoFactor` plugin (`D183`), mandatory for admins, no self-service lockout bypass (`D196`), enrolled factor required to disable (`D202`).                                |
| `ACC-05`       | Data export (≤1h) & account deletion (14d grace)                        | Async Inngest export to private R2 + 24h signed link (`D193`, `D202(b)`, `D203`); immediate unpublish + 14d explicit reactivation + daily atomic hard delete (`D192`, `D202(a)(b)`). |
| `ACC-06`       | Linktree import by URL                                                  | **Explicitly deferred to Spec 6 (`D186`)**; documented in Out of Scope.                                                                                                              |
| `S4-1`, `S4-2` | Build/preview free, pay to publish                                      | `D182`: free editing/preview, `pro` checkout as final pre-publish step in Spec 13.                                                                                                   |
| `S4-3`         | 2FA timing                                                              | `D183`: ship now in Spec 4.                                                                                                                                                          |
| `S4-4`         | Team members (extra 15)                                                 | `D109`: out of phase one (`teamSeats: 1`).                                                                                                                                           |
| `S4-5`         | Launch countries, age, Terms                                            | `D184`, `D200`: global sign-up, 18+ & Terms/Privacy recorded on `user`.                                                                                                              |
| `D135`         | PostHog server-side analytics                                           | `D194`: optional `POSTHOG_API_KEY` / `POSTHOG_HOST`, ID-only `account_created` & `onboarding_step_completed`.                                                                        |

## 6. Implementation decisions

### 6.1 Inherited pins

- `D10`, `D124`, `D127`, `D128`: Neon Postgres 18 `uuidv7()` defaults (`generateId: false`), `casing: "snake_case"` everywhere, generated Drizzle migrations only (`drizzle-kit generate` + `migrate`), pooled `DATABASE_URL` at runtime.
- `D24`, `D84`, `D118`: Email+password + Google OAuth only; `creator` and `admin` roles; Better Auth `admin` plugin with impersonation disabled; `requireRole` / `requireOwner` in `@saas/auth`; CLI admin bootstrap script taking an email and requiring `--confirm` in production.
- `D86`, `D102`, `D159`: Rate limits from `limits.rate.auth` stored in Upstash (`secondary-storage`); Turnstile on sign-up, sign-in, and password reset (fail-open on 2.5s timeout/network error, fail-closed on missing/invalid token when keys exist, off when keys absent).
- `D95`, `D96`, `D133`: Apex `splashh.me`, `app.splashh.me`, `api.splashh.me`; host-only `SameSite=Lax; Secure; HttpOnly` cookies on `api.splashh.me`; exact Origin CSRF on cookie-bearing unsafe routes (`/api/rpc`, `/api/auth/*`).
- `D139`, `D142`, `D162`, `D163`: `ownedBy(userId)` helpers + `no-raw-drizzle` ast-grep rule; creator IANA timezone on `user`; 14-day deletion grace and 1-hour export SLA; Stryker 100% gate on `@saas/auth` and `@saas/db`.

### 6.2 The settled Spec 4 range (`D182`–`D203`)

All 22 decisions in Rounds 15–16 of `.scratch/stack-reconciliation/decisions_H.md` bind this spec directly:

- `D182` (Build before paying; checkout before publish)
- `D183` (Ship TOTP + recovery codes now)
- `D184` (Global sign-up; 18+ & Terms/Privacy recorded on `user`)
- `D185` (Cookie-only sessions; drop `bearer()` & `isPreviewHost`; retarget `@saas/auth` Stryker)
- `D186` (Defer `ACC-06` Linktree import to Spec 6)
- `D187` (No email verification gate at sign-up)
- `D188` (15–128 char password, local blocklist, 60m single-use reset, `revokeSessionsOnPasswordReset: true`)
- `D189` (Google OAuth auto-link on verified emails, settings link/unlink, password required before unlink)
- `D190` (30d rolling sessions, 5m signed `cookieCache`, active-sessions list + sign out all other devices)
- `D191` (Minimal `pages` + `slug_claims` with 30d cooldown, atomic claim/rename, 404 during cooldown)
- `D192` (Immediate unpublish + Dodo cancel on deletion request; 14d sign-in-to-cancel; hard-delete after 14d; creator-only)
- `D193` (Async Inngest export within 1h to private R2 ZIP + 24h emailed link; recent auth + 1/24h throttle)
- `D194` (Optional server-side ID-only PostHog `account_created` & `onboarding_step_completed`)
- `D195` (Defer welcome email to Spec 9; skip per-signup ops alert)
- `D196` (2FA mandatory for `admin`, optional for `creator`, uniform 15–128 char password, audited operator reset only for total lockout)
- `D197` (Refuse auto-linking Google onto unverified password account; reject password sign-up on existing Google-only email)
- `D198` (Immediate email change with recent auth + uniqueness + notice to old email; security notices on password/2FA changes)
- `D199` (5-step XState onboarding persisted on `user`, Steps 1–2 required in M0, Steps 3–5 skippable/resumable)
- `D200` (Sign-Up 18+/Terms checkbox before Google OAuth; blocking post-OAuth consent gate if entering via Sign-In)
- `D201` (Authenticated, per-user rate-limited live slug availability check returning non-identifying reasons)
- `D202` (Explicit reactivation gate on API + UI; daily Inngest hard delete with atomic claim; real private R2 adapter; 10m live recent-auth window with Google `auth_time`/challenge + enrolled factor to disable 2FA)
- `D203` (`UPSTREAM_UNAVAILABLE` if R2 unconfigured during export; locked Spec 4 Done-when checklist)

### 6.3 Database shape (`packages/db`)

#### 6.3.1 Conventions

- All `id` PKs: `uuid("id").primaryKey().default(sql\`uuidv7()\`)`. Never generate IDs in TypeScript.
- All timestamps: `timestamp(..., { withTimezone: true })` in UTC; `createdAt`/`updatedAt` default to `now()`.
- `casing: "snake_case"` on Drizzle schema, runtime client, and `drizzle.config.ts`.

#### 6.3.2 Better Auth tables (`packages/db/lib/schema/auth.ts`, private to `@saas/db` & `@saas/auth`)

- `user`:
  - Standard Better Auth fields (`id` uuid PK `uuidv7()`, `name`, `email` unique text, `emailVerified` boolean default `false`, `image` nullable text, `createdAt`, `updatedAt`).
  - Admin plugin fields (`role` enum/text default `'creator'` checked in `('creator','admin')`, `banned` boolean default `false`, `banReason` text nullable, `banExpires` timestamptz nullable).
  - Two-factor plugin field (`twoFactorEnabled` boolean default `false`).
  - Spec 4 product/lifecycle columns:
    - `timezone` text not null default `'UTC'` (validated IANA zone).
    - `ageConfirmedAt` timestamptz nullable.
    - `termsAcceptedAt` timestamptz nullable.
    - `termsVersion` text nullable (max length checked, e.g. `<= 32`).
    - `onboardingStep` text not null default `'account'` (`check` in `('account','slug','theme','links','publish','completed')`).
    - `onboardingCompletedAt` timestamptz nullable.
    - `deletionRequestedAt` timestamptz nullable.
    - `deletionScheduledFor` timestamptz nullable (`check` ensuring both deletion columns are null together or non-null together with `deletionScheduledFor > deletionRequestedAt`).
    - `deletionClaimedAt` timestamptz nullable (atomic lock column for the daily deletion Inngest job so reactivation vs physical delete can never race).
- `session`: `id` uuid PK, `userId` uuid FK -> `user.id` (`onDelete: 'cascade'`), `token` unique text, `expiresAt` timestamptz, `ipAddress` nullable text (note: do **not** persist raw visitor IP; configure Better Auth `advanced.ipAddress.disableIpTracking: true` or strip IP before insert per D91/D176!), `userAgent` nullable text, `lastVerifiedAt` timestamptz not null default `now()` (tracks last password/TOTP/OAuth `auth_time`/OTP verification—rolling `updatedAt` extensions never bump `lastVerifiedAt` per D202(c)), `createdAt`, `updatedAt`.
- `account`: `id` uuid PK, `userId` uuid FK -> `user.id` (`onDelete: 'cascade'`), `accountId` text, `providerId` text, `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password` (scrypt/Better Auth hash), `createdAt`, `updatedAt`; unique index on `(providerId, accountId)`.
- `verification`: `id` uuid PK, `identifier` text, `value` text, `expiresAt` timestamptz, `createdAt`, `updatedAt`.
- `two_factor`: `id` uuid PK, `userId` uuid FK -> `user.id` (`onDelete: 'cascade'`), `secret` text (encrypted by Better Auth or `@saas/security`), `backupCodes` text, `createdAt`, `updatedAt`.

_(Note on IP privacy D91/D176: configure Better Auth so raw client IPs are not stored in `session.ipAddress`, or pass an empty/null IP extractor into `session` persistence while keeping `request.ip` only for HMAC'd Upstash rate-limit keys!)_

#### 6.3.3 Product & lifecycle tables

- `pages` (`packages/db/lib/schema/pages.ts`, minimal Spec 4 shape):
  - `id` uuid PK (`uuidv7()`), `userId` uuid not null FK -> `user.id` (`onDelete: 'cascade'`), `slug` text not null, `publishedAt` timestamptz nullable (always `null` in M0 until Spec 6/13 publish ships; Spec 4 deletion sets `publishedAt = null` on any existing published rows), `createdAt`, `updatedAt`.
  - Unique index on `slug` (for active pages) and index on `(userId)`.
- `slug_claims` (`packages/db/lib/schema/slug-claims.ts`):
  - `slug` text PK (canonical lowercase, length 3..30).
  - `pageId` uuid nullable FK -> `pages.id` (`onDelete: 'set null'`) — null when released or account deleted.
  - `userId` uuid nullable FK -> `user.id` (`onDelete: 'set null'`) — cleared on account deletion so the cooldown row survives without retaining user PII or FK block (`D191`).
  - `status` enum `slug_claim_status` (`'active' | 'cooldown'`).
  - `claimedAt` timestamptz not null default `now()`.
  - `reusableAt` timestamptz nullable (`check`: `status = 'active'` implies `pageId is not null and reusableAt is null`; `status = 'cooldown'` implies `pageId is null and reusableAt is not null`).
  - Atomic claim SQL:
    `INSERT INTO slug_claims (slug, page_id, user_id, status, claimed_at, reusable_at) VALUES (...) ON CONFLICT (slug) DO UPDATE SET page_id = EXCLUDED.page_id, user_id = EXCLUDED.user_id, status = 'active', claimed_at = now(), reusable_at = null WHERE slug_claims.status = 'cooldown' AND slug_claims.reusable_at <= now() RETURNING *`
    Zero rows returned means conflict (`taken` if `status = 'active'`, `cooldown` if `reusable_at > now()`).
- `data_exports` (`packages/db/lib/schema/data-exports.ts`):
  - `id` uuid PK (`uuidv7()`), `userId` uuid not null FK -> `user.id` (`onDelete: 'cascade'`), `status` enum `export_status` (`'pending' | 'processing' | 'ready' | 'failed'`), `r2Key` text nullable, `expiresAt` timestamptz nullable, `error` text nullable (max 2000 chars, scrubbed), `requestedAt` timestamptz not null default `now()`, `completedAt` timestamptz nullable.
  - Index on `(userId, requestedAt)` for the 1-per-24h throttle and status queries.
- `reauth_challenges` (`packages/db/lib/schema/reauth-challenges.ts`):
  - Single-use 6-digit / short-TTL OTP challenges for passwordless Google-only users without 2FA (`D202(c)`):
  - `id` uuid PK (`uuidv7()`), `userId` uuid not null FK -> `user.id` (`onDelete: 'cascade'`), `codeHash` text not null (HMAC-SHA256 via `@saas/security`), `expiresAt` timestamptz not null, `consumedAt` timestamptz nullable, `attempts` integer not null default `0`, `createdAt` timestamptz not null default `now()`.

#### 6.3.4 Atomic deletion claim vs reactivation (`D202(a)(b)`)

- **Explicit reactivation (user request):**
  `UPDATE "user" SET deletion_requested_at = null, deletion_scheduled_for = null, updated_at = now() WHERE id = $userId AND deletion_requested_at IS NOT NULL AND deletion_scheduled_for > now() AND deletion_claimed_at IS NULL RETURNING id`
  If `deletion_claimed_at IS NOT NULL` or `deletion_scheduled_for <= now()`, return `CONFLICT` / `FORBIDDEN` (too late, already claimed for deletion).
- **Daily deletion job claim:**
  `UPDATE "user" SET deletion_claimed_at = now() WHERE deletion_scheduled_for <= now() AND deletion_claimed_at IS NULL RETURNING id`
  Wait: to handle retry after a crash during physical deletion, also select rows where `deletion_claimed_at IS NOT NULL` (already claimed by a prior failed run and locked past the reactivation window) so retries are 100% idempotent! Once claimed (`deletion_claimed_at IS NOT NULL`), reactivation can never succeed.

### 6.4 `@saas/auth` & Better Auth configuration

- **Entry points:**
  - `packages/auth/index.ts`: exports `createAuth`, `requireRole`, `requireOwner`, `requireFreshSession`, `validatePasswordPolicy`, `isCommonPassword`, `isAdminEnrolled2fa`, `Role`, `Actor`, `Owned`, etc. (removes `isPreviewHost`).
  - `packages/auth/roles.ts`: pure capability matrix (`CAPABILITIES`, `ADMIN_DENIALS`, `BANNED_PUBLIC_RESULT`, `can`, `publicPageStatus`) plus `Role`, `Resource`, `Action`, `Actor`, `Owned` types (consumed by `@saas/auth`, tests, and contract alignment).
- **Better Auth plugins & options:**
  - `database`: `drizzleAdapter(db, { provider: "pg", schema })` with `advanced: { database: { generateId: false } }`.
  - `baseURL` / `basePath`: `env.BETTER_AUTH_URL`, `/api/auth`.
  - `trustedOrigins`: exact allowlist from `@saas/config/site` (`site.urls.app`, `site.urls.marketing`) + `corsDevOrigins` in non-production (`D133`, `D185`).
  - `advanced.cookies`: `SameSite=Lax`, `Secure` (in production / HTTPS), `HttpOnly`, **no** `Domain` attribute (host-only on `api.splashh.me`, `D133`).
  - `session`: `expiresIn: 30 * 24 * 60 * 60` (30d), `updateAge: 24 * 60 * 60` (24h), `cookieCache: { enabled: true, maxAge: 5 * 60 }` (5m signed cache, `D190`).
  - `rateLimit`: `enabled: true`, `storage: "secondary-storage"` backed by Upstash Redis adapter (`D86`), configured from `limits.rate.auth` (and fail-open + throttled warn on Upstash outage per `D87`).
  - `emailAndPassword`: `enabled: true`, `requireEmailVerification: false` (`D187`), `minPasswordLength: 15`, `maxPasswordLength: 128` (`D188`), `resetPasswordTokenExpiresIn: 3600` (`limits.auth.resetTokenTtlMinutes * 60`), `revokeSessionsOnPasswordReset: true`, `sendResetPassword` sending a plain Resend REST email (`D155`, `D198`), plus custom hook/validation enforcing the local common-password blocklist on sign-up, reset, and password change.
  - `socialProviders.google`: configured when `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` are set; requests OpenID `email`, `profile`, `openid` scopes and inspects ID token `auth_time` when available (`D202(c)`).
  - `account.accountLinking`: `enabled: true`, `trustedProviders: ["google"]` **with strict pre-hijack hook (`D197`)**:
    - Never auto-link a Google login onto an existing account whose `emailVerified` is `false` (i.e. unverified password sign-ups from `D187`); fail with a conflict instructing the user to sign in with password and link Google in settings (or reset password).
    - Reject email+password sign-up (`CONFLICT`) when the email already belongs to an existing user (e.g. Google-only account), instructing them to sign in with Google and set a password in settings.
  - `plugins`:
    - `admin({ defaultRole: "creator", adminRoles: ["admin"], impersonationEnabled: false })` (`D84`, `D118`).
    - `twoFactor({ issuer: site.name, totpOptions: { digits: 6, period: 30 }, backupCodeOptions: { amount: 10, length: 10 } })` (`D183`). **Do NOT include `bearer()` (`D185`).**
- **Password blocklist:** Pure TypeScript module (`packages/auth/lib/password-policy.ts`) checking length `15..128`, normalization (NFKC / trimmed comparison or exact UTF-8 char length check per NIST), and an embedded top common/compromised password set (case-insensitive + stripped common suffixes/leetspeak variants if small & fast, tested to 100% Stryker mutation).

### 6.5 API routes, security hooks, and oRPC surface (`apps/api` & `@saas/api-contract`)

- **Mounted routes in `apps/api/src/server.ts`:**
  - `GET|POST /api/auth/*`: Better Auth Fastify handler.
    - **Origin CSRF (`D133`):** Every unsafe method (`POST`, `PUT`, `PATCH`, `DELETE`) on `/api/auth/*` requires an `Origin` header matching the exact `origins` allowlist.
    - **Turnstile (`D102`, `D159`):** `preHandler` on email+password sign-up, sign-in, and request-password-reset routes validates `cf-turnstile-response` header/body via `verifyTurnstile` from `@saas/security` (disabled when keys absent; fail-open on 2.5s timeout/network error with Pino warning/Sentry alert; fail-closed on missing/invalid token when enabled).
    - **Deletion-grace block (`D202(a)`):** Middleware / oRPC context loader checks `user.deletionRequestedAt`; while pending deletion, only `account.reactivate`, `auth/sign-out`, and `session.me` (showing `deletionScheduledFor`) are allowed—every other authenticated oRPC procedure returns `FORBIDDEN` (`ACCOUNT_PENDING_DELETION`).
    - **Admin 2FA gate (`D196`):** Any `admin` procedure checks `user.role === "admin" && user.twoFactorEnabled === true`, returning `FORBIDDEN` until enrolled.
  - **oRPC contract additions (`@saas/api-contract`):**
    - `auth.session` (query current user/session state: `id`, `email`, `name`, `role`, `timezone`, `twoFactorEnabled`, `hasPassword`, `linkedProviders`, `onboardingStep`, `onboardingCompletedAt`, `consentRequired`, `deletionScheduledFor`, `banned`, `banReason`, `freshUntil`)
    - `auth.completeConsent` (records 18+ & Terms/Privacy `termsAcceptedAt`, `termsVersion`, `ageConfirmedAt` for post-OAuth Google sign-ins, `D200`; plus `auth.declineConsent` to clean up incomplete new Google user)
    - `auth.listSessions`, `auth.revokeOtherSessions`, `auth.revokeSession` (`D190`)
    - `auth.requestFreshnessChallenge`, `auth.verifyFreshnessChallenge` (emailed OTP fallback for passwordless Google users without 2FA, `D202(c)`)
    - `auth.disableTwoFactor` / `auth.regenerateBackupCodes` (enforces 10-min live freshness + enrolled factor for passwordless users, `D196`, `D202(c)`)
    - `account.updateProfile` (name, IANA `timezone` validated against `Intl.supportedValuesOf('timeZone')`)
    - `account.changeEmail` (requires 10m live freshness + uniqueness check, applies immediately, sends notice to old address, `D198`)
    - `account.unlinkGoogle` (requires existing password account, `D189`)
    - `account.requestExport`, `account.getExportStatus` (`D193`, `D203`)
    - `account.requestDeletion`, `account.reactivate` (`D192`, `D202(a)`)
    - `slug.checkAvailability` (authenticated, 30/min per-user rate limit, `D201`)
    - `onboarding.claimSlug` (atomic `pages` + `slug_claims`, advances step, emits `onboarding_step_completed`, `D191`, `D199`)
    - `onboarding.advanceStep` / `onboarding.skipStep` (`D199`)
- **R2 Private Export Adapter & Inngest Jobs (`apps/api/src/jobs/`):**
  - `apps/api/src/storage/r2-exports.ts`: uses `@aws-sdk/client-s3` (`PutObjectCommand`, `GetObjectCommand`) + `@aws-sdk/s3-request-presigner` (`getSignedUrl` with 24-hour expiry) targeting Cloudflare R2 (`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` or `R2_ENDPOINT` / injected S3 port for tests). If R2 config is absent when `account.requestExport` is called, fail immediately with `AppError("UPSTREAM_UNAVAILABLE")` (`D203`).
  - `exportAccountData` Inngest function (`account/export.requested`, payload `{ exportId, userId }` IDs-only per `D119`): reads `user`, `pages`, `slug_claims`, `account` metadata (no secrets/hashes!) via `@saas/db`, builds JSON + CSV ZIP in memory, uploads to private R2 (`exports/${userId}/${exportId}.zip`), generates 24h signed URL, emails link via Resend REST, updates `data_exports` to `ready` (`completedAt`, `expiresAt`).
  - `maintenance` daily cron (`D202(b)`): adds step `purge-deleted-accounts` which atomically claims users with `deletionScheduledFor <= now()`, runs injected `cancelBillingSubscription(userId)` + `purgeCreatorR2Media(userId)` ports, deletes creator rows (cascading `pages`, `session`, `account`, `two_factor`, `data_exports`, `reauth_challenges`), and keeps `slug_claims` in 30-day `cooldown` (`userId = null`, `pageId = null`).
- **Admin CLI Bootstrap (`packages/auth` / `scripts/bootstrap-admin.ts`):**
  - Operator script taking `--email <addr>` (and `--confirm` required when `NODE_ENV=production` per `D84`) to promote an existing user to `role = 'admin'` (or reset 2FA via `--reset-2fa --email <addr> --confirm` for total-lockout operator recovery per `D196`, writing a structured audit log).

### 6.6 Server-side PostHog (`D194`)

- Add optional `POSTHOG_API_KEY` and `POSTHOG_HOST` (defaulting to PostHog US cloud when key is set, or explicit env var to avoid hardcoded URL violations in `lint:urls`!) to `apps/api/src/env.ts` and `.env.example`.
- Wrap `posthog-node` in `apps/api/src/observability/posthog.ts`: no-op when `POSTHOG_API_KEY` is absent; sends only `distinctId: userId`, `event: "account_created" | "onboarding_step_completed"`, and non-PII properties (`{ method, step, skipped }`), flushed cleanly on `shutdown.ts`.

### 6.7 Frontend (`apps/web`)

- Install `xstate` and `@xstate/react` in `apps/web` (`apps/web/AGENTS.md` rule).
- Update `apps/web/src/env.ts` with optional `VITE_TURNSTILE_SITE_KEY`.
- Routes declared in `packages/config/routes.ts` (`declaredPaths.app`) and implemented via React Router data router in `apps/web/src/routes/`:
  - `/sign-in` (email+password, Google button, Turnstile, forgot-password link)
  - `/sign-up` (email+password, Google button, mandatory 18+ & Terms/Privacy checkbox, Turnstile)
  - `/forgot-password` & `/reset-password`
  - `/consent` (blocking post-OAuth 18+ & Terms/Privacy gate for brand-new Google users from Sign-In, `D200`)
  - `/reactivate` (blocking 14-day deletion-grace screen with scheduled date, **Reactivate account**, and **Sign out**, `D202(a)`)
  - `/onboarding` (5-step XState machine hydrated from `auth.session`: Account → Claim slug with debounced live check → Theme [skippable in M0] → Links [skippable in M0] → Subscribe & Publish [M0 summary / Spec 13 handoff])
  - `/settings` (Profile & IANA timezone, Email change, Password change/set, Google link/unlink, TOTP 2FA enroll/recovery codes/disable, Active sessions + Sign out all other devices, Data export request & status, Account deletion request)
  - `/` (authenticated dashboard home redirecting un-onboarded users to `/onboarding`, un-consented users to `/consent`, and pending-deletion users to `/reactivate`)
- All UI text lives in `apps/web/src/messages/en.ts` (Rule 2, ready for Spec 5 i18n migration). Every interactive control is keyboard-accessible, properly labelled, and respects visible focus (Rule 12).

## 7. Test seams

### 7.1 Seam 1 — HTTP & Auth Boundary (`apps/api` Vitest unit/integration)

- `buildApp` + Fastify `inject()` testing `/api/auth/*` and `/api/rpc/*`:
  - Origin CSRF rejection (missing/foreign `Origin` -> 403 `FORBIDDEN`) on unsafe `/api/auth/*` and `/api/rpc/*`; exact allowed origins pass.
  - Host-only `Set-Cookie` attributes (`HttpOnly`, `SameSite=Lax`, no `Domain=` attribute, no `bearer` token headers).
  - Turnstile fail-closed on missing/invalid token, fail-open on 2.5s timeout/network error (MSW), disabled when unconfigured.
  - Password policy (14 chars rejected, 15 chars accepted, 129 chars rejected, common blocklist rejected), reset token expiry (60m), `revokeSessionsOnPasswordReset` invalidates existing session cookies.
  - Pre-hijack guard: Google sign-in refuses auto-link onto unverified password account; password sign-up rejects existing Google-only email.
  - 10-minute live session freshness bypassing `cookieCache` (`auth_time` vs stale session + emailed OTP challenge + enrolled factor to disable 2FA).
  - Deletion-grace middleware blocks all oRPC mutations/reads except `reactivate` / `session`.

### 7.2 Seam 2 — Real Postgres 18 & Upstash Shim (`database` / `integration` Vitest projects)

- Migrations apply cleanly from `0000_platform.sql` -> `0001_auth_accounts.sql`, drift check passes (`drizzle-kit generate` writes zero files).
- `ownedBy` isolation proven across `pages`, `data_exports`, `reauth_challenges` for two distinct users.
- Atomic `slug_claims` race test (`Promise.all` concurrent claims -> 1 winner, 1 conflict), rename puts old slug in 30-day cooldown (`reusableAt`), expired cooldown allows reclaim.
- Atomic deletion claim vs reactivation race (`deletion_claimed_at` vs `reactivate`), hard delete cascades user rows while keeping `slug_claims` in cooldown with `user_id = null`.
- Rate-limit integration against Upstash Redis shim (`limits.rate.auth` and `slugCheck` 30/min).

### 7.3 Seam 3 — Contract, Type & Mutation Gates

- `packages/api-contract`: recursive `z.strictObject` test, `expectTypeOf` client/procedure checks, OpenAPI generation check covering all new procedures.
- `packages/auth`: unit + fast-check property tests (password policy, role capability matrix, session freshness, pre-hijack rules) hitting **100% Stryker mutation score** (`pnpm mutation:auth`).
- `packages/db`: **100% Stryker mutation score** (`pnpm mutation:db`) and `packages/config` invariants (unique routes, route-on-disk test in `tests/repo.test.ts`).

### 7.4 Seam 4 — Inngest, R2 Export, Frontend & E2E

- Inngest handshake (`functionsFound === 3`), `exportAccountData` producing a valid ZIP (JSON + CSV) uploaded through the R2 adapter + emailed signed link (MSW for Resend/R2), `maintenance` `purge-deleted-accounts` step.
- `apps/web` Testing Library + `user-event` tests for XState onboarding resume/skip, consent gate, reactivation gate, slug checker, and settings forms.
- Playwright E2E against built `apps/web` + `apps/api`: sign-up → consent → claim slug → reload/resume onboarding → sign out → sign in → session management → deletion request → reactivation screen.

## 8. Execution order

1. **Config & Contract (`@saas/config`, `@saas/api-contract`):** Add routes, `limits.auth`, and strict Zod oRPC schemas + DTOs.
2. **Database Schema & Migrations (`@saas/db`):** Add auth/page/slug/export/challenge tables, `0001_auth_accounts.sql`, scoped helpers, and real-Postgres tests.
3. **Auth Core (`@saas/auth`):** Remove `isPreviewHost`, implement Better Auth config, password policy/blocklist, runtime `requireRole`/`requireOwner`, freshness logic, and clear `stub: true` at 100% Stryker.
4. **API Routes, Jobs, R2 & PostHog (`apps/api`):** Mount `/api/auth/*`, Origin CSRF, Turnstile, Upstash limiter, oRPC procedures, R2 export adapter, Inngest export & deletion jobs, PostHog, and admin CLI script.
5. **Frontend (`apps/web`):** Install `xstate` + `@xstate/react`, implement `messages/en.ts`, data router, auth/consent/reactivation pages, XState onboarding, and account settings.
6. **Docs & Full Gate:** Update README/AGENTS/GLOSSARY across touched packages/apps and run `pnpm verify`, `pnpm test:db`, `pnpm test:integration`, and `pnpm mutation`.

## 9. Definition of done

### 9.1 Spec acceptance (`D203`)

- A creator can sign up (email+password or Google OAuth) with 18+/Terms consent, Turnstile, and Upstash rate limits.
- Sessions are cookie-only (`SameSite=Lax; Secure; HttpOnly`, host-only on `api.splashh.me`, 30d rolling + 5m `cookieCache`); `bearer()` and `isPreviewHost` are gone.
- Creator claims a unique slug (`pages` + `slug_claims` atomic, 30d cooldown) and resumes the 5-step XState onboarding flow after leaving/reloading.
- Creator manages active sessions, password/Google linking (with pre-hijack guard), email changes (with old-address notice), and TOTP 2FA + recovery codes (mandatory for admins).
- Creator can request data export (Inngest -> private R2 ZIP -> 24h signed link within 1h; `UPSTREAM_UNAVAILABLE` if R2 unconfigured) and request/cancel/execute 14-day account deletion.
- Server-side ID-only PostHog emits `account_created` and `onboarding_step_completed` when configured.

### 9.2 The gate

- `pnpm verify` (all 13 checks including format, lint, boundaries, knip, unit tests, build, E2E) passes.
- `pnpm test:db` and `pnpm test:integration` pass against Postgres 18 / Redis shim / Inngest.
- `pnpm mutation` passes (100% on `@saas/auth` and `@saas/db`, 90% on `@saas/config`, `@saas/errors`, `@saas/security`).
- `@saas/auth` `package.json` `"stub"` flag removed (`false`).

## 10. Out of scope

- **Linktree import (`ACC-06`):** Deferred to Spec 6 (`D186`).
- **Page blocks, themes, custom CSS, publishing, public `/@{slug}` SSR, edge cache rules:** Specs 6, 7, 8 (`pages` in Spec 4 has ID, owner, slug, and `publishedAt` only).
- **React Email templates & creator welcome emails:** Spec 9 (`D195`); Spec 4 sends plain Resend REST emails for reset/security/export/OTP only.
- **Dodo checkout & live billing enforcement:** Spec 13 (Spec 4 provides only the injected subscription-cancellation port for deletion).
- **Team members / seats (`teamSeats: 1`):** Out of phase one (`D109`).
- **Admin UI dashboard & moderation queue:** Spec 15 (Spec 4 ships CLI admin bootstrap/2FA reset + `admin` plugin enforcement).
- **Subscribers' self-serve data export/deletion portal:** Subscribers have no accounts in phase one (`D192`).

## 11. Conflicts, traps and open items

### 11.1 Spec/ticket-versus-decision rulings

| Conflict                                                                      | Ruling in force                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/auth/AGENTS.md` + Spec 4 topic list mention `bearer()` for previews | **Drop `bearer()` and `isPreviewHost` (`D133`, `D185`)**; update `packages/auth/AGENTS.md` and `stryker.config.mjs`.                                                                                |
| Spec 4 lists `ACC-06` Linktree import                                         | **Deferred to Spec 6 (`D186`)**.                                                                                                                                                                    |
| Spec 4 asks about team members (extra 15)                                     | **Out of phase one (`D109`)**.                                                                                                                                                                      |
| Spec 4 lists `pages` in Spec 6 and only `user, session, account` in Spec 4    | **Minimal `pages` + `slug_claims` move into Spec 4 (`D191`)** so `ACC-02` claims the first slug atomically.                                                                                         |
| `packages/auth/roles.ts` comments say `apps/web` imports it                   | **`.dependency-cruiser.cjs` forbids `apps/web` from importing `@saas/auth`**. Keep runtime enforcement in `@saas/auth` and move client-shared DTOs (`Role`, `SessionView`) to `@saas/api-contract`. |
| `apps/api/AGENTS.md` says "Exactly two functions at M0"                       | **Spec 4 adds `exportAccountData` (3 functions total)** and updates `handshake.integration.test.ts` and `apps/api/AGENTS.md`.                                                                       |

### 11.2 Traps

- **Better Auth `generateId: false` + Postgres `uuidv7()`:** Ensure Better Auth's Drizzle adapter passes `undefined` for `id` so Postgres executes `DEFAULT uuidv7()`, and verify UUID columns are `uuid` (not `text`) across FKs (`session.userId`, `account.userId`, `two_factor.userId`, `pages.userId`).
- **Better Auth raw IP tracking:** Better Auth populates `session.ipAddress` by default unless disabled/redacted; disable IP storage in Better Auth `advanced.ipAddress` config so raw visitor IPs never land in Postgres (`D91`, `D176`).
- **Pre-hijacking via Google auto-linking:** Since `requireEmailVerification` is `false` (`D187`), enabling Better Auth's default trusted-provider auto-linking blindly would let an unverified password account hijack a later Google OAuth sign-in. Explicitly guard `account` linking on `existingUser.emailVerified === true` (`D197`).
- **`cookieCache` vs `lastVerifiedAt`:** Checking `session.updatedAt` fails `D202(c)` because rolling renewals bump `updatedAt`. Store an explicit `lastVerifiedAt` timestamp updated only on real auth/2FA/OTP verification, and bypass `cookieCache` on sensitive endpoints (`disableCache: true`).
- **Circular package edges:** `@saas/auth` depends on `@saas/db` and `@saas/config` (and `@saas/errors` / `@saas/security` if needed), while `@saas/db` must **not** import `@saas/auth` (`no-circular` in `.dependency-cruiser.cjs`).
- **URL scanner (`pnpm lint:urls`):** Never put literal `https://...` URLs (e.g., PostHog cloud host, Google OAuth endpoints) in source outside `packages/config/`; use validated env vars (`POSTHOG_HOST`) or SDK defaults/config entries.

### 11.3 Open items

None blocking Spec 4 implementation. Existing infra open items from Specs 1–3 (`O-S1-01`..`O-S1-03`, `O-S2-01`, `O-S3-01`..`O-S3-08`) remain tracked in `decisions_H.md` and apply in CI / provisioning.

## 12. Handoff

Implementation proceeds directly from `.scratch/spec-4-auth-accounts/issues/01-spec-4-auth-accounts.md` following TDD (`tdd` + `testing` skills) and ending with `code-review` and a clean `pnpm verify` + `pnpm mutation`.
