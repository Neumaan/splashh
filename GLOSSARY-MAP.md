# Glossary Map

This repo is multi-context. Each app and package owns its own `GLOSSARY.md` so that a term means one thing inside one boundary. Read this map first, then open only the glossaries relevant to the topic.

## Contexts

Each file now exists as a scaffold: what the context owns, its boundary, and the terms that are already decided. New terms are added as they are resolved — not invented upfront.

### Apps

- [marketing](./apps/marketing/GLOSSARY.md): public Astro site on Cloudflare Workers — landing page, blog, features, and creator profiles (`prerender = false`)
- [web](./apps/web/GLOSSARY.md): authenticated creator dashboard SPA (Vite + React)
- [api](./apps/api/GLOSSARY.md): Fastify REST API, auth handler, background jobs, and payment webhooks

### Packages

- [config](./packages/config/GLOSSARY.md): the single source of truth for site metadata, plans, routes, and rate limits
- [api-contract](./packages/api-contract/GLOSSARY.md): oRPC + Zod contract shared by API and clients
- [db](./packages/db/GLOSSARY.md): Neon Postgres schema, Drizzle models, and query helpers
- [auth](./packages/auth/GLOSSARY.md): Better Auth configuration and session model
- [ui](./packages/ui/GLOSSARY.md): shared shadcn/ui + Tailwind component library
- [email](./packages/email/GLOSSARY.md): Resend client and React Email templates
- [security](./packages/security/GLOSSARY.md): rate limiting, HMAC verification, crypto utilities, SSRF guard
- [errors](./packages/errors/GLOSSARY.md): AppError types, `assertFound`, outbound-call wrapper, SQLSTATE → HTTP mapping

## Relationships

To be filled in as decisions land. Candidates worth recording here once they're settled:

- **config ← every context**: everything reads site/plan/route/rate-limit values from `@saas/config`; nothing hardcodes them
- **api-contract ↔ api / web / marketing**: the contract is the only channel types cross the API boundary through
- **db ← api**: only the API server talks to Neon; frontends never hold a database connection
- **security ← api**: rate limiting and webhook HMAC checks run as Fastify hooks
- **quota ≠ rate limit**: a **quota** is a plan entitlement (subscribers, emails, quizzes); a **rate limit** is an abuse throttle (requests per window). They are different types and live in different files.
- **ui ← web / marketing**: shared components flow one way, out of the package
