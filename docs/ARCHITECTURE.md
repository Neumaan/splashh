# Architecture and technology stack specification

This document records the architecture, technology stack and engineering standards for this repository. It follows the working decision log, `.scratch/stack-reconciliation/decisions_H.md` (through D227). When the two disagree, the decision log is newer and wins, and this file gets corrected.

Product name is Splashh. The registered domain is `splashh.me`. Every hostname, route, plan and limit below is read from `@saas/config`, never typed into application code.

---

## 1. High-level architecture overview

| Area                  | Technology                                                                 | What it handles                                                                                                                                  | Runs on                                                         |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Public frontend       | Astro (`apps/marketing`)                                                   | Landing page, blog, creator pages. `output: 'static'`, with `prerender = false` on the creator-page route. Zero client JavaScript by default     | Cloudflare Workers, behind the edge cache                       |
| Creator dashboard     | Vite + React (`apps/web`)                                                  | Authenticated app: pages, links, analytics, settings. React Router (data router) and TanStack Query. React Compiler via `@rolldown/plugin-babel` | Cloudflare Workers, assets only, SPA fallback                   |
| Client state machines | XState                                                                     | Multi-step SPA flows (onboarding, publish, checkout) instead of boolean flags. Installed when the first real flow needs it                       | `apps/web`                                                      |
| Backend API           | Fastify 5 on Node 26 (`apps/api`)                                          | oRPC procedures, Clerk JWT verification, Inngest handler, Dodo and Resend webhooks, link redirects, rate limiting                                | Render Free web service, Virginia                               |
| Database              | Neon PostgreSQL 18                                                         | Single source of truth. Free plan with guardrails (section 5). Region `aws-us-east-1`, fixed at project creation                                 | Neon                                                            |
| Internal IDs          | UUIDv7                                                                     | Primary and foreign keys                                                                                                                         | Postgres column default `uuidv7()`, never generated in app code |
| Public short links    | `nanoid`                                                                   | 8-character codes for `/l/{code}` redirects only                                                                                                 | Fastify                                                         |
| Database driver       | `node-postgres` (`pg`)                                                     | Pooled client for the persistent Fastify process                                                                                                 | `@saas/db`                                                      |
| ORM                   | Drizzle ORM + `drizzle-kit`                                                | Schema, queries, generated migrations. `casing: "snake_case"` on both the runtime client and `drizzle.config.ts`                                 | `@saas/db`                                                      |
| Vector search         | `pgvector`                                                                 | Embeddings for the AI assistant, if the PRD keeps it                                                                                             | Neon extension                                                  |
| Authentication        | Clerk (`@clerk/backend` + `@clerk/react`)                                  | Hosted sign-in/sign-up/MFA/OAuth. Internal UUIDv7 `user` rows map via `user.clerk_user_id`                                                       | `@saas/auth` & `apps/web`                                       |
| Typed API layer       | oRPC                                                                       | Contract, server, client, OpenAPI and React Query utilities on Zod 4 (Standard Schema)                                                           | `@saas/api-contract`                                            |
| Outbound HTTP         | `ky`                                                                       | General calls go through `safeFetch` (8 s timeout, retries on `GET` only). The SSRF fetcher has its own instance                                 | `@saas/errors`, `@saas/security`                                |
| Logging               | `pino`                                                                     | Fastify's built-in logger, `requestId` on every line, IP and auth headers redacted                                                               | `apps/api`                                                      |
| Background jobs       | Inngest Cloud, Free plan                                                   | Event-driven jobs and crons. Events carry ids only                                                                                               | Handler mounted at `/api/inngest`                               |
| Email delivery        | Resend (Pro before beta)                                                   | Transactional mail, receipts, creator newsletters. The only email provider                                                                       | `@saas/email`                                                   |
| Email templates       | React Email                                                                | Responsive JSX templates compiled to HTML                                                                                                        | `@saas/email`                                                   |
| Date and time         | `date-fns` + native `Intl`                                                 | Relative time and IANA zone formatting. No `date-fns-tz`                                                                                         | Universal                                                       |
| Currency and numbers  | `Intl.NumberFormat`                                                        | Locale-aware formatting at 0 kB                                                                                                                  | Universal                                                       |
| File storage          | Cloudflare R2                                                              | Private drafts and creator media, generated OG images                                                                                            | S3-compatible API                                               |
| Image processing      | `sharp`                                                                    | Avatar and banner resizing to WebP                                                                                                               | Fastify                                                         |
| OG image rendering    | `satori` + `resvg`                                                         | Per-creator preview images, rendered in Node on publish and written to R2 as `og/{slug}.png`                                                     | Fastify                                                         |
| Link unfurling        | `cheerio` behind `fetchUserUrl`                                            | Title, description and OG image from a creator-supplied URL                                                                                      | Fastify                                                         |
| Invoices and PDF      | `@react-pdf/renderer`                                                      | Downloadable invoices. Scope depends on the PRD                                                                                                  | Universal                                                       |
| Cache and rate limits | Upstash Redis, Free plan (500K commands/month)                             | Sliding-window rate limits, click counters, draft cache. Region `us-east-1`                                                                      | Fastify                                                         |
| Billing               | Dodo Payments                                                              | One paid plan, `pro`, billed monthly or yearly. Webhooks verified with the `dodopayments` SDK                                                    | Fastify webhook route                                           |
| Bot protection        | Cloudflare Turnstile                                                       | Dashboard sign-up, sign-in and password reset only                                                                                               | `apps/web` and `@saas/auth`                                     |
| Secret scanning       | `gitleaks`                                                                 | Blocks committed credentials                                                                                                                     | Lefthook `pre-commit` and GitHub CI                             |
| Secret management     | Platform-native secrets                                                    | Render env, GitHub Actions secrets, local `.env`. Infisical is deferred (section 4.7)                                                            | Render, GitHub                                                  |
| Icons                 | `@phosphor-icons/react`                                                    | Six weights: regular, bold, duotone, fill, light, thin                                                                                           | `@saas/ui`                                                      |
| Design system         | shadcn/ui + Tailwind CSS v4                                                | Accessible primitives exported as TypeScript source. `@theme` in CSS, no `tailwind.config.js`                                                    | `@saas/ui`                                                      |
| Error tracking        | Sentry                                                                     | Unexpected 5xx only. Required in production, optional locally                                                                                    | `apps/api`                                                      |
| Product analytics     | PostHog                                                                    | Server-side, ID-only. Deferred to the auth spec. No client JavaScript on public pages                                                            | `apps/api`                                                      |
| Uptime monitoring     | Better Stack, Free plan                                                    | Two monitors every 3 minutes plus a public status page                                                                                           | `status.splashh.me`                                             |
| Testing               | Vitest, fast-check, expect-type, Testing Library, Playwright, MSW, Stryker | Unit, property, type-level, component, E2E and mutation tests (section 9)                                                                        | Local hooks, CI, scheduled workflows                            |
| Repository and CI     | GitHub + GitHub Actions                                                    | Source, pull requests, quality gates, deploy workflow                                                                                            | GitHub Free, private repository                                 |
| Dependency updates    | Renovate, OSV-Scanner                                                      | Renovate reports what is outdated. OSV-Scanner reports what is already vulnerable                                                                | GitHub                                                          |

