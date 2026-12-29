# Tech stack

Working name: [Product name]

This document records the final technology choices for the platform described in `feature.md` and `prd.md`. It follows the final architecture and technology specification and the stack reconciliation decision log, whose decisions are cited as D1 to D47. It adds the phase mapping, the request flows, and the gaps the specification leaves open. The first release is defined in `phase-one.md`, open-source picks are in `opensource.md`, and engineering rules are in `architecture.md`.

## 1. Principles

1. One language. TypeScript runs the marketing site, the dashboard, the API, the background jobs, and the shared types.
2. One repository. A pnpm and Turborepo monorepo holds three apps and the shared packages.
3. Zero hardcoding. Names, domains, routes, plans, and limits come from `@saas/config`, so changing one place changes everything (D12).
4. Only the API touches the database. Cloudflare never connects to Neon (D3a).
5. Public pages are HTML first. Creator profiles ship zero JavaScript by default and are cached at the edge until the creator publishes (D18, D20).
6. Nothing polls the database. The Neon free plan has a hard monthly compute budget, so every design choice protects it (D13).
7. Guardrails are executable. A rule that is not enforced by a tool does not count (D42).

## 2. Architecture overview

| Area | Service or technology | What it handles | Deployment target | Phase |
|---|---|---|---|---|
| Public frontend | Astro (`apps/marketing`) | Landing page, blog, features, and dynamic creator profiles. `output: 'static'`, with `prerender = false` on the profile route | Cloudflare Workers, with edge CDN caching | 1 |
| Creator dashboard | Vite and React (`apps/web`) | Authenticated creator app for links, analytics, quizzes, newsletter, booking, and settings. Never indexed | Cloudflare Workers, as a single-page app | 1 |
| Client state machines | XState | Explicit multi-step flows in the dashboard, such as onboarding and publish | `apps/web`, installed with the first real flow | 1 |
| Backend API | Fastify on Node.js (`apps/api`) | REST API, Better Auth handler, Inngest jobs, Dodo webhooks | Render, as a Node.js web service | 1 |
| Database | Neon PostgreSQL 18 | Serverless Postgres with branching, pooling, and `pgvector` | Neon | 1 |
| Internal database ids | UUIDv7 | Timestamp-ordered ids for fast index inserts | A Postgres 18 column default, `uuidv7()`, never generated in application code | 1 |
| Public short links | `nanoid` | Short URL-safe codes for share links, such as `/l/k9X2mQ8z` | Universal | 1 |
| Database driver | `node-postgres` (`pg`) | Pooled client for the persistent Fastify server | In `@saas/db` | 1 |
| Vector search | `pgvector` | Embeddings and similarity search for the AI assistant | Native Neon extension | 4 |
| ORM | Drizzle ORM | Type-safe queries, schema, and migrations | In `@saas/db` | 1 |
| Authentication | Better Auth | Sessions, email and password, Google OAuth, and cross-subdomain cookies on the parent domain | In `@saas/auth` | 1 |
| Typed API layer | oRPC | End-to-end typed contract with Zod validation and OpenAPI | In `@saas/api-contract` | 1 |
| External HTTP | `ky` | Fetch client with retries and timeouts for third-party APIs | Universal | 1 |
| Structured logging | `pino` | JSON logs with request tracing | Fastify's native logger | 1 |
| Background jobs | Inngest | Event-driven tasks, retries, and scheduled crons | Mounted on Fastify at `/api/inngest` | 1 |
| Email delivery | Brevo, and Amazon SES at scale | Transactional email, receipts, and creator newsletters | In `@saas/email` | 1 |
| Email templates | React Email | Type-safe responsive email templates compiled to HTML | In `@saas/email` | 1 |
| Date and time | `date-fns` and native `Intl` | Date math, relative time, and IANA time zone formatting | Universal | 1 |
| Currency and numbers | `Intl.NumberFormat` | Locale-aware currency and number formatting with no extra code shipped | Universal | 1 |
| File storage | Cloudflare R2 | Images, creator assets, generated share images, and media, with no egress fees | S3-compatible API | 1 |
| Image processing | `sharp` | Resizing and converting avatars and banners to WebP | Fastify backend | 1 |
| Link unfurling | `cheerio` | Reads title, description, and preview image from a pasted link, through a hardened fetcher | Fastify backend | 1 |
| Invoices and PDF | `@react-pdf/renderer` | PDF generation for downloadable invoices | Universal | 3 |
| Cache and rate limiting | Upstash Redis | Sliding-window rate limits, buffered counters, and draft sync. Better Auth's own limiter uses the same Redis | Fastify `preHandler` hook and Better Auth `rateLimit.storage` | 1 |
| Billing and payments | Dodo Payments | Subscriptions, checkout, and HMAC-verified webhooks | Fastify webhook endpoint | 1 |
| Secret scanning | `gitleaks` | Blocks hardcoded credentials | Husky pre-commit and GitHub CI | 1 |
| Secret management | Infisical | Syncs environment variables for the team and production | Production sync | 1 |
| Icons | Phosphor Icons (`@phosphor-icons/react`) | Icon family in six weights | In `@saas/ui` | 1 |
| Design system | shadcn/ui and Tailwind CSS v4 | Accessible primitives, exported as TypeScript source with no package build step | In `@saas/ui` | 1 |
| Observability | Sentry and PostHog | Error tracking and product analytics | Frontend and backend | 1 |
| Testing | Vitest, fast-check, Testing Library, Playwright | Unit, property, component, and end-to-end tests. Stryker audits the guardrail tests | CI, with mutation runs weekly | 1 |
| Repository and CI | GitHub and GitHub Actions | Source, branch protection, and quality gates | GitHub | 1 |

