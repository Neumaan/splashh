# Open-source projects for the platform

Working name: [Product name]

This is the list of open-source projects we use. Each job has one pick. It supports `techstack.md` and `architecture.md`, and follows the final stack specification and decision log. Research date: 14 November 2026.

## 1. Rules

1. One pick per job. There are no alternatives and no "maybe" entries.
2. Only projects with 5,000 or more GitHub stars are listed, plus things built into Node.js or Postgres. Where the final specification chose a project below that line, it is kept and marked, because you chose it.
3. We never write these ourselves: cryptography, random number generation, regular expression engines, database engines, payment processing, and authentication.
4. Star counts marked (c) were found in a 2026 source. Counts marked (e) are my estimates from recent knowledge and were not rechecked. Verify (e) counts on GitHub before the first production build.
5. Licenses are from memory. Confirm each one in the repository before adopting.

## 2. Decisions that shape this list

| Decision | What it means |
|---|---|
| Authentication is Better Auth | Email and password plus Google OAuth at launch. No magic link and no passkeys (D24). |
| The database is Neon Postgres 18 | We reach it with `pg` and Drizzle ORM. Ids come from the Postgres `uuidv7()` default. |
| The API contract is oRPC | It replaced ts-rest, which peers on Zod 3 and Fastify 4 (D41). |
| The linter is oxlint, type-aware | `typescript-eslint` cannot load against TypeScript 7 (D35). |
| Internal packages have no build step | Both frontends compile TypeScript source directly (D8). |

Exceptions to the 5,000-star rule, kept by your decision, with estimated counts: oRPC (about 3k), Inngest (about 4k), Phosphor Icons (about 4k), fast-check (about 4k), Stryker (about 2.5k), syncpack (about 2k), jscpd (about 4k), `@t3-oss/env-core` (about 3k), `fastify-raw-body` (under 1k), and resvg (about 3k). Verify these counts.

Hosted services are not open-source projects and are not on the list. These are Neon (the engine is open source, the hosted service is commercial), Upstash Redis, Brevo, Amazon SES, Dodo Payments, Cloudflare Workers and R2, Render, Infisical's hosted service, Sentry, PostHog's hosted service, GitHub, and Dependabot.

## 3. The list

### 3.1 Language, runtime, and tooling

| Need | Project | Stars | License |
|---|---|---|---|
| Language | TypeScript 7, the native compiler | 100k+ (e) | Apache-2.0 |
| Runtime | Node.js | 100k+ (e) | MIT |
| Package manager | pnpm | 30k+ (e) | MIT |
| Monorepo tasks | Turborepo | 30.8k (c) | MIT |
| Linting, type-aware | oxlint, with `oxlint-tsgolint` | 17k+ (e) | MIT |
| Formatting | Prettier | 50k+ (e) | MIT |
| Package boundaries | dependency-cruiser | about 6k (e), borderline | MIT |
| Unused code and packages | knip | 9k+ (e) | ISC |
| Structural lint rules | ast-grep | 10k+ (e) | MIT |
| Duplicate code | jscpd | about 4k (e), below the line | MIT |
| One version per dependency | syncpack | about 2k (e), below the line | MIT |
| Git hooks | Husky | 30k+ (e) | MIT |
| Staged-file checks | lint-staged | 13k+ (e) | MIT |
| Commit message rules | commitlint | 17k+ (e) | MIT |
| Secret scanning | gitleaks | 20k+ (e) | MIT |
| Vulnerability scan | OSV-Scanner | 7k+ (e) | Apache-2.0 |
| Validation | Zod | 44k (c) | MIT |
| Environment validation | @t3-oss/env-core | about 3k (e), below the line | MIT |
| Mutation testing | Stryker | about 2.5k (e), below the line | Apache-2.0 |
| Property-based testing | fast-check | about 4k (e), below the line | MIT |

### 3.2 Frontend

