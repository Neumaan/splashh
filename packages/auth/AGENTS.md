# Working in `@saas/auth`

## What this package owns

Better Auth configuration (`createAuth`), NIST 15-128 char password policy (`validatePasswordPolicy`, `assertValidPassword`), authorization and freshness guards (`requireRole`, `requireOwner`, `requireFreshAuth`, `isSessionFresh`, `extractGoogleAuthTime`, `assertAutoLinkAllowed`, `assertPasswordSignUpEmailAvailable`, `assertValidTimezone`), and the fail-open `secondaryStorage` adapter. `assertValidTimezone` trims and validates with explicit `site.languages.formattingLocale`, matching the shared `@saas/i18n` `isValidTimeZone` behavior used by `apps/web` profile settings, and returns the trimmed normalized zone that callers persist.

## What it must never do

- **No new auth methods without a decision.** Email+password, Google OAuth, and TOTP + backup codes are the whole set.
- **No bearer token auth or preview-host bypass.** Sessions are host-only `HttpOnly` cookies in every supported environment (`D133`, `D185`).
- **Never generate ids in TypeScript.** `generateId: false`; the database default owns them (`D10`).
- **Never validate timezones with host-default `Intl`.** Use the configured explicit `site.languages.formattingLocale` (matching shared `@saas/i18n` `isValidTimeZone`) so server/client validation and formatting agree. Keep timezone input bounded/validated before save, persist the trimmed zone returned by `assertValidTimezone`, and preserve the stored IANA zone for client formatting.
- **Never log or persist raw client IP addresses.** `databaseHooks.session.create.before` strips `ipAddress` to `null` (`D91`).
- **Keep `@saas/auth/roles` pure data.** `apps/web` imports it; keep Better Auth, Postgres, and secrets out of `roles.ts`.
