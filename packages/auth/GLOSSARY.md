# Glossary — `@saas/auth`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                 | Meaning here                                                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session**          | Host-only `HttpOnly` Better Auth cookie with a 30-day rolling expiry, 24-hour refresh age, and 5-minute signed `cookieCache` (`D185`, `D190`).                                                                                          |
| **Fresh session**    | A live database-verified session whose `lastVerifiedAt` is within 10 minutes; bypassing `cookieCache` on sensitive actions (`D202c`).                                                                                                   |
| **Password policy**  | 15-128 character bounds plus trimmed lowercase match against the local compromised-password blocklist (`D188`).                                                                                                                         |
| **Pre-hijack check** | Rejecting automatic Google linking onto unverified local password accounts (`D197`).                                                                                                                                                    |
| **Two-factor**       | Enrolled TOTP authenticator + 10 one-time backup codes; mandatory for `admin`, optional for `creator`, operator CLI reset only (`D183`, `D196`).                                                                                        |
| **Auth tables**      | Better Auth tables (`user`, `session`, `account`, `verification`, `two_factor`), private to `@saas/db` and `@saas/auth`.                                                                                                                |
| **Role**             | `creator` by default or `admin`; capabilities gated through `requireRole` / `roleCapabilities` (`D118`).                                                                                                                                |
| **IANA timezone**    | Account zone trimmed and validated before save by `assertValidTimezone` with explicit `site.languages.formattingLocale` (`en-US`), matching shared `@saas/i18n` `isValidTimeZone`; returns the trimmed zone callers persist (`T05.16`). |

## Boundaries

- Full package is imported by `apps/api` only (`apps/web` may import `@saas/auth/roles` only).
- Generates no ids: `generateId: false`, Postgres defaults own them.
- Authorisation is enforced server-side (`requireRole`, `requireOwner`, `requireFreshAuth`).
- Timezone validation uses the configured explicit locale; never host-default `Intl`.