| Need | Project | Stars | License |
|---|---|---|---|
| UI library | React, with the React Compiler on the dashboard | 200k+ (e) | MIT |
| Marketing site, blog, and creator profiles | Astro | 50k+ (e) | MIT |
| Dashboard build tooling | Vite | 70k+ (e) | MIT |
| Styling | Tailwind CSS v4 | 80k+ (e) | MIT |
| Components | shadcn/ui, built on Radix UI | 100k+ (e), 16k+ (e) | MIT |
| Icons | Phosphor Icons | about 4k (e), below the line | MIT |
| Routing in the dashboard | React Router, data router | 53k+ (e) | MIT |
| Server data on the client | TanStack Query | 45k+ (e) | MIT |
| Multi-step flows | XState | 28k+ (e) | MIT |
| Forms | React Hook Form | 42k+ (e) | MIT |
| Tables | TanStack Table | 25k+ (e) | MIT |
| Charts | Recharts | 24k+ (e) | MIT |
| Drag and drop for the page editor | dnd-kit | 14k+ (e) | MIT |
| Share image layout | Satori | 11k+ (e) | MPL-2.0 |
| Share image rendering to PNG | resvg | about 3k (e), below the line | MPL-2.0 |
| Component tests | Testing Library | 19k+ (e) | MIT |
| Unit and integration tests | Vitest | 14k+ (e) | MIT |
| End-to-end tests | Playwright | 75k+ (e) | Apache-2.0 |

### 3.3 Backend and API

| Need | Project | Stars | License |
|---|---|---|---|
| Web framework | Fastify | 33k+ (e) | MIT |
| Typed API contract with OpenAPI | oRPC | about 3k (e), below the line | MIT |
| Raw request body for webhooks | fastify-raw-body | under 1k (e), below the line | MIT |
| Authentication | Better Auth, with its Drizzle adapter | 30k (c) | MIT |
| Background jobs and crons | Inngest | about 4k (e), below the line | SDK Apache-2.0, server source-available, confirm the terms |
| Logging | pino | 15k+ (e) | MIT |
| Outbound HTTP | ky | 13k+ (e) | MIT |
| Link preview parsing | cheerio | 28k+ (e) | MIT |
| Image processing | sharp | 30k+ (e) | Apache-2.0 |
| Short public ids | nanoid | 25k+ (e) | MIT |
| Dates | date-fns | 35k+ (e) | MIT |
| Email templates | React Email | 15k+ (e) | MIT |

### 3.4 Database

| Need | Project | Stars | License |
|---|---|---|---|
| Hosted Postgres | Neon | 15k+ (e) | Apache-2.0 |
| Database engine | PostgreSQL 18, which gives us `uuidv7()` | Built in to Neon | PostgreSQL License |
| ORM and migrations | Drizzle ORM with drizzle-kit | 35.6k (c) | Apache-2.0 |
| Postgres driver | node-postgres | 12k+ (e) | MIT |
| Vector search, phase 4 | pgvector | 15k+ (e) | PostgreSQL License |
| Local database | The official Postgres 18 image, run with Docker | 69k+ (e) for Docker | Apache-2.0 |

### 3.5 Cryptography, randomness, and secrets

We write no cryptographic code. Everything below is built into Node.js or is a vetted project.

| Need | Project | Stars | License |
|---|---|---|---|
| Secure random numbers and bytes | Node.js `node:crypto` (`randomBytes`, `randomInt`) | Built in | Part of Node.js |
| HMAC and webhook signatures | Node.js `node:crypto` | Built in | Part of Node.js |
| Constant-time comparison | `crypto.timingSafeEqual` | Built in | Part of Node.js |
| Passwords | Better Auth hashes passwords itself. Confirm its algorithm and settings meet current OWASP guidance | | |
| Secrets management | Infisical | 20k+ (e) | MIT (core) |
| HTML sanitizing | DOMPurify | 14k+ (e) | Apache-2.0 or MPL-2.0 |

### 3.6 Regular expressions and text

| Need | Project | Stars | License |
|---|---|---|---|
| Regex engine | JavaScript's built-in engine | Built in | Part of Node.js |
| Format validation (email, URL, UUID) | Zod built-ins | 44k (c) | MIT |
| Text segmentation, plurals, lists | `Intl` | Built in | Part of Node.js |
| URL parsing | WHATWG `URL` | Built in | Part of Node.js |

