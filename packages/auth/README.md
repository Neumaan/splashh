# `@saas/auth`

Better Auth configuration, session freshness, password policy, and role/owner guards, imported by `apps/api` (`@saas/auth/roles` is pure data shared with `@saas/web`).

## Status

Real Better Auth configuration backed by `@saas/db`, `@saas/errors`, `@saas/config`, and Upstash `secondaryStorage` (`stub: false`). Cookie-only sessions (`D133`, `D185`), TOTP 2FA (`D183`), 15-128 char NIST SP 800-63B-4 password policy with local blocklist (`D188`), Google pre-hijack protection (`D197`), and 10-minute recent-auth freshness (`D202c`).

## Decided

- **Email + password and Google OAuth.** Cookie-only sessions across every supported environment (`D133`, `D185`; no `bearer()`, no `isPreviewHost`).
- **`generateId: false`.** Postgres defaults produce UUIDv7 ids (`D10`).
- **TOTP 2FA + backup codes.** Mandatory for `admin` accounts, optional for `creator`, audited operator CLI reset only (`D183`, `D196`).
- **Upstash secondary storage** for Better Auth sessions/rate-limit counters with fail-open logging.
- **Explicit-locale IANA timezone validation.** `assertValidTimezone` trims and validates through `Intl.DateTimeFormat` with the configured `site.languages.formattingLocale` (`en-US`) instead of the host default, matching the shared `@saas/i18n` `isValidTimeZone` behavior used by web settings, and returns the trimmed normalized IANA zone for callers to persist and format (T05.16).

## Config keys

This package reads limits and site metadata from `@saas/config` (including the formatting locale for explicit-locale IANA timezone validation) and takes all runtime secrets/endpoints via `CreateAuthDeps` (never reads `process.env` directly).

## Entry points

| Export path                     | File                    |
| ------------------------------- | ----------------------- |
| `@saas/auth`                    | `index.ts`              |
| `@saas/auth/guards`             | `guards.ts`             |
| `@saas/auth/password-policy`    | `password-policy.ts`    |
| `@saas/auth/rate-limit-storage` | `rate-limit-storage.ts` |
| `@saas/auth/roles`              | `roles.ts`              |

`roles.ts` is dependency-free so `apps/web` can import `Actor`, `UserRole`, `isPrivileged`, and `roleCapabilities`.
