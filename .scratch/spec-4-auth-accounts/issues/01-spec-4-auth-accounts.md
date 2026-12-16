# 01: Spec 4 — Auth and accounts

**Status:** ready-for-agent
**Category:** enhancement
**Blocked by:** None (Specs 1–3 landed on `dev` at `00262e4` / `fa246eb`).
**Milestone:** M0
**Source spec:** `.scratch/spec-4-auth-accounts/spec.md`
**Source requirements:** `ACC-01` to `ACC-06` (`ACC-06` deferred per `D186`)
**Source decisions:** `.scratch/stack-reconciliation/decisions_H.md` D182–D203 (the settled Spec 4 range), plus inherited D7, D10, D24, D44, D46–D48, D60, D67, D73, D81, D83–D88, D95–D96, D102–D105, D108–D111, D118–D119, D124, D126–D135, D138–D142, D146–D147, D151, D153–D155, D159, D162–D164
**Architecture:** `docs/ARCHITECTURE.md` §4.2–4.5, §4.7–4.8, §5.1–5.5, §7, §9

---

## Source of truth (read before anything else)

When two documents disagree, resolve in this order without guessing:

1. **`.scratch/stack-reconciliation/decisions_H.md`** (Rounds 15–16 `D182–D203` win over older rows unless explicitly noted; `decisions.md` holds the same Round 15–16 rows).
2. **`docs/ARCHITECTURE.md`**.
3. **`.scratch/spec-4-auth-accounts/spec.md`** and this ticket.

The Spec 4 decision frontier (`D182–D203`) is empty. If a missing product threshold or an unhandled conflict appears during implementation, stop, record an open item in `decisions_H.md` naming `01-spec-4-auth-accounts`, and report it.

---

## What to build

Implement the complete M0 authentication, authorization, onboarding, slug claiming, two-factor, data export, and account deletion vertical slice across `@saas/config`, `@saas/api-contract`, `@saas/db`, `@saas/auth`, `apps/api`, and `apps/web`:

- **Auth & Sessions (`ACC-01`):** Cookie-only Better Auth (`SameSite=Lax; Secure; HttpOnly`, host-only on `api.splashh.me`, no `bearer()`, remove `isPreviewHost`), email+password (15–128 chars, local common-password blocklist, no sign-up verification gate, 60m single-use reset with `revokeSessionsOnPasswordReset: true`), Google OAuth (strict pre-hijack guard on unverified password accounts, link/unlink requiring password before unlink), 30d rolling sessions + 5m signed `cookieCache`, active-sessions list + "Sign out all other devices", Upstash rate limits (`limits.rate.auth`), Origin CSRF on unsafe `/api/auth/*` and `/api/rpc/*`, and Turnstile on sign-up/sign-in/reset.
- **2FA & Freshness (`ACC-04`):** Better Auth `twoFactor` plugin (TOTP + hashed one-time recovery codes), mandatory for `admin`, optional for `creator`, audited operator/admin reset only for total lockout, live 10-minute recent-auth check bypassing `cookieCache` (accepting Google `auth_time` or enrolled TOTP / emailed OTP challenge for passwordless users; enrolled factor required to disable 2FA).
- **Consent, Onboarding & Slugs (`ACC-02`, `ACC-03`):** Explicit 18+ & Terms/Privacy recorded on `user` (checkbox on Sign-Up, blocking post-OAuth consent screen if entering via Sign-In); minimal `pages` + `slug_claims` (30-day cooldown, atomic claim/reclaim, 404 during cooldown, authenticated rate-limited live availability endpoint); 5-step XState onboarding machine persisted on `user` (`account`, `slug`, `theme` [skippable], `links` [skippable], `publish` [Spec 13/6 handoff]); optional server-side ID-only PostHog (`account_created`, `onboarding_step_completed`).
- **Deletion & Data Export (`ACC-05`):** Request deletion after recent auth (immediate unpublish + cache purge + Dodo cancellation port); blocking "Account scheduled for deletion" reactivation gate during 14-day grace; daily Inngest hard-delete job with atomic claim (`deletion_claimed_at`); async Inngest data export (≤1h) generating JSON+CSV ZIP to a narrow real private R2 adapter (`UPSTREAM_UNAVAILABLE` if unconfigured) + 24h signed link emailed via Resend REST (1 per 24h throttle).

---

## Why this ticket exists