---

## 2. Domains and runtime topology

One registered domain, `splashh.me`. Public pages live on the apex.

| Host                | Serves                                       | Runs on                            |
| ------------------- | -------------------------------------------- | ---------------------------------- |
| `splashh.me`        | Marketing, blog, creator pages at `/@{slug}` | `apps/marketing` Worker            |
| `www.splashh.me`    | 301 redirect to the apex                     | Cloudflare                         |
| `app.splashh.me`    | Dashboard SPA                                | `apps/web` Worker, assets only     |
| `api.splashh.me`    | Fastify API                                  | Render, unproxied (DNS-only CNAME) |
| `status.splashh.me` | Public status page                           | Better Stack, DNS-only CNAME       |

Rules that follow from this layout:

- The public host is always read from `site.ts`. Preview hosts override their own origin and API URL through env.
- Every public or shareable page is an Astro page in `apps/marketing`. `apps/web` is auth-only and `noindex` from day one, because a pure SPA is invisible to crawlers and renders a blank social preview.
- `.astro` is a source format. No URL contains `.astro`, and source files are never reachable over HTTP. The Workers upload `dist/` only.
- Only the Fastify API holds a database connection. Cloudflare Workers never talk to Neon. The marketing Worker fetches creator data from the API.
- The API stays unproxied. This keeps its traffic off the 100k/day Worker cap and out of Bot Fight Mode, and it means the API never trusts `CF-Connecting-IP`. Cookies still work because the browser talks to `api.splashh.me` directly (section 4.5).
- Workers need the zone on Cloudflare nameservers.
- Free-plan Workers have a 10 ms CPU budget per invocation and 100k script requests per day. Static assets are free and unlimited. CPU time excludes time spent waiting on I/O, so the Fastify round trip does not count against the budget. HTML rendering does.
- Creator profiles are `/@{slug}`. A public page promoted out of `apps/web` is a deliberate migration, not a default.
- Previews. `apps/web` previews are off. `apps/marketing` previews are read-only, with mutations disabled and never proxied to production. Previews send `X-Robots-Tag: noindex, nofollow` or sit behind Cloudflare Access. API CORS has no wildcard `*.workers.dev` origin, and no production dumps are used in development.

---

## 3. Config-driven architecture (`packages/config`)

Nothing that can change is hardcoded in a component or route. Names, domains, routes, plans, quotas and rate limits resolve from `@saas/config`.

The package has five public entry points at the package root. Implementation lives in `lib/`. There is no aggregate barrel, so marketing does not bundle plan quotas.

```
packages/config/
├── site.ts        # Name, canonical URL, app and api subdomains, www redirect, support email
├── plans.ts       # The pro plan, intervals, Dodo product ids, quotas, entitlementsFor(planId)
├── routes.ts      # Typed route builders by surface: marketing, app, api, public
├── limits.ts      # Rate limits, Upstash budget, click buffer, ops thresholds
├── defaults.ts    # Product defaults: double opt-in, reminder timing, badge
└── lib/           # Private implementation, not exported
```

What each file owns:

- `site.ts`. Name `Splashh`, canonical `https://splashh.me`, `app.` and `api.` subdomains, the `www` redirect and `support@splashh.me`. Social links stay out until the accounts exist.
- `plans.ts`. One plan, `pro`, at $5 per month or $48 per year, USD base, no trial and no free tier. The plan holds a Dodo product id per interval (`DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`). Quotas cover subscribers, monthly marketing emails, quizzes, event types, version history, custom CSS, custom embeds, uploaded fonts and team seats. Every limit is per creator, and pages are unlimited. `teamSeats: 1` means the creator only. A price change is a new Dodo product, an env id and a config row. Per-creator overrides are database rows, not config.
- `routes.ts`. Files decide paths. Every `href` imports from here, and a repo test asserts every configured marketing route has a file under `apps/marketing/src/pages/**` and every app route has a route module. Only routes whose files exist are declared. Slug rules and the reserved-name list live in config too (section 4.2). Blog post slugs come from the content collection, not from config.
- `limits.ts`. Per-route rate limits (per IP, per email, per creator), the Upstash command budget split, `analytics.clickBuffer` intervals, and `ops` retention and alert thresholds.
- `defaults.ts`. Double opt-in on, one booking reminder 12 hours before, confirmation link TTL 8 hours, "Made with Splashh" badge on by default and removable by the creator.

Validation is compile-time (`as const satisfies`) plus Vitest invariants: unique paths, leading slash, no trailing slash except `/`, reserved names disjoint from route segments, positive integers, unique plan ids. Config changes ship through a pull request, `pnpm verify` and a deploy.

Feature flags have two homes. Static, deploy-time product flags live in `@saas/config`. Runtime operational switches (for example pausing sending) live in the `settings` table and are read once per request with no cross-request cache.

---

## 4. Cryptography, identity and security

### 4.1 Cryptography (`packages/security`)

- Randomness. `crypto.randomBytes()` and `crypto.randomInt()` for tokens, OTPs and salts. `Math.random()` is banned.
- Hand-written crypto is confined to `packages/security/lib/**`. An ast-grep rule rejects `node:crypto`, `createHash`, `createHmac`, `createCipheriv`, `randomBytes`, `crypto.subtle` and `Math.random` anywhere else.
- Webhook verification signs the raw bytes, so parsing first breaks the signature. Dodo webhooks use the `dodopayments` SDK's `unwrap()` over the raw body, with a 5-minute timestamp tolerance and `DODO_PAYMENTS_WEBHOOK_KEY`. Resend webhooks use Svix HMAC-SHA256 over the raw body with `RESEND_WEBHOOK_SECRET`, and `svix-id` is the idempotency key. Both routes register `fastify-raw-body` per route (`config: { rawBody: true }`), size-capped, because the endpoint is public until the signature passes. Both are plain Fastify routes, not oRPC procedures.
- Constant-time comparison is mandatory wherever a signature or token is compared by hand, for example the form timing token:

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

- Sensitive-field encryption (Google tokens and similar). AES-256-GCM, with purpose keys derived by HKDF-SHA256 from a 32-byte master. Envelope `sp1.<keyId>.<purpose>.<iv>.<tag>.<ct>`. The additional authenticated data is `userId:field:purpose`, so a ciphertext moved to another owner or field fails to decrypt. The key ring is `SENSITIVE_DATA_KEYS` with `SENSITIVE_DATA_KEY_ID` naming the current key. Reads re-encrypt lazily under the current key. Failures raise a typed `DecryptionError`. Tests cover tampering, wrong AAD, wrong key, wrong purpose and truncation. An ADR records the design.

### 4.2 Identity: UUIDv7, nanoid and slugs

1. Database keys use UUIDv7. Postgres 18 supplies them through a `uuidv7()` column default. Timestamp ordering keeps B-tree inserts fast while ids stay globally unique. Drizzle has no `uuidv7()` helper, so the default is `sql\`uuidv7()\``.
2. Short link codes use `nanoid(8)`, for `/l/{code}` only. They are inserted under a unique constraint and retried on collision.
3. Creator page slugs are chosen by the creator, not generated. A slug is 3 to 30 characters of lowercase `a-z0-9-`, starts and ends alphanumeric, has no `--`, is not all digits, and is stored lowercase. The `@` in `/@{slug}` is a fixed prefix, not part of the slug. Because `/@{slug}` cannot collide with a product route, the reserved list holds only brand, impersonation and system names: `admin`, `administrator`, `root`, `mod`, `moderator`, `staff`, `team`, `official`, `verified`, `support`, `help`, `security`, `abuse`, `billing`, `payments`, `legal`, `privacy`, `terms`, `dmca`, `copyright`, `splashh`, `splash`, `www`, `mail`, `email`, `api`, `app`. Matching is exact and case-insensitive.

