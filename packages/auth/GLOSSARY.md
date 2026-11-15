# Glossary — `@saas/auth`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term               | Meaning here                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session**        | The Better Auth session cookie, scoped to `.example.com` in production.                                                                                                            |
| **Account**        | A credential record: email+password or Google. No magic link, no passkeys (D24).                                                                                                   |
| **Bearer preview** | On `*.workers.dev` / `*.onrender.com` the session travels as a token in `sessionStorage`, because those hosts are separate public suffixes. `isPreviewHost` is the only allowlist. |
| **Auth tables**    | Tables Better Auth owns; their schema module is private to this package and `@saas/db`.                                                                                            |

## Boundaries

- Imported by `apps/api` only.
- Generates no ids: `generateId: false`, the database default owns them (D10).