Every feature spec after M0 (`Specs 6–15`) requires authenticated creators, `ownedBy(userId)` isolation on real `user`/`pages` rows, claimed `/@{slug}` identities, and GDPR/privacy account export and deletion. Landing Spec 4 as one cohesive vertical ticket guarantees that cookie security, pre-hijack protection, Stryker mutation coverage, DB constraints, and frontend flows agree end-to-end.

---

## Before you write anything: gather context (mandatory)

1. **Load skills:** `tdd` (red → green → refactor for every slice), `testing` (before writing any test), and `code-review` (over the finished diff).
2. **Read `AGENTS.md`** at the repo root (especially the 15 rules, dependency intake, and `pnpm verify`).
3. **Read `.scratch/stack-reconciliation/decisions_H.md`** (`D182–D203`, plus inherited `D10`, `D24`, `D81`, `D83–D88`, `D95–D96`, `D102–D105`, `D109`, `D118`, `D124`, `D127`, `D133`, `D135`, `D138–D142`, `D146–D147`, `D159`, `D162–D164`).
4. **Read `.scratch/spec-4-auth-accounts/spec.md`** in full.
5. **Read local `README.md`, `AGENTS.md`, `GLOSSARY.md`** for `@saas/config`, `@saas/api-contract`, `@saas/db`, `@saas/auth`, `@saas/security`, `apps/api`, and `apps/web`, plus `.dependency-cruiser.cjs`.
6. **Run baseline:** `git status`, `node --version`, `pnpm --version`, `pnpm verify`.

**Stop-and-ask rule:** If any requirement is unclear or a product value is missing, record it in `.scratch/stack-reconciliation/decisions_H.md` under `01-spec-4-auth-accounts` and stop.

---

## What is already done (do not rebuild)

