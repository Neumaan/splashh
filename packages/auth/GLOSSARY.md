# Glossary — `@saas/auth`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                | Meaning here                                                                                                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Session**         | The Better Auth session cookie, scoped to `.splashh.me` in production (host open: S2-4).                                                                                                                                                                                                              |
| **Account**         | A credential record: email+password or Google. No magic link, no passkeys (D24).                                                                                                                                                                                                                      |
| **Bearer preview**  | On `*.workers.dev` / `*.onrender.com` the session travels as a token in `sessionStorage`, because those hosts are separate public suffixes. `isPreviewHost` is the only allowlist.                                                                                                                    |
| **Auth tables**     | Tables Better Auth owns; their schema module is private to this package and `@saas/db`.                                                                                                                                                                                                               |
| **Role**            | `creator` by default. `admin` is the only elevated role in phase one. There are two admins.                                                                                                                                                                                                           |
| **Admin plugin**    | Better Auth's admin plugin supplies the role and ban fields. Impersonation is off; admin operations are wrapped in oRPC before they are exposed.                                                                                                                                                      |
| **Admin scope**     | Search creators, view pages and subscribers, suspend pages, pause sending, review reports, set audited overrides, ban/unban, force sign-out, resend verification, purge cache, takedown and audit log. No impersonation, no provider-token decryption, no editing outside moderation; refunds are P3. |
| **Admin bootstrap** | The operator command that grants `admin` to a real account. It takes an email, refuses in production without `--confirm`, and never ships a hardcoded admin address.                                                                                                                                  |

## Boundaries

- Imported by `apps/api` only.
- Generates no ids: `generateId: false`, the database default owns them (D10).
- Authorisation is a server concern. The SPA may hide a control, but the API enforces the role.