### 4.3 Authentication and roles

- Sign-in methods at launch are email and password, plus Google OAuth. There is no magic link and no passkey yet.
- Cookies are SameSite=Lax, Secure, HttpOnly and host-only on `api.splashh.me`, with no `Domain=` attribute. No other subdomain can read them.
- Production is cookie-only. There is no bearer auth and no preview-host auth path.
- Clerk handles sign-in, sign-up, password reset, MFA, and hosted auth throttling. API step-up freshness challenges are rate-limited through Upstash.
- Roles are `creator` (default) and `admin`, stored on `user` (`role`, `banned`, `banReason` and `banExpires`). `requireRole` lives in `packages/auth`. Admin bootstrap is an operator command that takes an email and refuses to run in production without `--confirm`. There is no hardcoded admin address. A `support` role is added when a support person exists.
- A creator can create, read, update and delete their own pages, links, themes, quizzes, events, bookings, subscribers, forms and media, publish and unpublish, read their own analytics, export their data, manage their billing and delete their account. They have no access to another creator's data and no admin endpoints.
- An admin can search creators, view their pages and subscribers, suspend a page, pause sending, review abuse reports, set per-creator plan, limit and flag overrides (audited, no deploy), ban and unban with a reason and expiry, force sign-out, resend verification, purge cache, take down abusive content and read the audit log. An admin cannot impersonate, decrypt Google tokens or edit creator content outside moderation. Refunds are later work.
- A banned creator's public page returns 404 with no data and the cache is purged. The dashboard shows the ban reason.

### 4.4 Abuse controls

- Enforcement is API-only. A Fastify `preHandler` uses `@upstash/ratelimit` with a sliding window. `@saas/security` is Node-only, so the hook cannot run on the marketing Worker. The `preHandler` is a hard gate that must exist before any auth or public write route ships.
- Rate-limit keys are the route, an HMAC-SHA256 of the IP or email under `RATE_LIMIT_SALT` (truncated), and a user, email or creator id. Redis never sees a raw IP or email. The client IP comes from `request.ip` with `trustProxy: 1`.
- Clerk handles sign-in/sign-up/reset throttling. Our hook owns step-up freshness OTP, newsletter signup, the contact form, booking creation, quiz submission and checkout. `/l/:code` has an in-memory per-IP limiter and no Upstash call. Every ceiling, window and store choice lives in `limits.ts`. Per-IP ceilings are burst protection, and the per-email and per-creator limits do the real work.
- A limit hit returns 429 with `Retry-After` in seconds, `RATE_LIMITED`, a generic message and no `X-RateLimit-*` headers. If Upstash is down, the limiter fails open with a Sentry error and a per-minute warning log.
- Bot protection is layered. Newsletter signup uses double opt-in. Public forms carry a honeypot and a signed timing token (minimum fill 2 seconds, maximum age 30 minutes). Turnstile guards dashboard sign-up, sign-in and password reset. On a siteverify network error or timeout (2 to 3 seconds) Turnstile fails open with an alert. A missing or explicitly invalid token fails closed. Bot Fight Mode stays off, and there is no Cloudflare edge rate rule because the API is unproxied.
- The Upstash budget is 500K commands per month, split in `limits.budget` across rate-limit checks, the auth limiter, draft sync, the click buffer and headroom, with alerts at 70% and 90%.

### 4.5 CORS, CSRF and request origin

- Allowed origins are `https://app.splashh.me` and `https://splashh.me`, read from `site.ts`. Credentials are on. Methods are `GET`, `POST` and `OPTIONS`. Allowed headers are `content-type` and `x-request-id`. `maxAge` is 600. Local development uses exact-match dev origins from env.
- Unsafe routes (`/api/rpc`) require an `Origin` header that is present and allowlisted. Webhook routes and `/api/inngest` are exempt because signature verification gates them. Clerk's `authorizedParties` comes from the same allowlist.

### 4.6 SSRF

Every user-supplied URL goes through `fetchUserUrl` in `packages/security`. There is no second fetch path. The fetcher accepts HTTPS on port 443 only, resolves DNS and rejects every non-public answer (private, loopback, link-local, CGNAT, IPv4-mapped IPv6), pins the socket to the checked address, follows redirects manually for at most 3 hops with a re-check on each, caps the response at 2 MB and enforces one 8 s deadline. No credentials are forwarded, and there is no allowlist in phase one. A block logs `{ reason, host, resolvedIp, actorId?, linkId?, requestId }`, never the full URL or the response body, and Sentry gets a breadcrumb rather than an exception.

### 4.7 Secrets and environment

- Each app validates its environment at boot in `src/env.ts` with `@t3-oss/env-core`, using `emptyStringAsUndefined: true`. The API reads unprefixed variables, marketing uses `PUBLIC_`, and web uses `VITE_`. Invalid required env exits non-zero and prints names only. A test asserts every schema key appears in that app's `.env.example`.
- Required API variables include `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `SENSITIVE_DATA_KEYS`, `SENSITIVE_DATA_KEY_ID`, `RATE_LIMIT_SALT`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` and `DODO_PAYMENTS_WEBHOOK_KEY`. `SENTRY_DSN` is required in production. Other provider keys are optional, and a missing key turns its feature off. `/health` reports booleans, never values.
- Secrets live in platform-native stores: Render env for the API, `wrangler secret` only if a Worker needs one, GitHub Actions secrets for CI, and a local `.env` copied from `.env.example`. Infisical is deferred until a second operator or a real rotation need exists. `docs/secrets.md` lists each secret's owner, rotation cadence and leak response.
- `gitleaks` runs in the Lefthook `pre-commit` stage (when installed) and in CI. `.gitleaks.toml` is checked in. A missing local binary skips only the local scan, and CI still blocks the merge.

### 4.8 Privacy and logging

- Pino redacts `x-forwarded-for`, `cf-connecting-ip`, authorization and cookie headers, and drops `remoteAddress`. No raw IP is stored in Postgres.
- Sentry runs with `tracesSampleRate: 0` and `sendDefaultPii: false`, reports unexpected 5xx only (never an `AppError` 4xx), tags `requestId`, and scrubs emails and tokens in `beforeSend`.
- Inngest events and webhook rows hold ids and the minimum payload. Event payloads never carry rows or personal data, and handlers re-read Postgres by id.

---

## 5. Data layer and the Neon budget

### 5.1 Domain model

`user` has a one-to-many relationship with `page`. There is no `creator` table. "Creator" is a product word, not a row. Plans attach to `user`. A `creator` table can be added later without breaking anything.

### 5.2 Connections

