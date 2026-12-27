# `@saas/auth`

Clerk authentication configuration, session freshness, password policy, and role/owner guards, imported by `apps/api` (`@saas/auth/roles` is pure data shared with `@saas/web`).

## Status

Active Clerk integration backed by `@clerk/backend`, `@saas/errors`, and `@saas/config` (`stub: false`). Better Auth has been removed.

## Decided

- **Clerk hosted authentication.** Sign-in, sign-up, OAuth, password reset, and 2FA run through Clerk (`@clerk/react` on `apps/web`, `@clerk/backend` on `apps/api`).
- **Internal UUIDv7 user IDs.** Clerk user IDs map to `user.clerk_user_id` in Postgres so all internal foreign keys stay UUIDv7.
- **Owner-scoped session revocation.** `revokeSession(clerkUserId, sessionId)` verifies session ownership before revoking in Clerk.
- **Strict freshness checks.** `resolveAuthTime` trusts only an explicit `auth_time` claim and falls back to `STALE_EPOCH` (never `iat` or `Date.now()`).
- **Explicit-locale IANA timezone validation.** `assertValidTimezone` trims and validates through `Intl.DateTimeFormat` with `site.languages.formattingLocale`.
- **Admin capabilities require enrolled 2FA.** `requireRole` refuses admin actions when `actor.twoFactorEnabled` is false; the visitor-report moderation resource (`abuseReport`: `read`, `review`, `erase`, T07.06) uses this guard on every operator request.

## Config keys

This package reads limits and site metadata from `@saas/config` and takes runtime secrets/keys via `CreateClerkAuthDeps` (never reads `process.env` directly).

## Entry points

| Export path                  | File                 |
| ---------------------------- | -------------------- |
| `@saas/auth`                 | `index.ts`           |
| `@saas/auth/guards`          | `guards.ts`          |
| `@saas/auth/password-policy` | `password-policy.ts` |
| `@saas/auth/roles`           | `roles.ts`           |

`roles.ts` is dependency-free so `apps/web` can import `Actor`, `UserRole`, `isPrivileged`, and `roleCapabilities`.