### 2.1 Additions needed by phase one

The specification does not list these, but the first release needs them. Confirm each one.

| Need | Choice | Why |
|---|---|---|
| Calendar sync and Meet links | Google Calendar API through the official client | Booking |
| Newsletter editor | Tiptap | Writing issues |
| Upload malware scan | ClamAV, as a separate service | Lead magnets and uploads |
| Link safety | Google Safe Browsing API and open blocklists | Phishing protection |
| QR codes | `node-qrcode` | Page and link QR codes |
| Calendar date picker | `react-day-picker` | Booking page |

### 2.2 Later phases

| Phase | Layer | Choice |
|---|---|---|
| 2 | WhatsApp | Meta WhatsApp Cloud API through our own adapter |
| 2 | Instagram messaging | Meta Instagram API through our own adapter, with webhooks feeding Inngest |
| 2 | Program engine | Inngest functions, one run per enrollment |
| 3 | Creator payments and payouts | A payout-capable provider, still to be chosen |
| 3 | Tax on creator sales | A tax service, depending on the merchant-of-record decision |
| 3 | Invoices | `@react-pdf/renderer` |
| 4 | AI | Vercel AI SDK behind our own `AiService`, Langfuse for tracing, `pgvector` for retrieval |
| 4 | SMS | MSG91 for India, Twilio elsewhere |

## 3. Domain and hosting topology

- One registered domain with sibling subdomains (D2). `www.` serves the marketing site and creator pages, `app.` serves the dashboard, and `api.` serves Fastify. Better Auth's cross-subdomain cookies need the shared parent domain, and `*.workers.dev` and `*.onrender.com` cannot share cookies. The real domain string is still needed, and it lives in `packages/config/lib/site.ts` as a placeholder until then (D12).
- Page URLs are path-based, `domain.com/{slug}` (D11). One origin consolidates search authority and needs no wildcard DNS or per-creator certificate. It requires a reserved-slug list (`login`, `pricing`, `blog`, `l`, `api`, and others) and slug validation. Astro serves static routes before `src/pages/[slug].astro`, so a real page cannot be shadowed.
- Both frontends run on Cloudflare Workers, not Pages (D9). The Astro adapter supports only Workers, and the free plan fits this traffic. Static asset requests are free and unlimited. Only the dynamic profile routes invoke the Worker and use the 100,000 daily requests on the free plan. The domain's DNS must be on Cloudflare nameservers, which is free.
- All public and shareable pages are Astro pages in `apps/marketing` (D5). `apps/web` is auth-only and `noindex` from day one. A public page placed in the dashboard would be invisible to crawlers and show a blank social preview.
- `.astro` files are a source format and never a public artifact (D15). No `.astro` appears in any URL.
- Environment variables use three prefixes, `VITE_`, `PUBLIC_`, and none, with `@t3-oss/env-core`. CORS is mandatory because there are three origins.
- Preview and staging cannot share a parent domain, so they use Better Auth's `bearer()` plugin, held in `sessionStorage`, with `Access-Control-Allow-Credentials: false` (D30). Production stays cookie-only, and the bearer plugin must be unreachable in the production config.
- Deploy configuration exists from day one (D37): `render.yaml` for the API, and `wrangler.jsonc` for each frontend.

