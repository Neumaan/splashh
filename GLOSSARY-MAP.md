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
- [auth](./packages/auth/GLOSSARY.md): Clerk backend verification, session/user helpers, and RBAC guards
- [ui](./packages/ui/GLOSSARY.md): shared shadcn/ui + Tailwind component library
- [page-renderer](./packages/page-renderer/GLOSSARY.md): the shared creator-page renderer — pure markup for the editor preview and the public host (D230, ADR 0014)
- [i18n](./packages/i18n/GLOSSARY.md): shared ICU message resolution, fallback, and Intl formatting helpers
- [email](./packages/email/GLOSSARY.md): Resend client and React Email templates
- [security](./packages/security/GLOSSARY.md): rate limiting, HMAC verification, crypto utilities, SSRF guard
- [errors](./packages/errors/GLOSSARY.md): AppError types, `assertFound`, outbound-call wrapper, SQLSTATE → HTTP mapping

## Relationships

To be filled in as decisions land. Candidates worth recording here once they're settled:

- **config ← every context**: everything reads site/plan/route/rate-limit values from `@saas/config`; nothing hardcodes them
- **api-contract ↔ api / web / marketing**: the contract is the only channel types cross the API boundary through
- **db ← api**: only the API server talks to Neon; frontends never hold a database connection
- **security ← api**: rate limiting and webhook HMAC checks run as Fastify hooks
- **quota ≠ rate limit ≠ provider cap**: a **quota** is a plan entitlement (subscribers, emails, quizzes); a **rate limit** is an abuse throttle (requests per window); a **provider cap** is an external vendor ceiling (Resend sends/day). They are different types and live in different files (D166).
- **email ← api**: every outbound message goes through the Messaging service in `apps/api`; `@saas/email` supplies templates and the Resend client only. No second send path and no second provider in phase one (D148, D166, D174).
- **email → events**: deliverability and per-issue statistics are aggregates in the append-only `events` table; raw `messages` and `email_events` live 30 days (D172, D180).
- **creator** means the owning user, not a separate row (D7); a **suppression** is a hash + scope + reason rule, not a subscriber status (D170).
- **ui ← web / marketing**: shared components flow one way, out of the package
- **webhook event ← api / db**: one inbound provider event, signature-verified before insert, unique per `(provider, provider_event_id)`, retained 30 days (D125); the **handler registry** owns dispatch and the **replay window** is five minutes (D141, D149)
- **job run ← api / db**: a durable Inngest run ledger keyed by `run_id`; the daily maintenance row is the heartbeat (D123)
- **cache key ← config / api**: the deploy-versioned `/@{slug}?v=<deployId>` URL; the purge helper calls Cloudflare by URL and the explicit Worker Cache API layer that stores that key belongs to Spec 7 (D18a, D134, ADR 0006)
- **auth ← api / db**: Clerk JWT sessions (`__session` cookie or `Authorization: Bearer` header), mandatory admin 2FA (`D183`, `D196`), 10-minute live freshness checks (`D202c`), and shared `slug_claims` 30-day cooldown across claims and hard deletes (`D191`).
- **page document ← api-contract / config / db**: the versioned creator page content contract (strict v1 draft and publish schemas, preserved future versions) is owned by `@saas/api-contract` through `pageDocumentSchema`; every bound it enforces is a `limits.content.*` / `blocksPerPage` / `text.*` value in `@saas/config`; `@saas/db` stores only page management metadata (`title`, `status`, `slug`, `published_at`) and never draft or published JSON (D231, D233, D234). `@saas/api-contract` also owns D237 schedule conversion (`parseScheduleInstant`, `formatScheduleForZone`) and visibility windows with a preserved creator zone, accepted open-ended/expired windows and rejected reversed or zero-duration windows. `@saas/page-renderer` and both hosts consume the same contract types (ADR 0014).
- **page-renderer ← api-contract / ui / web / marketing**: `@saas/page-renderer` renders the `pageDocumentSchema` types as pure markup; hosts load `@saas/ui/tokens.css` with `@saas/page-renderer/styles.css` and supply labels, media presentation and the chosen instant, so equal data, time and viewport produce equal markup in the dashboard's sandboxed preview (`apps/web` iframe, links inert) and the public server render (Spec 7, links enabled); `visibleBlocks` applies D237 and `limits.pinnedBlocks` caps the promoted pinned blocks, while `nextVisibilityTransition` hands Spec 7 the next cache-expiry boundary (D230, D237, ADR 0014).
- **pages management ← api-contract / api / db / config / web**: one owner-scoped surface (T06.02, D234) — `@saas/api-contract` declares `pages.list/create/renameTitle/duplicate/delete` and the onboarding claim that carries the title with the slug; `@saas/db` owns the scoped helpers (search-before-pagination keyset batches with the `updated_at desc, id desc` tie-breaker, atomic title+slug claims, cooldown on release); `@saas/config` owns `limits.pages` (batch 20, search 100) and the `/pages` route; `apps/api` implements the handlers and emits the D240 page lifecycle events; `apps/web` renders the `/pages` screen with the typed current-slug deletion (D212). Pages are unlimited (D76), so no context meters them against a plan.