- The running API uses the pooled `DATABASE_URL`. `DIRECT_URL` is for migrations only and stays unused at runtime until the Starter plan.
- Pool settings are `max: 5`, `connectionTimeoutMillis: 10000`, `idleTimeoutMillis: 10000`, `query_timeout` of 10 to 15 seconds and `application_name: splashh-api`. A `pool.on('error')` handler is required, because Neon drops idle sockets after suspend and an unhandled pool error would crash the process. The pool is lazy and nothing queries at boot.
- `withDbRetry` retries once on `57P01` and `ECONNRESET`, for reads and idempotent writes only. It never wraps a statement inside an open transaction.
- `prepare: false` is not needed. That is a `postgres.js` option, and `pg` sends unnamed statements unless a query is named.

### 5.3 Tenant isolation without RLS

Postgres RLS is dropped. With one owner-role connection there is no claim to key a policy on and no non-owner connection to enforce it. Isolation comes from three things:

- `ownedBy(userId)` query helpers in `packages/db`.
- An ast-grep rule that bans raw Drizzle calls under `apps/**`.
- A cross-user invisibility test for every helper, proven first on a test-created fixture table so the harness can be seen to fail.

### 5.4 Constraints and time

- Every invariant Postgres can express is a Drizzle `check()` or a partial unique index with a `where` predicate. A buggy handler still hits a refusal. Zod 4 `.refine()`, `.superRefine()` and `.brand<"...">()` handle the input boundary. A brand changes the type only, and the runtime parse still runs.
- Every timestamp is `timestamptz` in UTC, with `created_at` and `updated_at` defaulting to `now()`. The creator's IANA zone lives on `user`.
- Tables are snake_case plural, fields are camelCase in TypeScript. M0 creates `webhook_events` and `settings` only. `job_state` waits until a job needs a durable cross-run cursor. `audit_log` arrives in M8. The Spec 14 `events` table is append-only, with an `(creator_id, occurred_at, id)` index, so a future dispatcher can read it by cursor. Outbound webhooks are out of phase one.
- `settings` is `key` (text primary key), `value` (jsonb), `updated_at` and `updated_by` (nullable text, no foreign key until `user` exists). A Zod schema map validates each key.
- Retention is hard delete by default, with `deleted_at` only where a grace period is a product requirement. `webhook_events` keep 30 days, `settings` forever, `audit_log` 2 years, `events` for life, billing records as accounting requires.

### 5.5 Migrations

- `drizzle-kit generate` and `migrate` only. `push` is banned outside a throwaway local database. Render Free has no `preDeployCommand`, so migrations run in the deploy workflow (section 11), never in the build command or at boot.
- Migrations are expand-then-contract and backward compatible for one release. There are no down migrations. Rollback is the previous build plus a forward fix.
- A contract step (dropping a column or table) ships in its own pull request, after the app change that stopped using it is live. Otherwise old code keeps running while the migration drops what it reads. Expand steps are additive and safe in the same push.
- Postgres point-in-time recovery is for data loss only, and on Neon Free the window is 6 hours, so a bad migration must be caught the same day.

### 5.6 Neon Free guardrails

Free gives 100 CU-hours per month, which is about 16.7 days at the 0.25 CU floor. Running out suspends compute until the next cycle and connections fail with `SQLSTATE 53000`. Rules that follow:

- Nothing polls the database. No keep-warm ping, no cron shorter than about 30 minutes, and `/health` issues no query.
- Edge caching on creator pages is a quota mechanism as well as a latency one. Every cache hit is a wake-up that did not happen.
- Drafts do not write to Postgres. Publish does (section 6).
- A daily Inngest job reads Neon consumption and alerts at 70% and 90%.
- Launch (pay-as-you-go, no monthly minimum) is the exit ramp, and it can disable scale-to-zero.

### 5.7 Local development