## 4. Config-driven design

Nothing subject to change is written into a component or an API route. Everything resolves from `@saas/config`.

```
packages/config/
├── index.ts          entry point, the surface every app imports
└── lib/
    ├── site.ts       name, branding, domain URLs, social links
    ├── plans.ts      subscription tiers, Dodo product ids, feature quotas
    ├── routes.ts     single source of truth for URL routes across marketing, web, and API
    └── limits.ts     rate limit quotas per route and role
```

- `site.ts` is the one file to edit to rename the product or change the domain.
- Astro's router is the filesystem, so `routes.ts` cannot own page paths. Files decide paths, every `href` imports from `routes.ts`, and a test asserts that every configured route has a file on disk (D16).
- Plans live in `plans.ts`. There is exactly one paid plan and no free tier for now (D9a).
- Environment variables are read only through each app's validated env schema.

## 5. Database

### 5.1 Neon

- Neon's Postgres major version is fixed at project creation, so create the project on Postgres 18. `uuidv7()` is a Postgres 18 function. If the project is already on 16 or 17, the fallback is `$defaultFn(() => uuidv7())` in the Drizzle schema (D10).
- Only the Fastify API holds a database connection (D3a). One query layer, one connection pool, and one owner of wake and suspend behavior.
- Drop Postgres row-level security (D4). With one owner-role connection there is no claim to key a policy off. Every query is scoped by `userId` in the `where`, and a test fails on an unscoped query.
- Better Auth defers to the database for ids with `generateId: false`. Drizzle has no `uuidv7()` helper, so the default is written as `sql\`uuidv7()\``.

### 5.2 Domain model

`user` has many `page` rows, and there is no `creator` table (D7). "Creator" is a product word, not a row. Plans attach to `user`. A `creator` table can be added later without breaking anything.

### 5.3 Invariants live in the database

Every rule Postgres can express is a Drizzle `check()` or a partial unique index with a `where` predicate, not only a Zod refinement or a route guard (D47). A buggy handler still hits a refusal. Zod 4 handles the input boundary with `z.strictObject`, `.refine()`, and `.brand<"...">()`. A brand changes the TypeScript type only, and the runtime parse still runs.

### 5.4 Migrations

Use `drizzle-kit generate` and `migrate` only. `push` is banned outside a throwaway local branch (D17). Neon Free keeps a 6-hour restore window, so a bad migration must be caught the same day. There are no per-PR Neon branches in the first version.

### 5.5 Neon free plan budget

The free plan gives 100 compute-unit hours a month, about 16 days of continuous runtime at the smallest size. Running out suspends the compute with SQLSTATE 53000, which is a hard outage (D13). Rules for `packages/db`:

- Nothing polls the database. No keep-warm ping and no cron shorter than about 30 minutes.
- The pool uses `connectionTimeoutMillis: 10000` and `idleTimeoutMillis: 10000`, plus a one-retry wrapper for `57P01` and `ECONNRESET`. Neon suspends after 5 idle minutes and kills idle connections, so a stale client's first query fails.
- `prepare: false` is not needed. That is a `postgres.js` option, and `node-postgres` sends unnamed statements unless a query is named.
- Aggressive edge caching is a quota mechanism, because every cache hit is a wake-up that did not happen.
- Watch the compute hours against the cap. The exit ramp is Neon's pay-as-you-go Launch plan, which has no monthly minimum.

