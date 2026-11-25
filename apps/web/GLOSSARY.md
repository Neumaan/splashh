# Glossary — `@saas/web`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term            | Meaning here                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**   | The authenticated SPA itself. There is no marketing content here.                                                   |
| **Draft**       | Editor state held in `localStorage`, mirrored to Upstash every 10 minutes. Never written to Postgres until publish. |
| **Publish**     | The action that writes the page, purges the edge cache by URL and regenerates the OG image.                         |
| **Session**     | The Better Auth cookie (or bearer token on preview hosts). The SPA never sees a database credential.                |
| **Env**         | The `VITE_` variables validated in `src/env.ts` before the bundle boots.                                            |
| **Sentry init** | Optional locally, required in production; `VITE_SENTRY_DSN` absence throws before the app renders (D153).           |

## Boundaries

- Browser code. Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- Talks to `apps/api` only through `@saas/api-contract`.
- `noindex` on every route; this app is never a crawl target.