About regex. The famous safe engine is Google's RE2 (about 9k stars (e), BSD-3), but its Node.js binding has under 5,000 stars, so we do not use it. We remove the need instead.

1. Creators never write patterns. Instagram keyword triggers use exact or contains matching.
2. We write every regex ourselves, keep them simple, and never nest quantifiers.
3. Every input has a maximum length set in its Zod schema.
4. A regex is never built from user input.

### 3.7 Observability

| Need | Project | Stars | License |
|---|---|---|---|
| Our own product analytics and flags | PostHog | 34k (c) | MIT (core) |
| Error tracking | Sentry SDK for JavaScript | 8k+ (e) | MIT |

### 3.8 Needed by phase one, not in the final specification

These are required by the phase one features. Confirm each one.

| Need | Project | Stars | License |
|---|---|---|---|
| Newsletter editor | Tiptap | 25k+ (e) | MIT |
| Google Calendar and Meet links | googleapis, the official Google client | 11k+ (e) | Apache-2.0 |
| Calendar date picker | react-day-picker | 6k+ (e), borderline | MIT |
| QR codes | node-qrcode | 8k+ (e) | MIT |
| Malware scan for uploads | ClamAV, run as a separate service | about 5k+ (e), borderline | GPL-2.0 |

Link safety uses the Google Safe Browsing API plus open blocklists, which are a service and data, not code. Creator plan billing uses Dodo Payments and its official SDK. Stripe and Razorpay SDKs are not needed in phase one.

## 4. What we build ourselves

Either no project with 5,000 or more stars fits, or the famous one cannot be embedded without breaking our architecture or license rules.

| What we build | Famous projects checked and why we do not use them |
|---|---|
| Page block schema and editor, on dnd-kit | GrapesJS (24k+ (e)) and Craft.js (8k+ (e)) output HTML or loose trees. We need strict, versioned JSON. |
| The `/l/{nanoid}` short link redirect and click counter | Dub (19k+ (c)) is AGPL and does far more than we need |
| Messaging layer for consent, suppression, limits, and templates | Novu (about 40k (c)) does not know our consent and channel rules |
| Newsletter broadcasts, on Brevo and SES | Listmonk (15k+ (c)) is a standalone AGPL app with its own database |
| Booking slot calculator and availability | Cal.com (35k to 41k (c)) is AGPL and needs a commercial license to embed |
| Unified inbox, phase 2 | Chatwoot (21k+ (c)) is a separate Rails app and cannot be embedded inside our dashboard |
| WhatsApp and Instagram adapters, phase 2 | No maintained official Node SDK with 5,000 or more stars |
| Sliding-window rate limit hook on Upstash Redis | Available libraries are under 5,000 stars, and the counters are short |
| SSRF-safe fetcher, `fetchUserUrl` | No famous library covers our rules for resolution, pinning, and redirects |
| Shared error vocabulary in `packages/errors` | Small, and central to our rules |
| Config package and typed environment | Small, and central to our rules |
| Ledger and payout logic, phase 3, on Postgres | Specialist ledger databases add a second system to operate |
| India GST tables and invoice content, phase 3 | Rules come from law and live in configuration |
| Completion analytics | Our own tables and SQL |
| Simple role checks | Policy engines are overkill for the roles we have |

## 5. Needs your decision

1. Official provider SDKs. The Dodo Payments SDK, the Google client, and later the Meta and Twilio libraries are official clients from the providers, and some are under 5,000 stars. I treated them as part of the provider, not as projects we choose. The alternative is writing our own clients over each provider's REST API, which is more work and more risk. My recommendation is to use the official SDKs.
2. Translation of user-facing text. The final specification gives no translation library, only `Intl` for formatting. We need a decision on how to handle translated text before a second language ships.

## 6. Sources and limits

- Star counts marked (c) came from 2026 articles and project listings found by web search. Sources disagree with each other in places. Counts marked (e) are estimates.
- Which projects exist and why they were chosen comes from the final specification and the stack reconciliation decision log.
- Star counts, licenses, and ownership change. Recheck before the first production build.