### 5.6 Local development

Local development and tests use a Docker `postgres:18` container, not a Neon branch (D34). The same major version means the first migration behaves the same locally and in production, and no compute hours are spent developing.

## 6. Caching, publishing, and analytics

### 6.1 Edge cache for creator profiles

- Profiles use a long TTL, measured in hours, plus purge-by-URL on publish (D18). A short TTL would make database wake-ups grow with the number of pages, so Neon would never sleep.
- The cache key is deploy-versioned, `/{slug}?v=<deployId>`, injected at build (D18a). A new deploy can never serve HTML from an old template.
- Purge goes through Cloudflare's purge-by-URL API, called from Fastify. `caches.default.delete()` inside the Worker clears only one data center.
- A Worker response is not cached just because it sends `Cache-Control: s-maxage`. It needs a Cache Rule or an explicit `caches.default` call. Do not treat caching as automatic.
- The first visit, or the first after a purge, renders in the Worker and calls Fastify. Later visitors get cached HTML. Treat any latency figure as measured, never asserted.
- Worker CPU time excludes time spent awaiting I/O, so the Fastify round trip does not use the free plan's 10 ms CPU budget. The budget covers HTML rendering.

### 6.2 Draft and publish

Editing never touches the public page. Only Publish does (D19). Drafts live in three tiers.

1. The browser's `localStorage`, on every keystroke.
2. Upstash, synced every 10 minutes.
3. Postgres, on publish only. Publish is the single cache purge.

Two edge rules. Publish sends the full state, never a delta, so it does not depend on the 10-minute sync having happened. On open, compare timestamps, and the newer draft wins. If both changed, the local draft wins with a visible warning.

### 6.3 Zero JavaScript on profiles

Profile pages ship no JavaScript by default (D20). Video uses `<iframe>` or `<video>`, and links, themes, and avatars are HTML and CSS. Islands appear only where a feature needs one. Click analytics needs no client script, because links go through our own `/l/{nanoid}` redirect.

### 6.4 Short links

`/l/{nanoid}` resolves through the API on every click, with no edge cache and `Cache-Control: no-store` (D23). A stale redirect would send a visitor somewhere the creator already changed. Revisit only if measured latency hurts, and then with a short TTL, never a long one. Codes are inserted under a unique constraint with a retry on collision.

### 6.5 Analytics buffering

Click counts buffer in Upstash and flush to Postgres every 6 hours (D21). Each flush wakes Neon for the full 5-minute idle window, so six-hourly flushes cost about 2.5 compute hours a month, against about 15 percent of the budget for hourly. The cost is up to 6 hours of lost counts if Upstash is lost, and charts that lag by hours.

Page views are not covered by this design. With long-lived cached HTML and no client script, a view is not seen by the origin. See the open decisions.

### 6.6 Share images and sitemap

- Per-creator share images are rendered on Render at publish with satori and resvg in Node, written to R2 as `og/{slug}.png`, and served cached (D26). Rendering in a Worker would need 40 to 90 ms of CPU plus Wasm startup against a 10 ms free budget.
- `sitemap.xml` is a build-time index from `@astrojs/sitemap` listing marketing and blog pages, plus one child, `/sitemap-creators.xml`, that is a Worker route proxying the API, edge-cached and purged on publish (D27).
- The blog is Astro content collections in MDX under `src/content/blog/`, built as static pages (D33). Individual post slugs come from the collection, not from `routes.ts`.

### 6.7 Keeping Render awake

Render's free plan spins down after 15 idle minutes and takes about a minute to wake. Because every click goes through the API, a sleeping API makes every click slow. A cron Worker calls `api.<domain>/health` every 13 minutes (D31). `/health` returns 200 and the uptime and runs no query, because pinging Postgres would contradict D13. One service can stay awake on the free hours.

## 7. Security

