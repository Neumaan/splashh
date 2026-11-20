# Architecture & Technology Stack Specification

This document records the definitive architectural decisions, technology stack, and engineering standards for this repository.

---

## 1. High-Level Architecture Overview

| Area                      | Service / Technology                                                                 | What It Handles                                                                                                           | Deployment Target                                                           |
| ------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **Public Frontend**       | **Astro** (`apps/marketing`)                                                         | Landing page, blog, features, and dynamic creator profiles (`output: 'static'`; `prerender = false` on the profile route) | **Cloudflare Workers** (with Edge CDN Caching)                              |
| **Creator Dashboard**     | **Vite + React** (`apps/web`)                                                        | Authenticated creator management app (links, analytics, products, settings)                                               | **Cloudflare Workers** (SPA)                                                |
| **Client State Machines** | **XState**                                                                           | Explicit multi-step SPA flows (onboarding, publish, checkout) instead of boolean soup                                     | `apps/web`, first real flow                                                 |
| **Backend API**           | **Fastify (Node.js)** (`apps/api`)                                                   | REST API, Better Auth handler, Inngest jobs, Dodo webhooks                                                                | **Render** (Node.js Web Service)                                            |
| **Database**              | **Neon PostgreSQL**                                                                  | Serverless Postgres with instant branching, connection pooling, and `pgvector`                                            | **Neon Serverless Postgres**                                                |
| **Internal DB IDs**       | **UUIDv7**                                                                           | Timestamp-ordered + random IDs for high-speed B-Tree indexing                                                             | Postgres 18 column default `uuidv7()` — never generated in application code |
| **Public Short Links**    | **`nanoid`**                                                                         | Clean, URL-safe shortcodes for creator share links (`/l/k9X2mQ8z`)                                                        | Universal                                                                   |
| **Database Driver**       | **`node-postgres` (`pg`)**                                                           | High-performance pooled client for persistent Fastify Node.js server                                                      | Included in `@saas/db`                                                      |
| **Vector Search**         | **`pgvector`**                                                                       | Vector embeddings and similarity search for AI assistant                                                                  | Native Neon extension                                                       |
| **ORM**                   | **Drizzle ORM**                                                                      | Type-safe SQL builder, schema definitions, automated migrations                                                           | Included in `@saas/db`                                                      |
| **Authentication**        | **Better Auth**                                                                      | Session tokens, OAuth, cross-subdomain cookies (`.yourdomain.com`)                                                        | Included in `@saas/auth`                                                    |
| **Typed API Layer**       | **`oRPC`**                                                                           | End-to-end type-safe contract with Zod validation + OpenAPI                                                               | Included in `@saas/api-contract`                                            |
| **External HTTP**         | **`ky`**                                                                             | Lightweight fetch client with retries and timeouts for 3rd-party APIs                                                     | Universal                                                                   |
| **Structured Logging**    | **`pino`**                                                                           | High-performance JSON logging with request tracing                                                                        | Fastify native logger                                                       |
| **Background Jobs**       | **Inngest**                                                                          | Event-driven background tasks, retries, and scheduled crons                                                               | Mounted on Fastify (`/api/inngest`)                                         |
| **Email Delivery**        | **Resend** (+ **Resend Pro** before beta)                                            | Transactional notifications, receipts, and creator newsletters                                                            | Included in `@saas/email`                                                   |
| **Email Templates**       | **React Email**                                                                      | Type-safe, responsive JSX email templates compiled to HTML                                                                | Included in `@saas/email`                                                   |
| **Date & Time**           | **`date-fns`** + native `Intl`                                                       | Modular date math, relative time, and IANA timezone formatting                                                            | Universal                                                                   |
| **Currency & Number**     | **`Intl.NumberFormat`**                                                              | Native, locale-aware currency and number formatting (0 kB)                                                                | Universal                                                                   |
| **File Storage**          | **Cloudflare R2**                                                                    | Images, creator assets, and media with **zero egress fees**                                                               | S3-compatible API                                                           |
| **Image Processing**      | **`sharp`**                                                                          | High-speed avatar and banner resizing/conversion to WebP                                                                  | Fastify backend                                                             |
| **Link Unfurling**        | **`cheerio`**                                                                        | Fast HTML parser extracting title, description, and OG images                                                             | Fastify backend                                                             |
| **Invoice / PDF**         | **`@react-pdf/renderer`**                                                            | Server/client PDF generation for downloadable creator invoices                                                            | Universal                                                                   |
| **Cache & Rate Limit**    | **Upstash Redis**                                                                    | Distributed sliding-window rate limiting; Better Auth's own limiter points at the same Redis                              | Fastify `preHandler` hook + Better Auth `rateLimit.storage`                 |
| **Billing & Payments**    | **Dodo Payments**                                                                    | Subscriptions, digital product checkout, and HMAC webhook validation                                                      | Fastify webhook endpoint                                                    |
| **Secret Scanning**       | **`gitleaks`**                                                                       | Automated secret detection blocking hardcoded credentials                                                                 | Husky pre-commit & GitHub CI                                                |
| **Secret Management**     | **`Infisical`**                                                                      | Team & production environment variable synchronization                                                                    | Day 2 / Production sync                                                     |
| **Icon Family**           | **Phosphor Icons**                                                                   | **`@phosphor-icons/react`** (6 weights: regular, bold, duotone, fill, light, thin)                                        | Included in `@saas/ui`                                                      |
| **Shared Design System**  | **shadcn/ui + Tailwind CSS**                                                         | Headless accessible primitives, exported as TypeScript source (no package build step)                                     | Included in `@saas/ui`                                                      |
| **Observability**         | **Sentry** & **PostHog**                                                             | Error tracking and user product analytics                                                                                 | Frontend and Backend                                                        |
| **Testing Suite**         | **Vitest** + **fast-check** + **expect-type** + **Testing Library** + **Playwright** | Unit, property, type-level, component and E2E tests; Stryker audits the guardrail tests                                   | Automated CI/CD; mutation weekly                                            |
| **Code Repository & CI**  | **GitHub** + **GitHub Actions**                                                      | Source code, branch protection, and automated quality gates                                                               | GitHub                                                                      |