| Area             | Already in place                                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@saas/config`   | `site.ts`, `plans.ts`, `limits.ts` (`rate.auth`, `deletionGraceDays: 14`, `exportHours: 1`), `defaults.ts` (`turnstile`), `routes.ts`, `validateSlug` + `RESERVED_SLUGS`.                                                   |
| `@saas/errors`   | `AppError`, `ERROR_CODES`, `safeFetch`, SQLSTATE mapper.                                                                                                                                                                    |
| `@saas/security` | `verifyTurnstile`, `honeypotIsClean`, `newToken`, `safeEqual`, `createUpstashCheck`, `scrubSensitive`, encryption helpers.                                                                                                  |
| `@saas/db`       | `pool`, `withDbRetry`, `ownedBy`, `seed-guard`, `0000_platform.sql` (`webhook_events`, `settings`, `job_runs`), `database` + `integration` Vitest projects.                                                                 |
| `apps/api`       | Fastify `buildApp`, `env.ts` (includes optional `R2_*`, `GOOGLE_*`, `TURNSTILE_*`), Pino redaction, Sentry, oRPC `/api/rpc`, webhook pipeline, Inngest client + `maintenance` + `processWebhookEvent`, `purgeCache` helper. |
| `apps/web`       | Vite + React 19 shell, `index.html` (`noindex, nofollow`), `wrangler.jsonc` (`preview_urls: false`), `env.ts`, Sentry init, `react-router`, `@tanstack/react-query`, `@orpc/*`, `ky`, `react-hook-form`, `zod` installed.   |

---

## What remains (the work)

Work in the order listed in **Execution order**. Each item is a red → green → refactor slice.

### T04.01 — `@saas/config` & `@saas/api-contract` extensions

**Requirements:** `ACC-01`, `ACC-02`, `ACC-03`, `ACC-04`, `ACC-05`.

- [ ] Add `api.auth` (`"/api/auth"`) and `app` routes (`signIn`, `signUp`, `forgotPassword`, `resetPassword`, `consent`, `reactivate`, `onboarding`, `settings`) to `packages/config/routes.ts` (`declaredPaths` + `routes` builders).
- [ ] Add `limits.auth` (or extend `limits` cleanly in `packages/config/limits.ts` and `lib/types.ts`): `passwordMinLength: 15`, `passwordMaxLength: 128`, `resetTokenTtlMinutes: 60`, `sessionDays: 30`, `sessionRefreshHours: 24`, `cookieCacheMinutes: 5`, `recentAuthMinutes: 10`, `reauthOtpTtlMinutes: 10`, `reauthOtpMaxAttempts: 5`, `slugCooldownDays: 30`, `slugCheckPerMinutePerUser: 30`, `exportThrottleHours: 24`, `exportDownloadLinkHours: 24`.
- [ ] Add `Role` / `SessionView` / `SlugAvailability` / `OnboardingStep` schemas and all strict oRPC procedures (`z.strictObject`) to `packages/api-contract`: `auth.session`, `auth.completeConsent`, `auth.declineConsent`, `auth.listSessions`, `auth.revokeSession`, `auth.revokeOtherSessions`, `auth.requestFreshnessChallenge`, `auth.verifyFreshnessChallenge`, `auth.disableTwoFactor`, `auth.regenerateBackupCodes`, `account.updateProfile`, `account.changeEmail`, `account.unlinkGoogle`, `account.requestExport`, `account.getExportStatus`, `account.requestDeletion`, `account.reactivate`, `slug.checkAvailability`, `onboarding.claimSlug`, `onboarding.advanceStep`, `onboarding.skipStep`.
- [ ] Verify `apps/web` needs zero imports from `@saas/auth` (all shared types come from `@saas/api-contract` and `@saas/config`).
- [ ] Tests: `packages/config` invariants + `routes.test.ts`; `packages/api-contract` recursive `strict-objects.test.ts`, `expectTypeOf` client/procedure tests, OpenAPI document generation test covering every procedure.

### T04.02 — `@saas/db` auth, pages, slug_claims, exports & migration

**Requirements:** `ACC-01`, `ACC-02`, `ACC-03`, `ACC-04`, `ACC-05`.

- [ ] Add private Better Auth Drizzle schema (`packages/db/lib/schema/auth.ts`): `user` (with `role`, `banned`, `banReason`, `banExpires`, `twoFactorEnabled`, `timezone`, `ageConfirmedAt`, `termsAcceptedAt`, `termsVersion`, `onboardingStep`, `onboardingCompletedAt`, `deletionRequestedAt`, `deletionScheduledFor`, `deletionClaimedAt`, and DB `check()` invariants), `session` (with `lastVerifiedAt` and no raw IP storage), `account` (unique `(providerId, accountId)`), `verification`, and `twoFactor`. All PKs use `uuid().primaryKey().default(sql\`uuidv7()\`)`.
- [ ] Add `pages` (`id`, `userId`, `slug`, `publishedAt`, `createdAt`, `updatedAt`), `slug_claims` (`slug` PK, `pageId`, `userId` nullable `onDelete: 'set null'`, `status` enum `active | cooldown`, `claimedAt`, `reusableAt`, check constraints enforcing active vs cooldown invariants), `data_exports`, and `reauth_challenges` (`packages/db/lib/schema/`).
- [ ] Expose auth schema tables ONLY to `@saas/auth` via a dedicated `@saas/db` entry point (e.g. `packages/db/auth-schema.ts`), and add a rule in `.dependency-cruiser.cjs` blocking `^apps/` from importing it (keeping `auth-tables-are-private` airtight).
- [ ] Add scoped repository helpers in `@saas/db` (exported from `index.ts`) using `ownedBy(table, userId)`:
  - Atomic `claimFirstPageSlug(db, { userId, slug })` (creates `pages` row + inserts/reclaims `slug_claims` in one transaction).
  - `checkSlugAvailability(db, slug)` (returns `"available" | "taken" | "cooldown"`).
  - `releasePageSlug(db, { pageId, cooldownDays })` / `renamePageSlug` helper (reserves new slug + moves old to cooldown in one transaction, returning old slug for cache purge).
  - User lifecycle helpers: `recordLegalConsent`, `updateOnboardingStep`, `requestAccountDeletion` (sets `deletionRequestedAt`/`deletionScheduledFor`, sets `pages.publishedAt = null`), `reactivateAccount` (atomic `WHERE deletion_claimed_at IS NULL AND deletion_scheduled_for > now()`), `claimExpiredDeletions` (atomic `UPDATE ... SET deletion_claimed_at = now() WHERE deletion_scheduled_for <= now() AND deletion_claimed_at IS NULL`), `hardDeleteClaimedUser` (clears `slug_claims.userId`/`pageId` into cooldown, deletes user cascade while preserving suppression/billing obligations).
  - Export & reauth helpers: `createDataExportWithThrottle` (1 per 24h), `markExportProcessing`/`Ready`/`Failed`, `createReauthChallenge`, `verifyAndConsumeReauthChallenge` (max attempts + expiry).
- [ ] Run `pnpm --filter @saas/db db:generate` to emit `0001_auth_accounts.sql`, add the standard purpose/rollback/deploy-order SQL header comment, and verify drift check (`drizzle-kit generate` into temp dir produces 0 changes).
- [ ] Real-Postgres tests (`database` project): migration apply + drift check, `ownedBy` isolation on `pages`, `data_exports`, `reauth_challenges`, concurrent `claimFirstPageSlug` race (1 winner), cooldown expiry reclaim, atomic `claimExpiredDeletions` vs `reactivateAccount` race, hard delete keeps `slug_claims` in cooldown with `user_id = null`, `data_exports` 24h throttle.

### T04.03 — `@saas/auth` core, Better Auth config & Stryker 100%

**Requirements:** `ACC-01`, `ACC-04`.

- [ ] Remove `packages/auth/lib/preview.ts`, `packages/auth/tests/preview.test.ts`, and `isPreviewHost` from `packages/auth/index.ts` (`D185`). Update `packages/auth/AGENTS.md` to match cookie-only auth.
- [ ] Install `@better-auth/drizzle-adapter` in `packages/auth` (document per Dependency intake).
- [ ] Implement `packages/auth/lib/password-policy.ts`: validates length `15..128` (`limits.auth`), rejects common/compromised passwords from an embedded normalized local blocklist, zero character-class theater (`D188`).
- [ ] Implement runtime `requireRole(actor, resource, action)`, `requireOwner(actor, owned)`, `isAdminEnrolled2fa(actor)`, and `requireFreshAuth(session, nowMs)` in `packages/auth/lib/guards.ts` (throwing `AppError("FORBIDDEN")` / `AppError("UNAUTHENTICATED")`).
- [ ] Implement `createAuth(deps)` configuring Better Auth with:
  - `drizzleAdapter(db, { provider: "pg", schema })` and `advanced: { database: { generateId: false }, ipAddress: { disableIpTracking: true } }` (`D10`, `D91`).
  - Cookie-only host-only cookies (`SameSite=Lax`, `Secure`, `HttpOnly`, no `Domain`), `trustedOrigins` from `@saas/config/site` + dev origins, no `bearer()` plugin (`D133`, `D185`).
  - `emailAndPassword` (`requireEmailVerification: false`, `minPasswordLength: 15`, `maxPasswordLength: 128`, `resetPasswordTokenExpiresIn: 3600`, `revokeSessionsOnPasswordReset: true`, local blocklist hook, plain Resend REST email callback).
  - `socialProviders.google` (when env keys set) + strict pre-hijack account-linking hook (`D197`: refuse auto-linking Google onto an unverified password account; reject password sign-up on existing Google-only email).
  - `session` (`expiresIn: 30d`, `updateAge: 24h`, `cookieCache: { enabled: true, maxAge: 300 }`).
  - `rateLimit` (`storage: "secondary-storage"` backed by Upstash Redis adapter with `limits.rate.auth` and fail-open + warn on Upstash error per `D86`/`D87`).
  - `admin` (`defaultRole: "creator"`, `adminRoles: ["admin"]`, `impersonationEnabled: false`).
  - `twoFactor` (`issuer: site.name`, TOTP + 10 one-time backup codes).
- [ ] Retarget `packages/auth/stryker.config.mjs` to `lib/**/*.ts` (`100%` break threshold) and write thorough unit + fast-check property + `expectTypeOf` tests (`tests/password-policy.test.ts`, `tests/guards.test.ts`, `tests/roles.test.ts`, `tests/properties.test.ts`, `tests/types.test.ts`). Clear `"stub": true` on `@saas/auth` only when 100% passes.

### T04.04 — `apps/api` Auth mount, Origin CSRF, Turnstile & security notices

**Requirements:** `ACC-01`, `ACC-04`.

- [ ] Mount `/api/auth/*` in `apps/api/src/server.ts`.
- [ ] Extend the `onRequest` Origin CSRF hook to enforce the exact `origins` allowlist on all unsafe (`POST`/`PUT`/`PATCH`/`DELETE`) requests to both `/api/rpc/*` and `/api/auth/*` (`D133`, `D185`).
- [ ] Wire Turnstile verification (`verifyTurnstile` from `@saas/security`) on email+password sign-up, sign-in, and password reset (`D102`, `D159` — off when `TURNSTILE_SECRET_KEY` is absent; fail-open on 2.5s timeout/network error with log + Sentry breadcrumb/alert; fail-closed on missing/invalid token when enabled).
- [ ] Wire security-notice plain Resend REST emails on: password reset/change, email change (sent to the **old** address), and 2FA enable/disable (`D198`). No welcome email (`D195`).
- [ ] Implement 10-minute live session freshness enforcement (`D202(c)`): bypass `cookieCache`, check `session.lastVerifiedAt` (updated on password/TOTP/OTP verification or fresh verified Google `auth_time`, never extended by rolling refresh).
- [ ] Implement deletion-grace API block (`D202(a)`): any user with `deletionRequestedAt !== null` receives `FORBIDDEN` on all oRPC endpoints except `auth.session`, `account.reactivate`, and sign-out.
- [ ] Implement mandatory-2FA guard for `admin` procedures (`D196`).

### T04.05 — `apps/api` oRPC procedures, R2 export, Inngest jobs, PostHog & Admin CLI

**Requirements:** `ACC-02`, `ACC-03`, `ACC-04`, `ACC-05`.

- [ ] Implement all oRPC procedures in `apps/api` matching `@saas/api-contract`: session/consent/freshness/2FA/sessions/profile/email/Google unlink/slug check/onboarding/export/deletion/reactivation.
- [ ] Enforce per-user rate limit (`30/min` from `limits.rate`) on `slug.checkAvailability` (`D201`).
- [ ] Implement `apps/api/src/storage/r2-exports.ts` (narrow real private R2 adapter using `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, 24h signed URL; returns `AppError("UPSTREAM_UNAVAILABLE")` if R2 env keys are absent when export is requested per `D203`).
- [ ] Add ZIP dependency (`fflate` or `jszip` — verify MIT license & bundle size per Dependency intake) and `exportAccountData` Inngest function (`account/export.requested` carrying `{ exportId, userId }` only), plus `purge-deleted-accounts` step in daily `maintenance` cron (`D202(b)`), with injected `cancelBillingSubscription` + `purgeCreatorR2Media` ports. Update `handshake.integration.test.ts` (`functionsFound === 3`).
- [ ] Add optional `POSTHOG_API_KEY` and `POSTHOG_HOST` to `apps/api/src/env.ts` & `.env.example`; install `posthog-node` and wire `apps/api/src/observability/posthog.ts` (ID-only `account_created` & `onboarding_step_completed`, flushed on shutdown, no-op when unconfigured, `D194`).
- [ ] Add operator CLI `scripts/bootstrap-admin.ts` (`--email <addr>` to grant `admin`, `--reset-2fa --email <addr>` for total-lockout recovery, requiring `--confirm` when `NODE_ENV=production` per `D84`, `D196`).

### T04.06 — `apps/web` Auth, Consent, XState Onboarding, Reactivation & Settings

**Requirements:** `ACC-01`, `ACC-02`, `ACC-03`, `ACC-04`, `ACC-05`.

- [ ] Install `xstate` and `@xstate/react` in `apps/web` (`apps/web/AGENTS.md`). Add optional `VITE_TURNSTILE_SITE_KEY` to `apps/web/src/env.ts` and `.env.example`.
- [ ] Add `apps/web/src/messages/en.ts` holding all user-facing strings (Rule 2; no UI copy literals in TSX).
- [ ] Wire React Router data router + TanStack Query + Better Auth client (`credentials: "include"`) + oRPC client (`ky` with `credentials: "include"`).
- [ ] Implement accessible routes (`WCAG 2.2 AA`, keyboard navigation, visible focus, labelled inputs):
  - `/sign-in`, `/sign-up` (18+ & Terms/Privacy checkbox required before password or Google OAuth), `/forgot-password`, `/reset-password`.
  - `/consent` (blocking post-OAuth 18+ & Terms/Privacy gate for brand-new Google users entering via Sign-In, with Cancel/Delete incomplete account option, `D200`).
  - `/reactivate` (blocking deletion-grace gate showing `deletionScheduledFor`, **Reactivate account**, and **Sign out**, `D202(a)`).
  - `/onboarding` (5-step XState machine hydrated from `auth.session`: Account/consent/IANA timezone → Claim slug with debounced live check → Theme [skippable] → Links [skippable] → Subscribe & Publish [M0 summary / Spec 13 handoff], resuming across reloads/devices, `D199`).
  - `/settings` (Profile + timezone, Email change, Password change/set, Google link/unlink, TOTP 2FA enroll/recovery codes/disable, Active sessions + Sign out all other devices, Data export request/status, Account deletion request + fresh-session re-auth modal for Google-only users).

### T04.07 — Tests & E2E verification

- [ ] API Fastify injection tests covering every auth/session/CSRF/Turnstile/pre-hijack/freshness/2FA/deletion-gate/export/onboarding/slug edge case (MSW for Turnstile, Resend, Google OAuth, PostHog, and R2 as needed).
- [ ] Real Postgres 18 tests (`pnpm test:db`) + Redis/Inngest integration tests (`pnpm test:integration`).
- [ ] Frontend component tests (`Testing Library` + `user-event`) for XState onboarding resume/skip, consent gate, reactivation gate, slug availability, and settings forms.
- [ ] Playwright E2E covering sign-up → consent → claim slug → reload/resume onboarding → sign out → sign in → session management → deletion request → reactivation screen.

### Cross-cutting

- [ ] Update `README.md`, `AGENTS.md`, `GLOSSARY.md` for every touched package/app (`packages/config`, `packages/api-contract`, `packages/db`, `packages/auth`, `apps/api`, `apps/web`) and `GLOSSARY-MAP.md` if new terms appear.
- [ ] Justify every new runtime dependency in the PR / final report (license, bundle cost, maintenance, why stdlib/existing deps don't suffice).
- [ ] Run `pnpm verify`, `pnpm test:db`, `pnpm test:integration`, and `pnpm mutation`.

---

## Decisions that bind this ticket

| ID   | Decision                                                           | Action                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D182 | Build/preview free; checkout gates publish (`S4-1`, `S4-2`)        | Persist onboarding state across checkout; M0 Step 5 is ready for Spec 13 checkout.                                                                                             |
| D183 | Ship TOTP + recovery codes in Spec 4 (`ACC-04`)                    | Enable Better Auth `twoFactor` plugin now.                                                                                                                                     |
| D184 | Global sign-up; 18+ & Terms/Privacy recorded (`S4-5`)              | Store `ageConfirmedAt`, `termsAcceptedAt`, `termsVersion` on `user`.                                                                                                           |
| D185 | Cookie-only everywhere; drop `bearer()` & `isPreviewHost`          | Remove `preview.ts`, its export & tests; share exact `origins` across CORS, `trustedOrigins`, and CSRF.                                                                        |
| D186 | Defer `ACC-06` Linktree import                                     | Do not build Linktree import in Spec 4.                                                                                                                                        |
| D187 | No email verification gate                                         | Set `requireEmailVerification: false`.                                                                                                                                         |
| D188 | Password 15–128 chars, local blocklist, 60m single-use reset       | Apply blocklist at sign-up/change/reset; `revokeSessionsOnPasswordReset: true`; redirect to sign-in.                                                                           |
| D189 | Google linking/unlinking                                           | Auto-link only on verified matching emails; block unlink without a password.                                                                                                   |
| D190 | 30d rolling, 5m signed `cookieCache`, active sessions              | No "Remember me" toggle; expose list + sign out all other devices.                                                                                                             |
| D191 | Minimal `pages` + `slug_claims` (30d cooldown)                     | Atomic claim/rename; keep cooldown rows on delete; 404 during cooldown; no redirect.                                                                                           |
| D192 | Account deletion (14d grace, creator-only)                         | Immediate unpublish + Dodo cancel port; hard delete after 14d; 404 on `/@{slug}` and `/l/{code}`.                                                                              |
| D193 | Data export (≤1h, 24h signed link, 1/24h)                          | Async Inngest job -> private R2 ZIP -> Resend link; recent-auth gate.                                                                                                          |
| D194 | PostHog server-side ID-only (`D135`)                               | Optional `POSTHOG_API_KEY` / `POSTHOG_HOST`; `account_created` & `onboarding_step_completed` with `userId` only.                                                               |
| D195 | Defer welcome email; skip ops sign-up alerts                       | No welcome email and no per-signup `OPS_ALERT_EMAIL`.                                                                                                                          |
| D196 | 2FA admin mandatory; no self-service lockout bypass                | Block admin routes without 2FA; uniform 15–128 char passwords; CLI reset only for total lockout.                                                                               |
| D197 | Pre-hijack guard (`D187`, `D189`)                                  | Refuse auto-linking Google onto unverified password accounts; reject password sign-up on Google-only email.                                                                    |
| D198 | Email change + security notices                                    | Recent auth + uniqueness, immediate apply, notice to old email + password/2FA change notices via Resend REST.                                                                  |
| D199 | 5-step XState onboarding on `user`                                 | Steps 1–2 required in M0; Steps 3–5 skippable/resumable; no forced password for Google users.                                                                                  |
| D200 | First-time Google OAuth consent gate                               | Sign-Up checkbox required before OAuth; blocking `/consent` screen after Sign-In OAuth for new users.                                                                          |
| D201 | Live slug availability endpoint                                    | Authenticated only, 30/min per user, `validateSlug` first, non-identifying reasons.                                                                                            |
| D202 | Explicit reactivation, daily deletion job, real R2, live freshness | Blocking `/reactivate` + API guard; atomic `deletion_claimed_at`; private R2 adapter; 10m live `lastVerifiedAt` + Google `auth_time`/OTP/TOTP; enrolled factor to disable 2FA. |
| D203 | `UPSTREAM_UNAVAILABLE` if R2 unconfigured; Done-when locked        | Fail cleanly if R2 keys absent; satisfy full Done-when + gates.                                                                                                                |

---

## Test requirements (read the `testing` skill before writing any test)

- **Seams:** HTTP boundary (`buildApp().inject`), real Postgres 18 (`TEST_DATABASE_URL`), Upstash Redis shim (`test:integration`), Inngest handshake (`functionsFound === 3`), contract/type tests (`expectTypeOf`), Testing Library + `user-event`, Playwright E2E.
- **TDD loop:** Red → green → refactor per slice.
- **Banned patterns:** No `vi.mock` / `vi.spyOn` on `@saas/*`, Drizzle, or internal modules; no `// Stryker disable` comments; no skipped database tests; no `as` casts instead of proper types/factories.
- **MSW only** for third-party HTTP (Turnstile `siteverify`, Resend REST, Google OAuth token/userinfo, PostHog capture, R2 presigned/S3 mock if local MinIO/R2 isn't configured).
- **Mutation testing:** `pnpm mutation` must pass (**100%** on `@saas/auth` and `@saas/db`).

---

## Execution order

1. `T04.01` (`@saas/config` & `@saas/api-contract`)
2. `T04.02` (`@saas/db` schema, repositories, `0001_auth_accounts.sql`, DB tests)
3. `T04.03` (`@saas/auth` Better Auth, password policy, runtime guards, 100% Stryker, clear `stub: true`)
4. `T04.04` (`apps/api` `/api/auth/*`, Origin CSRF, Turnstile, security notices, freshness & deletion-grace hooks)
5. `T04.05` (`apps/api` oRPC procedures, R2 export adapter, Inngest jobs, PostHog, admin CLI)
6. `T04.06` (`apps/web` `xstate`, `messages/en.ts`, auth/consent/reactivation/onboarding/settings)
7. `T04.07` + `Cross-cutting` (E2E, docs, dependency justification, `pnpm verify`, `pnpm test:db`, `pnpm test:integration`, `pnpm mutation`)

---

## Definition of Done

- All `T04.01`–`T04.07` and `Cross-cutting` checkboxes complete.
- `pnpm verify`, `pnpm test:db`, `pnpm test:integration`, and `pnpm mutation` pass with zero skipped assertions.
- `@saas/auth` `stub: true` removed; `apps/web` `stub: true` preserved until Spec 5.
- Every touched package/app `README.md`, `AGENTS.md`, and `GLOSSARY.md` updated.

---

## Final report format

Include:

1. Summary of changes per package/app with file links.
2. Exact test & verification output (`pnpm verify`, `pnpm test:db`, `pnpm test:integration`, `pnpm mutation`), noting any CI-only Postgres/Redis/Inngest checks if Docker is absent locally.
3. Dependency intake justification for any newly added runtime packages.
4. Any new open items recorded in `decisions_H.md` (expected: none).

---

## Out of scope

- Linktree import (`ACC-06`, Spec 6)
- Full page blocks/themes/publishing/public SSR/edge cache rules (Specs 6–8)
- React Email templates & welcome email (Spec 9)
- Dodo checkout & billing tables (Spec 13)
- Team members/roles (`D109`)
- Admin moderation UI (Spec 15)

---

## Comments