### 7.1 Native cryptography in `packages/security`

- Secure randomness uses `crypto.randomBytes()` and `crypto.randomInt()`. `Math.random()` is never used.
- Webhook signatures from Dodo and Brevo are verified with HMAC and compared with `crypto.timingSafeEqual`.

```ts
// packages/security/lib/hmac.ts
import crypto from "node:crypto";

export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
```

### 7.2 Dual ids

1. Internal ids are UUIDv7, supplied by the Postgres column default.
2. Public ids use `nanoid(8)`, inserted under a unique constraint with retry on collision. Page slugs also check a reserved-word list.

### 7.3 Link unfurling is SSRF-hardened

Creator-submitted links are fetched only through `fetchUserUrl` in `packages/security` (D6, D42). It allows HTTPS on port 443 only, resolves DNS and rejects every private, loopback, link-local, and shared-address answer after resolution, pins the socket to the checked address, handles redirects manually with 3 hops at most and rechecks each one, caps the response at about 2 MB, and enforces one 8-second deadline. No credentials are forwarded. There is no second fetch path.

### 7.4 Webhooks

The Dodo webhook is a plain Fastify route, not an oRPC procedure. It uses `fastify-raw-body` registered per route, and `request.rawBody` feeds the HMAC check (D29). Re-serialized JSON changes whitespace and key order, so a parsed object fails valid signatures. The route is size-capped because it is public until the signature passes.

### 7.5 Secrets and rate limits

- `gitleaks` runs in the pre-commit hook and in CI. Infisical syncs environment variables for the team and for Render and Cloudflare.
- The Upstash hook rate limits every public route from `limits.ts`. Better Auth rate limits its own endpoints by default in production, so its `rateLimit.storage` points at the same Upstash instance, and there is one limiter, not two.

## 8. Authentication

Sign-in is email and password plus Google OAuth (D24). There is no magic link and no passkeys at launch. Password sign-in needs no email in the critical path, Google removes signup friction, and magic links would put email deliverability on the login path. The Better Auth Drizzle adapter is the separate `@better-auth/drizzle-adapter` package, used as `drizzleAdapter(db, { provider: "pg" })`.

## 9. Frontend

- The dashboard uses React Router in data-router mode and TanStack Query (D25). `errorElement` handles route errors, and mutations invalidate queries, which matters because publish must invalidate a cached profile. oRPC's React Query utilities connect the two.
- Multi-step flows use XState instead of piling up `isLoading` and `step` booleans (D47). `xstate` and `@xstate/react` are chosen but not installed until the first real machine exists.
- Tailwind CSS v4 (D32). `@theme` lives in CSS, so no `tailwind.config.js` can drift from `packages/config`.
- The React Compiler runs on `apps/web` only, through `@rolldown/plugin-babel`. It is not used on Astro islands.
- Internal packages have no build step (D8). Their `exports` point at TypeScript source, and both Vite-based frontends compile it directly. Only `apps/api` gets a production bundle, built with esbuild.
- `apps/web` never renders public pages, and it is `noindex`.

## 10. Backend and jobs

- Fastify serves the oRPC contract, the Better Auth handler, the Dodo and Brevo webhooks, and Inngest at `/api/inngest`. oRPC replaced ts-rest, which peers on Zod 3, Fastify 4, and React 18 (D41).
- All outbound calls use `ky` through `safeFetch` in `packages/errors`, with an 8-second timeout and retries only on `GET` (D28). The link unfurler has its own `ky` instance in `packages/security` with `retry: 0` and `redirect: "manual"`.
- Error primitives live in `packages/errors`: `AppError`, `assertFound`, `safeTry`, `safeFetch`, and the mapping from Postgres error codes to HTTP statuses (D22). The mapping uses Postgres codes such as `23505`, `23503`, and `23502`.
- Inngest functions handle newsletter sends, booking reminders, bounce processing, and reconciliation with Dodo. Scheduled functions respect the rule that nothing polls the database.
- Email goes through one messaging layer that checks consent, suppression, and limits, and adds one-click unsubscribe headers.

