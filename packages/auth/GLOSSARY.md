# Glossary — `@saas/auth`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                | Meaning here                                                                                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Clerk identity**  | External user ID returned by `@clerk/backend` `authenticateRequest`, mapped to an internal UUIDv7 `user.id` through `user.clerk_user_id`.                                                                                              |
| **Session**         | Clerk session verified via `@clerk/backend` from Clerk's session cookie or `Authorization: Bearer` header sent by `@clerk/react`.                                                                                                      |
| **Fresh session**   | A verified session whose explicit `auth_time` claim is within 10 minutes (`STALE_EPOCH` if absent; never falls back to `iat` or `Date.now()`).                                                                                         |
| **Password policy** | 15-128 character bounds plus trimmed lowercase match against the local compromised-password blocklist (`D188`).                                                                                                                        |
| **Role**            | `creator` by default or `admin`; capabilities gated through `requireRole` / `roleCapabilities` (`D118`). Admin capabilities, including `abuseReport` `read`/`review`/`erase` (T07.06), also require enrolled 2FA (`twoFactorEnabled`). |
| **IANA timezone**   | Account zone trimmed and validated before save by `assertValidTimezone` with explicit `site.languages.formattingLocale`, matching shared `@saas/i18n` `isValidTimeZone`.                                                               |

## Boundaries

- Full package is imported by `apps/api` only (`apps/web` may import `@saas/auth/roles` only).
- Generates no IDs: Postgres defaults own internal UUIDv7 `user.id` values.
- Authorization is enforced server-side (`requireRole`, `requireOwner`, `requireFreshAuth`).
- Timezone validation uses the configured explicit locale; never host-default `Intl`.