- `docker-compose.yml` runs `postgres:18` (the same major as Neon, because `uuidv7()` is a PG18 function) and `redis:7-alpine` with an Upstash-compatible HTTP shim (`serverless-redis-http`, falling back to `uprest` if the limiter's Lua scripts fail). The shim image digest is pinned and the shim is dev and CI only.
- Compose also runs the Inngest dev server (`inngest/inngest:v1.53.0`) with `INNGEST_DEV=1`, polling the host API at `host.docker.internal:3000/api/inngest`. Compose adds `extra_hosts: ["host.docker.internal:host-gateway"]` so that works on Linux too (D146).
- No production dumps in development. `docs/dev-setup.md` documents a signed webhook replay script for testing subscriptions and payment failures.

---

## 6. Caching, publishing and analytics paths

### 6.1 Creator page rendering and the edge cache

1. `apps/marketing` fetches the published snapshot from the Fastify API and renders `/@{slug}` in Astro using [the shared renderer](./adr/0014-shared-creator-page-renderer.md). The API owns the scoped query and public availability check.
2. The marketing Worker caches profile HTML explicitly through the Cloudflare Cache API (`src/middleware.ts` + `src/lib/profile-cache.ts`, using `caches.default`): a response is not cached merely by sending headers (ADR 0006). Only `/@{slug}` GETs enter the cache; allowed 200 HTML is stored under the canonical deploy-versioned URL, and hits re-check the five-minute verified-public permission (including inherited `Age`) and the next block visibility transition before serving. Expired, corrupt or transition-passed entries are deleted and re-verified; 404/503 refusals are never stored. The stored copy's edge TTL is bounded by the remaining verified permission (at most five minutes) and the next block visibility transition in the published document (D237). Browser responses revalidate (`max-age=0`).
3. Committing a live revision, unpublishing or deleting a page triggers purge-by-URL from Fastify through Cloudflare's purge API. `caches.default.delete()` inside a Worker clears one data centre only, so global invalidation does not use it; the cache layer only deletes an individual expired/refused local entry.
4. The cache key is deploy-versioned (`/@{slug}?v=<shortDeployId>`, injected at build as `PUBLIC_DEPLOY_ID`), so a new deploy never serves HTML from an old template. The API normalizes `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT` to the same short id for purge URLs.
5. `src`, `fbclid`, `igsh` and `utm_*` parameters are normalised so they neither bust the key nor escape a single-URL purge, while arrival attribution stays in the visitor URL (including `src=qr`). Cached pages send no `Set-Cookie` and no needless `Vary`.
6. Verification on a real deploy is `cf-cache-status` and the Worker HIT/MISS behavior with purge-by-URL, documented in `docs/runbooks/cache.md`; deployed proof remains open. Treat any latency number as measured, never asserted.

Long edge lifetimes reduce database wake-ups. Spec 7 verifies that visibility transitions expire cached HTML by their boundary and that publication invalidates earlier responses.

Creator pages are server-rendered with no React hydration. Provider embeds use a local activation control and load an official iframe only after visitor activation and applicable consent (D20, D236). The dashboard preview uses the same renderer in a sandboxed iframe with visitor effects disabled.

### 6.2 Draft and publish

Edits stay private. Spec 6 saves on each keystroke to browser `localStorage` and backs up changed validated drafts every ten minutes through the authenticated API. Private R2 is authoritative for confirmed revisions. The API verifies the exact conditional commit before acknowledging a remote save, then refreshes Upstash asynchronously. A stale or unavailable cache falls back to R2. Postgres holds page metadata and published snapshots, with working draft content kept out of it (D231).

The editor needs a working local store and one exclusive Web Lock per owner/page. An already-open writer can edit locally during connection loss. Opening the editor, attaching new media and publishing require connectivity. On reconnect, verify the session and check the last confirmed revision. A divergent draft pauses remote writes and Publish until the creator explicitly resolves it. Preserve invalid inspector input in the bounded local recovery buffer and sync validated content only (D232).

Spec 8 owns the explicit M1 Publish workflow and sends full current content. Spec 7 owns the published snapshot operation, live route and cache integration. A valid publish can use local changes that have not reached the next backup. The server still requires an active `pro` subscription. M1 verifies the real entitlement with separate subscribed and unsubscribed accounts in isolated Postgres. Checkout and activation remain M7 (D182, D241).

#### Private image media

Spec 6 verifies and re-encodes supported still images and keeps originals and variants in private R2. The public serving path checks a live reference through the API before returning cached bytes. With no live reference it returns 404. Browser revalidation and purge of affected page and media URLs apply when the last live reference is removed. Retain the private asset while a draft, retained version or durable working-copy hold references it. Acquiring a hold and claiming an asset for deletion are serialized. A hold has no inactivity timeout (D228, D238–D239).

### 6.3 Short links and click counting

- Public web links use `/l/{nanoid}`, which resolves through the API on every click, with `Cache-Control: no-store`. A stale redirect sends a visitor somewhere the creator already changed, and the click is the product. If measured latency hurts, add a short TTL, never a long one. D235 routes `mailto:` and `tel:` directly without click tracking.
- Clicks are counted in three tiers. Each API instance increments an in-memory counter. A flush (default every 60 seconds) writes the aggregated counts to Upstash as one batched command. A flush every 6 hours writes Upstash to Postgres and clears it. A Render restart loses at most the in-memory window, and an Upstash loss loses at most 6 hours. Both intervals live in `limits.analytics.clickBuffer`.
- Analytics retention is lifetime. `analyticsRetentionDays: null` means no deletion.

### 6.4 OG images, sitemap and blog

- OG images are rendered on Render at publish (satori and resvg in Node) and written to R2 as `og/{slug}.png`. Worker-side rendering would need 40 to 90 ms of CPU plus Wasm start-up against a 10 ms budget, so it is not used.
- `sitemap.xml` is an index built by `@astrojs/sitemap` covering marketing and blog pages, plus one child, `/sitemap-creators.xml`, declared with `customSitemaps`. That child is a Worker route (`prerender = false`) that proxies the API's creator sitemap, edge-cached and purged on publish.
- The blog uses Astro content collections (MDX) under `src/content/blog/`. Posts are build-time static pages. The `/blog` index route is in `routes.ts`, and post slugs come from the collection.

### 6.5 Webhooks and background jobs

- Webhook handling is verify, store, enqueue, respond. An invalid signature returns 401 with a structured log and no row. A valid one inserts into `webhook_events` with `ON CONFLICT DO NOTHING`.
- On a conflict the handler reads the stored row's status before calling `inngest.send`. It re-enqueues only if the status is still `received`. A row in `processing`, `processed` or `failed` returns 200 as a duplicate and never re-runs. An enqueue failure returns 500 so the provider retries, and Inngest retries a crashed function. There is no sweep job. `failed` rows are replayed only by an explicit operator action.
- `webhook_events` has `id` (uuidv7), `provider` (`dodo` or `resend`), `provider_event_id`, `event_type`, `payload` (jsonb), `status` (`received`, `processing`, `processed`, `failed`), `received_at`, `processed_at`, `attempts` and `last_error` (scrubbed). It has a unique constraint on `(provider, provider_event_id)` and an index on `received_at`.
- Inngest events carry ids only (`{ provider, providerEventId }` or `{ pageId, userId }`). The execution budget (50,000 per month on Free) lives in `limits.budget.inngest`, with alerts at 70% and 90% and a revisit point near 25,000.
- Publication retries and queued-revision advancement run through the delayed `publication/advance.requested` Inngest function: the event carries only `{ userId, pageId }` with the due time in `ts`, re-reads Postgres by id and re-arms until the active attempt is terminal or its 60-second budget expires. Retry slices divide `limits.publish.automaticBudgetSeconds` by `limits.ops.jobs.retries + 1` and never extend past the attempt deadline; this replaces database polling or a short cron (D13, D119).
- The M0 maintenance job is one daily Inngest function with two steps. It purges `webhook_events` past retention, then reads Neon consumption through `safeFetch` and alerts at 70% and 90%. The alert is a plain-text POST to Resend's REST endpoint, sent to `OPS_ALERT_EMAIL`, deduped per billing cycle with a `settings` row `{ billingCycle, fired: [] }`. The same job alerts on rows older than 24 hours still in `received` or `processing`. Step helpers return JSON-safe values (ISO strings, never `Date`).
- Inngest tests run against the Inngest dev server with `INNGEST_DEV=1`. An integration test asserts the exact `function_count` on `GET /api/inngest` (including the SDK-generated failure-handler functions for `onFailure`).

---

## 7. API surface and error contract

### 7.1 Routes

Routes are unversioned and internal. A breaking contract change is expand-then-contract, because the Workers and Render deploy at different speeds and open tabs keep the old bundle until reload.

| Route                  | Purpose                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `/health`              | Liveness only. 200 plus uptime. No Postgres query               |
| `/api/rpc`             | oRPC procedures. M0 has `system.info`                           |
| `/api/inngest`         | Inngest handler                                                 |
| `/api/webhooks/dodo`   | Dodo webhook, signature-verified                                |
| `/api/webhooks/resend` | Resend webhook, signature-verified                              |
| `/api/auth/*`          | Removed — replaced by Clerk (`@clerk/backend` + `@clerk/react`) |

`system.info` is public, returns `{ version, commit }` (short SHA) with `no-store`, and exposes no database, runtime or library versions. OpenAPI is deferred to M1.

`@saas/api-contract` is browser-safe, with no Fastify and no Node imports. It exports the contract, the `AppClient` type and the shared error-code mapping. Transport mapping (status codes, `x-request-id`, reply shaping) lives in `apps/api`.

### 7.2 Error contract

- One table in `packages/errors/lib/codes.ts` maps code to HTTP status, meaning and retryability. It is the one file to edit when adding a code. Codes are `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `UPSTREAM_UNAVAILABLE`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE` and `INTERNAL`.
- `message` is developer-facing English. The UI localizes by code.
- Plain Fastify routes return `{ error: { code, message, requestId, details? } }`. oRPC procedures map `AppError` into oRPC's own error channel carrying `{ requestId, details }`, and the code union is the client contract on both paths. Every response carries `x-request-id`.
- `details` shapes. Validation uses `{ fields: [{ path, code }] }`. Quota uses `{ dimension, limit, used, resetsAt }`. Rate limit uses `{ retryAfter }`. Upstream uses `{ provider, retryable }`. `details` never carries driver text or raw values.
- Postgres codes map as follows: `23505` and `23503` to 409, `23502` and `23514` to 400, `23P01` to 409, `40001` and `40P01` to 503 with retry, `57P01` to 503 with retry.

---

## 8. Internationalization and formatting

The approved Spec 5 contract (D204–D227) is planned work, not a claim that the packages or interfaces below already exist. See [Spec 5](../.scratch/spec-5-ui-ux-scaffold/spec.md) and [ADR 0012](./adr/0012-shared-i18n-with-surface-owned-catalogs.md).

- Source-only `@saas/i18n` owns the shared TypeScript message/formatting API through package-root entry points. FormatJS `intl-messageformat` interprets ICU JSON catalogs; thin React, Astro and email integrations share the core without adding a package build step or global mutable request locale.
- Each surface owns its words: dashboard and marketing catalogs stay with those apps; email subjects/body stay with `@saas/email`. UI primitives receive copy through props. Complete sentences and named rich-text slots replace concatenation and arbitrary HTML insertion.
- Config owns default/supported language `en` / `["en"]`, formatting locale `en-US`, direction, and future language policy. English is the only production language; hide language controls and keep marketing URLs unprefixed. Pseudo-locales and second-language catalogs are test/development only. No multilingual creator variants or RTL commitment in phase one.
- Number/currency/date/time/list/plural/country formatting uses native `Intl` behind the shared API; retain `date-fns` for relative dates. Preserve saved account IANA timezone separately from language/region; storage is UTC. Currency/interval/numeric plan values come from config, while displayed interval/tax/FX wording comes from catalogs. Dodo's Adaptive Currency remains the checkout owner; no frontend exchange-rate invention.
- Missing keys, ICU errors and missing arguments fail validation; English catalogs must be complete. Production reports defects without interpolation data and uses known English fallback copy, never raw message keys. Localize errors by shared error code, never API English text.

### 8.1 Shared UI and release contract (Spec 5, planned)

M0 delivers notebook tokens in light/dark modes, required shared primitives and feedback, dashboard shell, i18n and migration of working Spec 4 auth/account flows. Specialized components arrive with their first consuming feature. Each later M0–M8 release requires real data/actions and its own acceptance evidence; a template or gallery does not close a screen.

`@saas/ui` owns source-only shadcn/Radix primitives, Phosphor icons and Tailwind v4 `@theme` tokens. Product defaults/policies/assets/thresholds stay in `@saas/config`; deployment values in typed env and operational switches in settings. The component/state gallery and pseudo-locale are excluded from production.

Platform color modes are System/Light/Dark, default System. A small explicit preference cookie crosses the configured parent domain, lasts 365 days renewed by explicit changes, and is read before paint/on navigation/on tab focus. Invalid/expired/absent values use System. **D206 is a non-auth preference-cookie exception to D133; authentication cookies remain host-only, Secure and HttpOnly.** Public cache keys/HTML remain preference-independent, with no cookie-driven `Vary` or `Set-Cookie` on cached responses. See [ADR 0013](./adr/0013-shared-platform-theme-preference-cookie.md). Dark tokens/states require actual design review before acceptance; creator public pages retain their selected appearance.

Phase-one standalone signup/confirmation/quiz/booking pages use a shared lightweight utility design, without creator theme or branding-preference inheritance (D218). Keep validated page associations for functional routing. Public-page identity belongs to the selected page (T06.13), account identity to the user (Spec 4), and creator sending business details to T09.07.

Feedback is inline first: linked field errors, persistent failures/recovery and actionable account/page banners. Toasts are for off-screen confirmations, with configured eight-second dismissal, pause on hover/focus and a dismiss control; essential actions remain persistent. Accessible destructive dialogs replace canvas two-press deletion, with typed confirmation for account/page deletion. Dirty-work guards distinguish unsaved edits from saved unpublished drafts. User-approved PWA updates coordinate across tabs and wait for unresolved/pending/failed saves; cache only public shell assets/offline fallback, never private data/API responses. No offline editing or push.

Hard cold-route ceilings in config: initial dashboard JavaScript 250 KiB, ordinary marketing JavaScript 20 KiB, initial CSS 50 KiB, initial fonts 200 KiB. Count shared/preloaded/automatically fetched pre-interaction and third-party resources. Fix gzip settings for JS/CSS, use compressed font sizes and 1024 bytes/KiB, exclude headers; deployed checks verify compression. Ordinary Astro pages still aim for zero client JavaScript. Keep D121's p75 LCP target separately.

Release acceptance includes WCAG 2.2 AA, 320/360/768/1280 layouts, actual 400% zoom from 1280, 200% text resizing, forced colors/reduced motion, automated meaningful states and recorded manual screen-reader checks. Support latest two stable major mainstream browser versions; real iOS/Android Instagram/TikTok/YouTube checks cover visitor flows and provide external-browser/copy-link fallback for restricted auth. Record actual versions/tester/results; emulation alone is insufficient.

Spec 15 owns storage classification, disclosures and consent decisions based on an observed inventory, before affected behavior ships. Spec 16 owns approved marketing/blog content; Spec 15 owns legal text. Operator-verified platform legal identity gates the M8 footer and applicable email releases, independently of creator sender details. Reviewed assets, dark states, real feature APIs and manual/device evidence remain explicit release prerequisites. See Spec 5 §11 and O-S5-01–07 in the working decision log.

---

## 9. Testing

Rules that apply to every layer:

- Real Postgres, no skips and no fakes. `TEST_DATABASE_URL` is required. A `globalSetup` guard refuses any host other than `localhost`, `127.0.0.1` or `postgres`, and any database name not ending in `_test`. Migrations run once in `globalSetup`, `fileParallelism` is off, and truncation between tests covers public tables only (`RESTART IDENTITY CASCADE`), preserving `drizzle.__drizzle_migrations`. An unreachable database fails loudly. Unit and database suites are separate Vitest projects.
- `vi.mock` and `vi.spyOn` on `@saas/*`, Drizzle or any internal module are forbidden in `tests/**`, and a lint rule enforces it.
- Mock Service Worker is the only place a network call may be faked, in Vitest only, never in Playwright. It is for providers with no usable test mode (Google Calendar, Safe Browsing, the Cloudflare purge API, Resend's error envelopes) and for failures a sandbox will not produce on demand (504, 429 with `Retry-After`, a 200 carrying an error envelope, a truncated body). Handlers are captured real responses committed as fixtures. `onUnhandledRequest: "error"` is mandatory. The one other sanctioned double is the outbound-transport test, which doubles `ky` and `undici` to assert `redirect: "manual"`, `retry: 0`, `credentials: "omit"` and the 2 MB cap. Postgres is real, Inngest uses its dev server, Dodo uses its sandbox, and inbound webhooks are signed payloads posted at our own endpoint.

The layers:

1. Unit and logic tests (Vitest) cover `packages/security`, `packages/config` invariants, `packages/errors` and Drizzle query helpers.
2. Property tests (fast-check) run 200 cases per property against the SSRF guard, the error mapping and the auth utilities. They assert range invariants, not copies of the implementation.
3. Type-level tests (`expect-type`) in `packages/{errors,security,auth}/tests/types.test.ts` pin public signatures: `safeTry`'s discriminated tuple, `assertFound`'s non-null return, the closed `SsrfReason` union and the exact `GuardedResponse` shape. A widened type fails `tsc` even when runtime tests pass.
4. Component tests (Testing Library and `user-event`) cover `packages/ui` and `apps/web` pages.
5. End-to-end tests (Playwright) run against the real production build. They cover sign-up, viewing a creator page, link reordering and the checkout redirect.
6. Mutation audits (Stryker, weekly) gate `packages/auth` at 100% and `packages/security` at 90%. A surviving mutant is a test gap or dead code, not automatically a bug.
7. Guardrail fixtures. `tests/guardrails/` holds one deliberately broken fixture per rule: a boundary violation, a lint violation, a hardcoded URL, a direct `fetch`, a raw `process.env` read, an empty catch, a TODO throw, an unscoped query, hand-written crypto and a literal route. A meta-test runs the real command against each fixture and asserts a non-zero exit. The fixtures are excluded from the tools they test.
8. Repo tests in `tests/repo.test.ts` cover per-package docs (section 10), `exports` targets, route-on-disk checks and import smoke tests for the public entries of `@saas/config`, `@saas/errors` and `@saas/security`.
9. Schemathesis is planned for M1, not M0. It needs a checked-in `openapi.json` generated from the oRPC contract and drift-checked in CI. It will run as its own weekly job with pinned seeds, never inside `pnpm verify`, and assert four things: no 5xx, only documented status codes, bodies that match their schemas, and no operation reachable without a session. Webhook routes sit outside the generated document.

Flaky tests are never re-run until green. A flaky test is quarantined the same day with an issue link in the test and fixed or deleted within five working days. One re-run is allowed when the failure is infrastructure (a runner timeout or a download outage), because the code did not change.

---

## 10. Tooling, CI and repository governance

### 10.1 Quality gates

- Strict TypeScript 7, configured in `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`, `noUnusedLocals`, `noUnusedParameters`, `allowUnreachableCode: false`, `allowUnusedLabels: false`, `verbatimModuleSyntax`, `isolatedModules`. No `any`, no non-null assertions.
- Oxlint in type-aware mode (`oxlint --type-aware`, `--deny-warnings`). ESLint cannot load against TypeScript 7. Oxlint enforces `no-magic-numbers`, `max-depth` 3, `max-lines-per-function` 60, `complexity` 15, `typescript/require-await`, `no-warning-comments` (TODO, FIXME, mock, placeholder, dummy) and `typescript/no-non-null-assertion`. Tests are exempt from the number and length rules. The CIDR table in `packages/security/lib/ip.ts` has a file-scoped exception.
- Structural bans in `ast-grep`: direct `fetch()` outside the pinned transport, raw `process.env` outside `env.ts`, `setTimeout` or `sleep` in production code, `throw new Error("not implemented")`, empty catches, hand-written crypto outside `packages/security/lib/**`, and `/`-prefixed string literals in `href`, `to`, `navigate()` and `redirect()` under `apps/**` outside `@saas/config/routes`.
- `pnpm lint:urls` scans application source for `http(s)://` literals. `@saas/config` is the only allowed home. Tests, comments and build config are out of scope. It covers literal domains too.
- `jscpd` runs strict, with a 70-token floor and a threshold of 0.
- `syncpack` keeps one version per dependency, with `workspace:*` for local packages.
- `knip` finds unresolved and unlisted imports and unused exports.
- Zod validates every boundary: env, oRPC contracts, webhooks and forms. `packages/api-contract` uses `z.strictObject` only.
- A package stays a stub until its `package.json` `stub` flag clears. Rules that fail on placeholder data are enabled one package at a time as the flag clears.
- `dependency-cruiser` keeps a private TypeScript 6 through `packageExtensions` in `pnpm-workspace.yaml`, and so does Stryker. Nothing else in the workspace resolves TypeScript 6. `apps/marketing` typechecks with `tsc` because `astro check` refuses TypeScript 7.

### 10.2 Package structure

- Packages are deep modules. Entry points are files at the package root. Implementation lives in `lib/`, tests in `tests/`, and every subfolder is private. Barrels that re-export a subtree are discouraged.
- Boundaries have two layers. Each `package.json` `exports` map lists only root files, so `@saas/security/lib/ip` fails in Node (`ERR_PACKAGE_PATH_NOT_EXPORTED`) and TypeScript (`TS2307`). `dependency-cruiser` catches relative paths that bypass resolution, and enforces the leaf rule, no cycles and tests-through-entry-points.
- Internal packages export TypeScript source (`"exports": { ".": "./index.ts" }`) and are never built. Only `apps/api` gets a production bundle (esbuild, target `node26`).
- Every app and package carries `README.md`, `AGENTS.md` and `GLOSSARY.md`. The README has an `## Entry points` section listing every `exports` subpath. It also has `## Config keys` when the package reads `process.env`, `import.meta.env` or the config helper, and the listed keys must match the code. A Vitest check fails otherwise.

### 10.3 Hooks and CI cadence

- Lefthook is the only hook runner (`lefthook.yml`). `pre-commit` runs gitleaks, formatting, syncpack, lint, URL, structural, duplication and boundary checks in parallel. `pre-push` runs `typecheck`, then `test`. `commit-msg` runs commitlint, which also runs in CI.
- `pnpm verify` is the full 13-step local gate: format, syncpack, `pnpm peers check`, typecheck, lint, URL scan, structural scan, boundaries, duplication, knip, test, build and e2e. Peers sits next to syncpack because both read the dependency graph and fail in under a second.
- The pull-request job runs every check except `typecheck` and `test`, which run on the laptop at push time and in CI on Mondays and Thursdays at 04:00 UTC (`weekly-verify.yml`). `typecheck` also runs on `renovate/**` branches. The laptop never skips `typecheck` or `test`.
- OSV-Scanner runs as its own CI job on every pull request and weekly. It is not part of `pnpm verify`, because the advisory database changes without a commit.
- CI cancels superseded runs per ref. Mutation tests run in `mutation.yml`.
- When `weekly-verify.yml` or `mutation.yml` fails, the workflow opens one issue naming both developers, linking the run and setting a seven-day deadline. A second failure that week comments on the same issue.

### 10.4 Branches and merging

- Pull requests target `dev`. `dev` is where the build is proven. `dev` reaches `main` through a release pull request, and `main` is the only deploy target. Branch types (`fix/`, `chore/`, `feat/`) open only when a ticket needs one.
- Merges are squash merges with a Conventional Commits title.
- The repository stays private, and GitHub Free offers no protected branches or required reviewers on private repositories. The rule that only the owner merges to `main` is therefore enforced by repository access, not by a protection rule. Adding a collaborator or making the repository public is the trigger to revisit it.

### 10.5 Dependencies and runtime pins

- Node 26 (LTS) is the target, with `.node-version` at `26`, CI workflows at `node-version: 26` and `NODE_VERSION: "26"` in `render.yaml`. `engines.node` is `>=24` until both developer machines run 26, then `>=26`.
- `.npmrc` sets `engine-strict=true`, `auto-install-peers=true`, `strict-peer-dependencies=false`, `prefer-frozen-lockfile=true`, `save-exact=true` and `minimum-release-age=1440`. A same-day security patch bypasses the quarantine with a one-line `minimumReleaseAgeExclude`.
- Renovate (`renovate.json`) replaces Dependabot. It groups pull requests by family (Astro, Stryker, OpenTelemetry), uses `minimumReleaseAge: "3 days"`, `prConcurrentLimit: 3`, a weekly Monday schedule, lockfile maintenance and OSV alerts. Custom regex managers track the pins Dependabot cannot see (`render.yaml` `NODE_VERSION`, `.node-version`, `engines.node`, workflow `node-version`, the compose Postgres tag). Automerge covers dev-only patch and digest updates with `verify` green. Installing the Mend app needs repository admin, so either the owner installs it or the repository self-hosts `renovatebot/github-action`.
- Every new runtime dependency is justified in its pull request: why not the standard library or an existing package, its bundle cost and its maintenance signal. MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC and 0BSD are allowed without comment. Anything else needs a written exception. GPL tools are acceptable when run as separate processes or in CI, because nothing is linked or distributed.

### 10.6 Documentation

- `docs/adr/` holds eight promoted decisions: the shared-domain topology, dropping RLS, Cloudflare Workers hosting, Postgres 18 UUIDv7, path-based page URLs, the cache strategy, `packages/errors`, and oRPC. Each file is immutable after acceptance, and a change uses `status: superseded by NNNN`. Reversible implementation notes stay in the decision log. Sensitive-field encryption gets its own ADR.
- `docs/dev-setup.md` is the clone-to-running guide: prerequisites, `pnpm install`, `pnpm db:up`, `pnpm dev` and `pnpm verify`, targeting under ten minutes on a fresh machine.
- `docs/runbooks/` holds `provisioning.md`, `cache.md` and `restore.md`. `scripts/provision-check.mjs` checks that env keys exist (names only), DNS resolves, `/health` answers, Inngest is reachable and Upstash responds.

---

## 11. Deployment and operations

### 11.1 Hosting

| Component  | Plan and region       | Notes                                                                                            |
| ---------- | --------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/api` | Render Free, Virginia | No `preDeployCommand`, 15-minute spin-down, 512 MB. Stays on Free until the owner decides        |
| Neon       | Free, `aws-us-east-1` | See section 5.6                                                                                  |
| Upstash    | Free, `us-east-1`     | 500K commands per month                                                                          |
| Frontends  | Cloudflare Workers    | Both apps. Marketing runs Astro with `@astrojs/cloudflare`. Web is assets only with SPA fallback |

Data residency is the US. Standard EU and UK transfer terms are documented in the privacy material.

### 11.2 Deploy workflow

One workflow runs on push to `main` (limited to API-affecting paths: `apps/api/**`, `packages/**`, `package.json`, `pnpm-lock.yaml`, `render.yaml` and the workflow file) and on `workflow_dispatch`.

1. A `changes` job checks out with `fetch-depth: 0` and diffs `github.event.before..github.sha` for `packages/db/drizzle/**`.
2. `migrate` runs `drizzle-kit migrate` against `DIRECT_URL` only when that diff is non-empty, and always on a first push or a dispatch where the range is unknown.
3. `deploy` calls the Render deploy hook when `migrate` succeeded or was skipped, and fails on a non-2xx response.

The workflow uses `concurrency: deploy-production` with `cancel-in-progress: false` and a 10-minute timeout. `render.yaml` sets `autoDeploy: false`, so a push never ships app code before the migration finishes. Rollback is a revert commit, not a re-dispatch of an old SHA.

The hook returns before the Render build finishes, so a failed build shows up as a failed Better Stack check, not a red Actions run.

### 11.3 Monitoring and targets

- Better Stack monitors `https://splashh.me/` and `https://api.splashh.me/health` every 3 minutes, alerting after two consecutive failures. The 3-minute ping also keeps Render awake, so there is no separate keep-warm Worker. Nothing in Better Stack may query Neon. A `/@{slug}` monitor is added only after the explicit cache layer is proven HIT on a real deploy.
- Targets are 99.9% availability and LCP of 2.5 s at p75 on a mid-range Android phone, measured externally on the first published creator page and the booking route, excluding announced maintenance. On Free these are best effort and act as the trigger to upgrade before beta.
- Sentry covers unexpected 5xx. Pino request logs are the always-on channel, with Render retaining 7 days.
- Render's own health probes do not count as inbound traffic, so they do not prevent spin-down. A database query in `/health` is ruled out because it would keep Neon awake.

### 11.4 Backups and restore

- A restore drill runs on the first Monday of each month, owner-run, logged in `docs/runbooks/restore.md`, with a recovery time objective of 1 hour. The drill branches from 15 to 60 minutes before an incident, runs a read-only smoke query, then deletes the branch.
- Recovery point is near zero only inside Neon Free's 6-hour window. The beta gate is either Neon Launch (7-day recovery) or a daily encrypted `pg_dump` to R2. The single manual snapshot is for a destructive contract migration or a manual production fix.

### 11.5 Email

Resend sends from the sending domain with SPF, DKIM and DMARC records. `support@splashh.me` forwards inbound mail through Cloudflare Email Routing, so replies to transactional mail do not bounce. The Resend free limit of 100 per day is checked against double opt-in volume before launch, and Resend Pro is required before beta.

---

## 12. Monorepo structure

```
project/
├── apps/
│   ├── marketing/               # Astro on Cloudflare Workers (marketing, blog, creator pages via prerender = false)
│   ├── web/                     # Vite + React dashboard SPA on Cloudflare Workers (noindex)
│   └── api/                     # Fastify on Render (oRPC, Clerk JWT auth, Inngest, webhooks, redirects)
├── packages/
│   ├── config/                  # Five root entries: site, plans, routes, limits, defaults
│   ├── api-contract/            # oRPC + Zod contracts, AppClient type. Browser-safe
│   ├── db/                      # Drizzle schema, pg pool, ownedBy helpers, migrations
│   ├── auth/                    # Clerk backend verification, session/user helpers, and role checks
│   ├── ui/                      # shadcn/ui + Phosphor Icons + Tailwind v4
│   ├── email/                   # Resend client + React Email templates
│   ├── security/                # SSRF guard, crypto, constant-time HMAC, rate-limit hook
│   ├── errors/                  # AppError, codes table, assertFound, safeTry, safeFetch, pgCode
│   └── example/                 # Committed template for new packages, not a product package
├── tests/
│   ├── guardrails/              # One broken fixture per lint or boundary rule
│   └── repo.test.ts             # Docs, exports, route-on-disk and import smoke tests
├── tools/ast-grep/rules/        # Structural bans
├── scripts/                     # check-hardcoded-urls.mjs, provision-check.mjs
├── docs/
│   ├── adr/                     # Promoted, immutable decisions
│   ├── runbooks/                # provisioning, cache, restore
│   ├── dev-setup.md
│   └── secrets.md
├── e2e/                         # Playwright
├── .github/workflows/           # ci.yml, deploy, weekly-verify.yml, mutation.yml, OSV-Scanner
├── docker-compose.yml           # Postgres 18, Redis 7 plus Upstash-compatible shim
├── lefthook.yml                 # pre-commit, pre-push, commit-msg
├── renovate.json
├── render.yaml                  # API service, health check, autoDeploy: false
├── .npmrc
├── .node-version
├── .dependency-cruiser.cjs
├── .oxlintrc.json
├── .jscpd.json
├── sgconfig.yml
├── knip.jsonc
├── turbo.json                   # Task pipeline
└── pnpm-workspace.yaml          # Workspace packages, packageExtensions, peer acknowledgements
```