## 11. Internationalization and formatting

- Currency and numbers use `Intl.NumberFormat`.

```ts
export const formatCurrency = (amount: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
```

- Dates and time zones use `Intl.DateTimeFormat` with IANA zones, and `date-fns` for relative dates.
- Country names come from `Intl.DisplayNames`.
- A translation approach for user-facing text is not yet specified. See the open decisions.

## 12. Testing

1. Unit tests with Vitest cover `packages/security`, the config schemas, and Drizzle query helpers.
2. Property tests with fast-check run 200 randomized cases per property against the SSRF guard, the preview-host gate, and error mapping.
3. Component tests with Testing Library cover `packages/ui` and the dashboard pages.
4. End-to-end tests with Playwright run against the real production build in CI. They cover sign-up, a creator profile, link reordering, and checkout.
5. Stryker mutation audits run on a schedule, not in `verify`. `packages/auth` gates at 100 percent and `packages/security` at 90 percent.
6. Integration tests run against the Docker Postgres container. Billing tests use Dodo's test mode.

## 13. Monorepo structure

```
project/
├── apps/
│   ├── marketing/    Astro on Cloudflare Workers: landing, blog, creator profiles (prerender = false)
│   ├── web/          Vite and React on Cloudflare Workers: creator dashboard, single-page app
│   └── api/          Fastify on Render: REST API, Better Auth, Inngest, webhooks
├── packages/
│   ├── config/       site, plans, routes, limits
│   ├── api-contract/ oRPC and Zod contracts, shared end to end
│   ├── db/           Neon Postgres, pg, pgvector, Drizzle schemas and migrations
│   ├── auth/         Better Auth configuration and the preview-host bearer gate
│   ├── ui/           shadcn/ui, Phosphor Icons, Tailwind CSS, exported as source
│   ├── email/        Brevo client and React Email templates
│   ├── security/     SSRF guard, rate limiting hook, constant-time HMAC, crypto utilities
│   ├── errors/       AppError, assertFound, safeTry, safeFetch, Postgres code to HTTP mapping
│   └── example/      the committed template for a new package
├── docker-compose.yml  local Postgres 18
├── render.yaml         API deployment
├── .husky/             pre-commit and commit-msg hooks
├── turbo.json          task pipeline
└── pnpm-workspace.yaml
```

Packages are deep modules (D39). Entry points are the files at the package root, implementation lives in `lib/`, tests live in `tests/`, and every subfolder is private. `architecture.md` describes how this is enforced.

## 14. Phase one request flows

### 14.1 Public creator page

1. A visitor opens `domain.com/{slug}`. Cloudflare serves cached HTML if it has a fresh copy under the current deploy key.
2. On a miss, the Astro route renders in the Worker and calls the API through the oRPC client.
3. The response is cached for hours, and the creator's publish purges it.
4. Links in the page point at `/l/{nanoid}`, so clicks are counted by the API.

### 14.2 Quiz to newsletter to booking

1. The visitor answers the quiz. This is an interactive island on the profile page.
2. The result page asks for an email if the creator turned the gate on, and stores the consent wording.
3. The API creates a pending subscriber tagged with the outcome, and the messaging layer sends the confirmation through Brevo.
4. The subscriber confirms. An Inngest function sends the welcome email, which links to the creator's booking page.
5. The visitor books a slot. The API checks the slot inside a transaction, creates the booking and the Google Calendar event with a Meet link, and schedules reminders as Inngest functions.

### 14.3 Plan purchase

1. The creator starts checkout from the dashboard, using Dodo.
2. Dodo sends a webhook to the Fastify route. The handler verifies the HMAC over the raw body, stores the event by id, and ignores repeats.
3. The billing code updates the stored subscription state, and access follows it.
4. A scheduled Inngest function reconciles stored state with Dodo.

## 15. Phase one data model outline

