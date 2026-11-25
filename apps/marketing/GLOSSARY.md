# Glossary — `@saas/marketing`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term              | Meaning here                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| **Profile page**  | A creator's public page at `/{slug}`. The only server-rendered route (`prerender = false`).                     |
| **Slug**          | The creator-chosen path segment in a profile URL. Reserved words are rejected (see `security.md`).              |
| **Short link**    | `/{slug}/l/{nanoid}` or the configured short host. Public pages never call it at build time.                    |
| **Blog post**     | MDX file under `src/content/blog/`, published from the repo, not from the database.                             |
| **Sitemap index** | Build-time `/sitemap-index.xml`; the creator half is served by the API.                                         |
| **Env**           | The `PUBLIC_` variables validated in `src/env.ts` before the Worker boots.                                      |
| **Sentry init**   | Optional locally, required in production; a missing `PUBLIC_SENTRY_DSN` throws before the Worker starts (D153). |

## Boundaries

- Runs on Cloudflare Workers. No TCP sockets, no `pg`, no Node `fs`/`net`.
- Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` — enforced by `.dependency-cruiser.cjs`.
- Zero JavaScript on profile pages; interactivity belongs in `apps/web`.