---

## 2. Dynamic, Config-Driven Architecture (`packages/config`)

**Zero Hardcoding Principle**: Nothing subject to change is hardcoded into individual components or API routes. All metadata, plans, feature limits, route URLs, and rate limits resolve dynamically from `@saas/config`:

```
packages/config/
├── index.ts          # Entry point: the surface every app imports
└── lib/
    ├── site.ts       # Name, branding, domain URLs, social links
    ├── plans.ts      # Subscription tiers, Dodo product IDs, feature quotas
    ├── routes.ts     # Single source of truth for URL routes across marketing, web, and API
    └── limits.ts     # Rate limiting quotas per route and role
```

---

## 3. Cryptography, Identity & Security Standards

### A. Native Cryptography (`node:crypto` in `packages/security`)

- **Secure Randomness**: Standard `crypto.randomBytes()` and `crypto.randomInt()` for OTPs, reset tokens, and salts. Zero reliance on `Math.random()`.
- **HMAC Verification**: Standard `crypto.createHmac("sha256", secret)` for Dodo Payments webhooks; Resend webhooks are verified with Svix HMAC-SHA256 against the raw body.
- **Constant-Time Comparison**: Non-negotiable `crypto.timingSafeEqual` guardrail to eliminate timing attacks on signatures and tokens:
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

### B. The Dual-ID Pattern (UUIDv7 + NanoID)

1. **Internal Database Primary Keys (`UUIDv7`)**:
   - Used for all database tables and relational foreign keys.
   - Supplied by a Postgres 18 `uuidv7()` column default, not by the application. Better Auth defers to it via `generateId: false`.
   - Timestamp-ordered, giving optimal B-Tree index insertion speed matching integers while maintaining global uniqueness.
2. **Public Creator Links & Slugs (`nanoid`)**:
   - Short, URL-safe 8-character codes (`nanoid(8)`) for public-facing URLs.
   - Example: `creatorhub.com/l/k9X2mQ8z` instead of unwieldy 36-character UUIDs.
   - Inserted under a unique constraint with retry on collision; page slugs additionally check a reserved-word list.

### C. Secret Leak Prevention

- **`gitleaks`**: Runs automatically in `.husky/pre-commit` and GitHub Actions CI. Rejects any commit containing API keys, private tokens, or database connection strings.
- **`Infisical`**: Centralized secret vault for synchronizing `.env` configurations across team members and deployment platforms (Render and Cloudflare Workers).