| Table | Purpose |
|---|---|
| user, session, account | Identity tables from Better Auth. Plans attach to `user` |
| page, page_version | Page JSON, theme, publish state, version history. A user owns many pages |
| short_link | Public codes for share links, and click targets |
| asset | Images, fonts, and files with scan status |
| subscriber, subscriber_tag | Subscribers, status, source, tags, per page |
| consent | Wording, time, source, and proof |
| signup_form | Form settings and consent text |
| issue, issue_send | Newsletter issues and per-recipient delivery status |
| email_event, suppression | Delivery events and suppressed addresses |
| quiz, quiz_version, quiz_response | Definitions, versions, and answers |
| event_type, availability_rule, availability_override | Booking setup |
| calendar_connection | Encrypted Google tokens and selected calendars |
| booking, booking_answer | Bookings and intake answers |
| billing_customer, billing_subscription | Dodo customer and subscription state |
| webhook_event | Verified provider events, stored once |
| click_count | Flushed click totals |
| abuse_report, audit_log | Trust and admin records |

All primary keys come from `uuidv7()`. Keep `webhook_event` append-only. Every table with a user-owned row is queried with the owner in the `where`.

## 16. Build phases

### Phase 1. Link-in-bio, newsletter, booking, and quizzes

All the services in `phase-one.md`, in its milestone order. Start the email provider checks, Google's OAuth verification, and the Meta applications early.

### Phase 2. Programs, WhatsApp, and Instagram

Program runs on Inngest, the WhatsApp and Instagram adapters, the completion dashboard, unified inbox, and source-aware pages.

### Phase 3. Creator commerce

A payout-capable provider, payments, ledger, payouts, tax, store, paid bookings, memberships, buyer library, and invoices. This phase starts when we have a way to pay creators out.

### Phase 4. Growth and AI

Creator directory, affiliates, co-created products, AI features with `pgvector`, SMS, and integrations.

## 17. Limits and costs to watch

Free allowances change, so check each provider's current page before budgeting.

- Cloudflare Workers free plan: 100,000 script requests a day shared across Workers, 10 ms CPU per request, and 128 MB memory. Static asset requests are free and unlimited.
- Neon free plan: 100 compute-unit hours a month, 1 GB storage, and a 6-hour restore window.
- Render free plan: 750 instance hours a month, which keeps one service awake.
- Upstash command quotas. Every counter write and draft sync spends commands.
- Inngest run and step quotas for scheduled sends and reminders.
- Brevo and Amazon SES sending limits and approval for newsletter volume.
- Dodo Payments fees on creator plans.
- Later phases add WhatsApp conversation charges, SMS, payment fees, fraud losses, video, and AI usage.

## 18. Confirm before building

1. The real domain string, and DNS moved to Cloudflare nameservers (D2, D12).
2. The Neon project is created on Postgres 18.
3. How custom domains for creators would work. The final design uses one origin with path-based slugs, which conflicts with per-creator domains.
4. How page views are counted with long-lived cached HTML and no client script.
5. Dodo Payments acceptance policy, eligible countries for the account holder, and payment methods in India.
6. Brevo and SES approval, domain authentication, daily limits, and when to move newsletter volume to SES.
7. Google OAuth verification for calendar scopes.
8. The Cache Rule or explicit cache call that makes Worker responses cacheable, verified in a real deploy.
9. Data protection duties under India's Digital Personal Data Protection Act and GDPR, including where data is stored.
10. For phase two, WhatsApp business verification and Meta app review timelines.

## 19. What to leave for later

- Microservices and Kubernetes.
- A separate search engine. Postgres full-text search covers early needs.
- A native mobile app. Ship the dashboard as a progressive web app first.
- A dedicated analytics database before the click data outgrows Postgres.
- Per-PR Neon branches, until end-to-end tests need seeded data.
- Creator payments and payouts, until a payout method exists.

## 20. Open decisions

1. The domain string.
2. Plan name and price for the single paid plan, and whether there is a trial.
3. Page fields, link fields, and theming, which wait for your PRD.
4. How page views are counted.
5. The translation approach for user-facing text.
6. The payout-capable payment provider for phase three.
7. Prettier settings, which are parked and non-blocking.
8. Whether Inngest runs in its cloud or self-hosted.
