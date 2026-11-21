# `@saas/auth`

Better Auth configuration and the session model, imported by `apps/api` only.

## Status

Scaffold plus one executable security rule: `isPreviewHost` decides whether a host may use bearer tokens (D30); it is mutation-tested at 100% and its public signature is pinned by `tests/types.test.ts`. The provider set is decided; the Better Auth wiring is not written.

## Decided

- **Email + password and Google OAuth.** No magic link, no passkeys (D24).
- **`generateId: false`.** The database default produces the UUIDv7 (D10).
- **Cookie domain `.example.com`** in production, so a session set by `api.` is sent to `app.`.
- **Bearer mode on preview hosts**, because `*.workers.dev` and `*.onrender.com` are separate public suffixes (D30).
- **Rate limiting uses the same Upstash instance** as the rest of the API.

## Boundary

- Imported by `apps/api` only; it reads secrets and touches session tables.
- No route handlers here: this package configures auth, the API mounts it.

## Entry points

| Export path        | File       |
| ------------------ | ---------- |
| `@saas/auth`       | `index.ts` |
| `@saas/auth/roles` | `roles.ts` |

`roles.ts` is a dependency-free entry point the SPA can import. It holds the closed `creator | admin` union, the D118 capability matrix, the banned-creator 404 rule and the `requireRole`/`requireOwner` contracts. The real helpers are wired in Spec 4.