---

## 4. Internationalization & Formatting (Zero Dependencies)

- **Currency & Numbers**: Native `Intl.NumberFormat` formats creator pricing and revenue without extra libraries:
  ```ts
  export const formatCurrency = (amount: number, currency = "USD") =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(
      amount,
    );
  ```
- **Time Zones & Localized Dates**: Formatted via `Intl.DateTimeFormat` with IANA timezone support, paired with `date-fns` for relative dates (`formatDistanceToNow`).
- **Country Names**: `Intl.DisplayNames` resolves ISO codes (e.g. `'US'` → `'United States'`) for billing and payouts.

---

## 5. Automated Testing Suite

The testing pipeline spans the complete testing pyramid:

1. **Unit & Logic Tests (`Vitest`)**:
   - Tests `packages/security` (HMAC validation, rate limiter logic), `packages/config` schemas, and Drizzle query helpers.
2. **Property Tests (`fast-check`)**:
   - Runs 200 randomized cases per property against the SSRF guard, preview-host gate and error mapping; it probes the input space the named examples do not cover.
3. **Type-Level Tests (`expect-type`)**:
   - Compile-time assertions in `packages/{errors,security,auth}/tests/types.test.ts` pin the public signatures: `safeTry`'s discriminated tuple, `assertFound`'s non-null return, the closed SSRF reason union, the exact `GuardedResponse` shape and `isPreviewHost`'s boolean return. A refactor that widens one of these fails `tsc` even while every runtime test still passes.
4. **Component Tests (`@testing-library/react` + `@testing-library/user-event`)**:
   - Tests shadcn/ui components in `packages/ui` and dashboard pages in `apps/web`.
5. **End-to-End Tests (`Playwright`)**:
   - Runs against the real production build in CI.
   - Verifies the full user journey: Signup, Creator Profile view on Cloudflare Workers, Link reordering, and Checkout redirect.
6. **Mutation Audits (`Stryker`)**:
   - Scheduled, not part of `verify`: `packages/auth` at 100% and `packages/security` at 90%.

---

## 6. Cloudflare Edge Caching Strategy

1. **Static Marketing & Dashboard Pages (`apps/marketing`, `apps/web`)**:
   - Automatically cached at the edge across 300+ data centers with instant purge on deploy.
2. **Dynamic Creator Profiles (Astro, `prerender = false`)**:
   - Served with a long TTL plus **purge-by-URL on publish** — not a short TTL, and not `caches.default.delete()`, which only clears the colo that handles the request.
   - The cache key is deploy-versioned, so a deploy can't serve yesterday's HTML from a stale key.
   - The first visit (or the first after a purge) renders in the Worker and may call Fastify; later visitors get the cached HTML from the edge without touching Fastify or Neon. Treat any latency figure as measured, never asserted.
3. **Creator Media (Cloudflare R2)**:
   - Zero egress bandwidth fees, cached at Cloudflare edge with long-lived immutable cache headers.

---

## 7. Tooling & Monorepo Standards

### Quality Gates (Non-Negotiable)

- **Strict TypeScript**: `strict: true`, `noUncheckedIndexedAccess: true`, `noPropertyAccessFromIndexSignature: true`, `exactOptionalPropertyTypes: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `allowUnreachableCode: false`, `allowUnusedLabels: false`. No `any`, no non-null assertions. `typescript/require-await` rejects an async function that never awaits, because that is a stub in disguise.
- **oxlint, type-aware**: `oxlint --type-aware` (typescript-go engine), zero warnings permitted. ESLint cannot load against TypeScript 7 — see `devops.md` for why.
- **Complexity and size budgets**: `no-magic-numbers` (named constants, not literals), `max-depth` 3, `max-lines-per-function` 60 and `complexity` 15. Tests are exempt from the number and length rules because fixtures are data; the CIDR prefix table has the same narrow exception.
- **No unfinished markers**: `no-warning-comments` rejects TODO, FIXME, MOCK, PLACEHOLDER and DUMMY comments; the AST rules reject fake delays, `throw new Error("not implemented")`/TODO, and empty catches. A stub cannot pass the build.
- **No hardcoded URLs**: `pnpm lint:urls` scans application source for `http(s)://` literals. `@saas/config` is the only allowed home; build config and tests are out of scope.
- **Structural bans**: `ast-grep` (`pnpm lint:structural`) rejects a direct `fetch()` outside the pinned transport, raw `process.env` outside the validated env schema, `setTimeout`/`sleep` in production code, `throw new Error("not implemented")`/TODO, and empty catches.
- **No copy/paste**: `jscpd` runs in strict mode with a 70-token floor and a zero-duplication threshold; a copied block fails `verify`.
- **One version per dependency**: `syncpack lint`; local packages use `workspace:*`.
- **Zod Validation at Every Boundary**: Startup env vars, `oRPC` API contracts, webhooks, and forms. Object schemas use `z.strictObject`, so unknown keys are rejected rather than stripped. Cross-field rules use `.refine()` / `.superRefine()`; identity uses `.brand<"...">()`. A brand is compile-time only — the runtime parse still runs.
- **Database invariants are constraints**: every rule Postgres can express is a `check()` or a partial unique index in `packages/db`, not only a handler guard. The API may be buggy; the database still refuses the write.
- **SSRF**: every user-supplied URL goes through `fetchUserUrl` in `packages/security`; there is no second fetch path.
- **Git Commit Hygiene**: Husky pre-commit (gitleaks + lint-staged + syncpack + lint + URL/structural/duplication checks + typecheck + boundaries + tests) + Commitlint (Conventional Commits).
- **Dead Code Detection**: `knip` runs in CI for unresolved and unlisted imports plus unused exports and types. Unused dependency detection stays off while the scaffold is empty, so an install-only package would not fail `verify` yet.
- **Architecture Boundaries, two layers**: every package `exports` only its root entry points, so a deep import such as `@saas/db/lib/schema/auth` fails in Node (`ERR_PACKAGE_PATH_NOT_EXPORTED`) and TypeScript (`TS2307`) without a linter. `dependency-cruiser` is the second layer and still catches relative paths that bypass package resolution.
- **Mutation testing**: Stryker audits the guardrail tests in a scheduled workflow, not in `verify`. `packages/auth` gates at 100%; `packages/security` gates at 90%. The report is the deliverable: a surviving mutant is a test gap or dead code, not automatically a bug.
- **Property-based tests**: fast-check runs 200 randomized cases per property in `packages/{security,auth,errors}/tests/properties.test.ts`. Examples prove the named cases; properties probe the input space between them. They complement the mutation gate, not replace it.
- **Type-level tests**: `expect-type` asserts the public package signatures in `packages/{errors,security,auth}/tests/types.test.ts`. They are compile-time assertions, so they fail `tsc` and `vitest` without adding runtime cases; they catch a widened union, an erased brand or an `any` that runtime assertions cannot see.
- **Migration Discipline**: `drizzle-kit generate` + `migrate` only; `push` is banned outside a throwaway local branch.

---

## 8. Monorepo Structure

```
project/
├── apps/
│   ├── marketing/               # Astro on Cloudflare Workers (0 KB JS marketing, blog, creator profiles via prerender = false)
│   ├── web/                     # Vite + React (Creator dashboard SPA on Cloudflare Workers)
│   └── api/                     # Fastify on Render (REST API, Better Auth, Inngest, Dodo webhooks)
├── packages/
│   ├── config/                  # Centralized dynamic config (siteConfig, plans, routes, rate limits)
│   ├── api-contract/            # oRPC + Zod API contracts (Shared E2E types)
│   ├── db/                      # Neon Postgres (UUIDv7, pg, pgvector) + Drizzle ORM schemas
│   ├── auth/                    # Better Auth configuration + preview-host bearer gate
│   ├── ui/                      # Shared @saas/ui package (shadcn/ui + Phosphor Icons + Tailwind CSS)
│   ├── email/                   # Resend client + React Email templates
│   ├── security/                # SSRF guard, rate limiting hook, constant-time HMAC, crypto utilities
│   └── errors/                  # AppError, assertFound, safeTry, safeFetch, pgCode → HTTP mapping
├── docker-compose.yml           # Local Postgres 18 (Docker, not a Neon branch)
├── .husky/                      # Git hooks (pre-commit: lint-staged, typecheck, gitleaks; commit-msg: commitlint)
├── turbo.json                   # Turborepo task pipeline (build, check-types, lint, test)
└── pnpm-workspace.yaml          # Monorepo package declaration
```
