# Conflict Audit — standards vs `ARCHITECTURE.md` vs `decisions.md`

Full sweep of `saas-engineering-standards/` (9 files) against `ARCHITECTURE.md` and `.scratch/stack-reconciliation/decisions.md`.

**Legend**

- 🔴 **BLOCKER** — an agent following this writes the wrong code, picks a dead service, or reverses a settled decision.
- 🟠 **MINOR** — stale wording; mechanically fixable, no wrong behaviour.
- 🟡 **GAP** — `ARCHITECTURE.md`/`decisions.md` require a rule that no file covers.

## Verdict per file

| File                                   | Keeps                                                      | Verdict                                              |
| -------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| `authorization.md`                     | the IDOR principle, nothing else                           | **rewrite from scratch**                             |
| `seo.md`                               | the checklist's intent                                     | **rewrite from scratch** (Next Metadata API → Astro) |
| `devops.md`                            | pnpm, husky chain, commitlint, CI shape, checklists        | **rewrite ~80%**                                     |
| `security.md`                          | HMAC, `.strict()`, traversal, overrides concept            | **rewrite ~60%**                                     |
| `error-handling.md`                    | status table, `assertFound`, `safeTry`, fail-loud/graceful | **rewrite ~50%**                                     |
| `compile-time-safety.md`               | the index idea; sections 1, 6, 9                           | **rewrite 5 of 10 rows**                             |
| `dev-standards.md`                     | tsconfig, naming, code quality, boundaries tool            | **rewrite the Next/tsup half**                       |
| `testing.md`                           | the four tiers' purpose                                    | **rewrite ~30%**                                     |
| `SKILL.md` (frontmatter + pinned list) | non-negotiables, agent discipline                          | **rewrite description and ~8 pins**                  |
| `leftover-content-not-in-skill.md`     | `gitleaks`, `osv-scanner`, Dodo dashboard step             | **delete the rest**                                  |

---

## `SKILL.md`

| #   | Location                                                                                     | Says                                                                                        | Reality                                                                                                | Sev                                               |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| S1  | frontmatter `description`                                                                    | "Next.js App Router + Prisma-on-Supabase + Clerk or NextAuth + Resend … deployed to Vercel" | Astro + Vite + Fastify, Drizzle + Neon, Better Auth, Brevo, Workers + Render                           | 🔴                                                |
| S2  | Reference map, rows 1/2/5/6                                                                  | routes an agent to Prisma, RLS, Clerk, Resend, Vercel                                       | every one of those is gone                                                                             | 🔴                                                |
| S3  | Pinned: `packages/ui` bundled with tsup                                                      | tsup build for `@saas/ui`                                                                   | D8 removes all package build steps; nothing is published                                               | 🔴                                                |
| S4  | Pinned: "Auth provider — Clerk or NextAuth — is a per-project choice"                        | a choice between two providers that are not in the stack                                    | Better Auth, fixed                                                                                     | 🔴                                                |
| S5  | Pinned: RLS is defense-in-depth                                                              | RLS stays enabled                                                                           | D4 deletes RLS entirely                                                                                | 🔴                                                |
| S6  | Pinned: Typed Routes + React Compiler "in `next.config.js`"                                  | Next-only config                                                                            | React Compiler survives **only** in `apps/web` via `@rolldown/plugin-babel`; Typed Routes do not exist | 🔴                                                |
| S7  | Pinned: `@t3-oss/env-nextjs`                                                                 | Next-specific env package                                                                   | needs `env-core`, and three browser prefixes (`VITE_`, `PUBLIC_`, none)                                | 🔴                                                |
| S8  | Pinned: dependency-cruiser rationale — "`packages/ui` is now a real second package"          | the reason for the tool                                                                     | tool survives, reason changes: 3 apps × 7 packages, plus edge-safety boundaries                        | 🟠                                                |
| S9  | Pinned: "`AGENTS.md` stays one file … not scattered across several docs"                     | one file                                                                                    | the repo now also has `ARCHITECTURE.md`, `GLOSSARY-MAP.md`, `docs/agents/*`                            | 🟠 needs a carve-out: those are _not_ stack facts |
| S10 | Non-negotiable: `NEXT_PUBLIC_`                                                               | one browser prefix                                                                          | three apps, three prefixes                                                                             | 🟠                                                |
| S11 | Non-negotiable: "Every **Prisma** query"                                                     | Prisma                                                                                      | Drizzle                                                                                                | 🟠                                                |
| S12 | Non-negotiable: "never build an in-memory rate limiter — Vercel functions spin up instances" | the networking model                                                                        | Render is persistent, but still multi-instance — **rule survives, reason changes**                     | 🟠                                                |
| S13 | Non-negotiable: branch protection on `main`                                                  | assumes a repo                                                                              | **no git repo exists**                                                                                 | 🟡                                                |
| S14 | Pinned: "React Testing Library adopted"                                                      | one testing story                                                                           | `apps/web` yes; `.astro` components have no answer                                                     | 🟡                                                |

## `authorization.md`

The whole file is Clerk/NextAuth/Supabase. Only the IDOR _principle_ survives.

| #   | Location                                                                      | Conflict                                                                             | Sev |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --- |
| A1  | "Choosing Clerk vs NextAuth" table                                            | both providers absent                                                                | 🔴  |
| A2  | Clerk setup, `@clerk/nextjs`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`             | —                                                                                    | 🔴  |
| A3  | NextAuth setup, `@auth/prisma-adapter`, `NEXTAUTH_URL`/`NEXTAUTH_SECRET`      | —                                                                                    | 🔴  |
| A4  | "What RLS actually guards", `auth.jwt() ->> 'sub'`, Supabase third-party auth | D4 deletes RLS; no Supabase, no JWT claim                                            | 🔴  |
| A5  | IDOR examples, `prisma.subscription.findFirst({ where: { id, userId } })`     | Drizzle syntax; **principle survives, becomes the entire authorization model**       | 🔴  |
| A6  | "Team/role structure" — Clerk Organizations                                   | D7 says no teams in v1; Better Auth's organization plugin must be explicitly **off** | 🔴  |
| A7  | "Never do" list — Clerk/NextAuth-specific lines                               | —                                                                                    | 🔴  |

## `security.md`

| #   | Location                                                               | Conflict                                                                                                 | Sev |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --- |
| X1  | `.env.local`, `NEXT_PUBLIC_`                                           | three prefixes: `VITE_` (web), `PUBLIC_` (Astro), none (api)                                             | 🟠  |
| X2  | `apps/web/src/lib/security.ts`                                         | now `packages/security/src/`                                                                             | 🟠  |
| X3  | `generateSecureId = randomUUID()`                                      | **contradicts D10** — `randomUUID()` is UUIDv4; IDs come from the Postgres 18 default                    | 🔴  |
| X4  | `generateSecureSlug = randomBytes(16).base64url`                       | `ARCHITECTURE.md` specifies `nanoid(8)` for link shortcodes                                              | 🔴  |
| X5  | `verifyWebhookSignature` hex string compare                            | works, but `ARCHITECTURE.md`'s Buffer + `timingSafeEqual` version is stricter — keep the Buffer one      | 🟠  |
| X6  | `assertSafeExternalUrl` substring blocklist                            | **D6** requires DNS resolution, post-resolve IP checks, redirect re-checks                               | 🔴  |
| X7  | "Skip rate limiting on Clerk's routes"                                 | Better Auth rate-limits by default; configure `rateLimit.storage: "secondary-storage"` → Upstash instead | 🔴  |
| X8  | "CORS — only if you actually need it"                                  | **mandatory** — three origins, and cookies crossing them                                                 | 🔴  |
| X9  | Security headers in `next.config.mjs`                                  | two places now: `_headers` on Workers, `@fastify/helmet` on the API                                      | 🔴  |
| X10 | Supabase Storage signed URLs                                           | R2 presigned URLs; **traversal-stripping rule survives**                                                 | 🔴  |
| X11 | `onlyBuiltDependencies: ["prisma", "@prisma/client", "@clerk/shared"]` | needs `sharp`, drops Prisma/Clerk                                                                        | 🔴  |
| X12 | Pre-deploy checklist — RLS, Supabase bucket, Prisma                    | all three invalid                                                                                        | 🔴  |

## `devops.md`

| #   | Location                                                                      | Conflict                                                                       | Sev |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --- |
| P1  | Monorepo tree `apps/web`, `packages/db`, `packages/ui`                        | 3 apps, 7 packages                                                             | 🔴  |
| P2  | "All paths reading `src/…` mean `apps/web/src/…`"                             | ambiguous across three apps                                                    | 🔴  |
| P3  | Prisma on Supabase, dual URLs 6543/5432, `?pgbouncer=true`                    | Drizzle + Neon; pooled host is `-pooler`; `pgbouncer=true` is Prisma-only      | 🔴  |
| P4  | `prisma migrate dev` / `migrate deploy`                                       | `drizzle-kit generate` + `migrate` (D17); `push` banned                        | 🔴  |
| P5  | "RLS policies are migrations too"                                             | D4                                                                             | 🔴  |
| P6  | `eslint-config-next`                                                          | Next-only                                                                      | 🔴  |
| P7  | `pnpm add resend`                                                             | Brevo                                                                          | 🔴  |
| P8  | `npx @sentry/wizard@latest -i nextjs`                                         | needs astro / react / node wizards                                             | 🔴  |
| P9  | CI scripts: `next typegen && tsc --noEmit`, `next build`                      | `turbo build`, `turbo check-types` across 3 apps                               | 🔴  |
| P10 | `test:e2e` against `next build` output                                        | needs a real Workers + Render + seeded DB environment                          | 🔴  |
| P11 | "Vercel: auto-deploy, preview per PR, Vercel Observability"                   | Workers + Render; previews need `preview_urls`                                 | 🔴  |
| P12 | Env var list — Supabase, Clerk, Resend, `NEXT_PUBLIC_*`                       | missing Neon, Better Auth, R2, Brevo, Cloudflare purge token; three prefixes   | 🔴  |
| P13 | Build order — "Next.js app", "Prisma + Supabase", "Clerk", "Deploy to Vercel" | four dead steps                                                                | 🔴  |
| P14 | Pre-deploy checklist — Vercel, `prisma migrate deploy`, RLS                   | —                                                                              | 🔴  |
| P15 | Smoke test — user "created via this project's auth provider"                  | fine in spirit; Vercel references must go                                      | 🟠  |
| P16 | no Infisical section                                                          | `ARCHITECTURE.md` names Infisical for secret sync                              | 🟡  |
| P17 | no Render section                                                             | deploy config, health checks, cold starts, **region must co-locate with Neon** | 🟡  |
| P18 | no Workers section                                                            | `wrangler.jsonc`, `_headers`, custom domains, `nodejs_compat`                  | 🟡  |

## `error-handling.md`

| #   | Location                                                                       | Conflict                                                                         | Sev |
| --- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | --- |
| E1  | `apps/web/src/lib/errors.ts`                                                   | `packages/` or `apps/api/src/lib/`                                               | 🟠  |
| E2  | `sanitizeDatabaseError` — Prisma codes `P2002`/`P2025`/`P2003`, typed `e: any` | Postgres codes `23505`/`23503`/`23502`; `any` is banned by its own rule          | 🔴  |
| E3  | Route shape `export async function POST(req: Request)`                         | Fastify handlers + ts-rest contract                                              | 🔴  |
| E4  | `app/error.tsx`, `app/global-error.tsx`                                        | React Router `errorElement` (web) + Astro 404/500 (marketing)                    | 🔴  |
| E5  | "Server Actions → `next-safe-action`"                                          | no Server Actions exist in this architecture                                     | 🔴  |
| E6  | "Resend — a failed send shouldn't fail the request"                            | Brevo — **rule survives, name changes**                                          | 🟠  |
| E7  | `logError` hand-rolled `console.error(JSON.stringify(...))`                    | `ARCHITECTURE.md` pins **pino** (Fastify's native logger) — direct contradiction | 🔴  |
| E8  | `npx @sentry/wizard -i nextjs`                                                 | —                                                                                | 🔴  |
| E9  | HTTP status table                                                              | survives as-is                                                                   | —   |

## `testing.md`

| #   | Location                                                          | Conflict                                                                  | Sev |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------- | --- |
| T1  | "an absolute import that works fine in Next.js"                   | Next reference                                                            | 🟠  |
| T2  | Playwright "against the real `pnpm build` output, not `next dev`" | three apps, two runtimes, Workers + Render previews                       | 🔴  |
| T3  | `tsd` / `@arethetypeswrong/cli` for `packages/ui`                 | D8 — nothing is published, so there are no consumer-facing types to check | 🔴  |
| T4  | `apps/web/src/lib/`                                               | minor path                                                                | 🟠  |
| T5  | no Astro component-testing answer                                 | `.astro` components cannot be tested with RTL                             | 🟡  |
| T6  | no E2E environment story                                          | needs Workers preview + Render preview + a Neon branch with seed data     | 🟡  |

## `compile-time-safety.md`

| #   | Section                                                                                | Conflict              | Sev |
| --- | -------------------------------------------------------------------------------------- | --------------------- | --- |
| C1  | §3 `@t3-oss/env-nextjs`                                                                | `env-core`            | 🔴  |
| C2  | §4 "Plain Route Handlers … `next-safe-action`"                                         | Fastify + ts-rest     | 🔴  |
| C3  | §5 "Prisma on Supabase"                                                                | Drizzle + Neon        | 🔴  |
| C4  | §8 "React & Next.js specific" — Typed Routes, route export validation, `app/error.tsx` | none of it exists     | 🔴  |
| C5  | §10 "Vercel Observability/Checks"                                                      | Workers + Render only | 🔴  |
| C6  | §2 `eslint-config-next`                                                                | —                     | 🔴  |
| C7  | §1, §6, §7, §9                                                                         | survive               | —   |

## `seo.md`

Next Metadata API throughout. For an Astro site, effectively nothing transfers except the intent.

| #   | Location                                                  | Conflict                                                                                        | Sev |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --- |
| O1  | `app/layout.tsx` `metadata` export                        | Astro `<head>` in a layout component                                                            | 🔴  |
| O2  | `app/robots.ts`, `app/sitemap.ts`                         | `public/robots.txt` + `@astrojs/sitemap`                                                        | 🔴  |
| O3  | `metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL!)` | D12 — the domain comes from `packages/config/site.ts`                                           | 🔴  |
| O4  | "protected pages set `robots: index: false`"              | dashboard is a separate subdomain + SPA; noindex via header                                     | 🟠  |
| O5  | `<Image priority>`                                        | Astro `<Image>` + `loading="eager"` / `fetchpriority="high"`                                    | 🟠  |
| O6  | Sitemap lists "only public pages"                         | **must enumerate every published `/{slug}`** — needs DB access, which D3a forbids from the edge | 🟡  |
| O7  | JSON-LD "deferred"                                        | `Person`/`ProfilePage` schema per profile is now cheap and high-value                           | 🟡  |

## `leftover-content-not-in-skill.md`

| #   | Location                                                       | Conflict                                                                                                       | Sev |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --- |
| L1  | `pnpm create next-app@latest`                                  | no Next.js                                                                                                     | 🔴  |
| L2  | `lucide-react` in the dependency list                          | `ARCHITECTURE.md` pins **Phosphor Icons** (`@phosphor-icons/react`)                                            | 🔴  |
| L3  | "tRPC … now adopted/cataloged in `dev-standards.md`"           | `ARCHITECTURE.md` pins **ts-rest**. (The claim is also stale — no tRPC appears in `dev-standards.md`.)         | 🔴  |
| L4  | `import "server-only"` as the bundle guard                     | a Next/React-Server-Components mechanism; Vite and Astro do not honour the `react-server` condition by default | 🔴  |
| L5  | `dodopayments` SDK name "verify before installing"             | still unverified — belongs in the Dodo section of the rewrite                                                  | 🟠  |
| L6  | shadcn starter components, `clsx`/`cva`/`tailwind-merge`/Radix | survive (shadcn's own deps)                                                                                    | —   |
| L7  | `gitleaks`, `osv-scanner`                                      | `gitleaks` already matches `ARCHITECTURE.md`; `osv-scanner` is additive                                        | —   |
| L8  | `neverthrow` / `effect`                                        | not adopted; keep as a note or drop                                                                            | 🟠  |

---

## `ARCHITECTURE.md` internal items outstanding

| #   | Item                                                       | Issue                                                                                      |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| R1  | "Astro Hybrid SSR"                                         | `output: 'hybrid'` removed in Astro 5 — use `'static'` + `prerender = false`               |
| R2  | "Cloudflare Pages" ×2                                      | adapter dropped Pages; Workers only (D9)                                                   |
| R3  | §6 "cached HTML in <20ms without touching Fastify or Neon" | a Worker response is not cached by `s-maxage` alone; needs a Cache Rule or Cache API (D18) |
| R4  | §1 "0kb JS marketing"                                      | true for marketing; profile pages add islands only where needed (D20)                      |
| R5  | §1 `pg` as "the" database driver                           | correct for Fastify; must be stated as _the only_ driver (D3a)                             |
| R6  | §3 "cross-subdomain cookies (`.yourdomain.com`)"           | consistent with D2 — needs the real domain string                                          |
| R7  | §8 tree lists `pnpm-workspace.yaml` / `turbo.json`         | neither exists; no `package.json` anywhere yet                                             |
| R8  | §1 pgvector "AI assistant"                                 | **no LLM provider chosen**, no rules for prompt storage or cost                            |
| R9  | §1 sharp / cheerio / R2 / `@react-pdf/renderer`            | capabilities with no standards coverage                                                    |
| R10 | §7 "gitleaks in `.husky/pre-commit` and GitHub Actions"    | no git repo exists                                                                         |

---

## Gaps — required by `ARCHITECTURE.md`/`decisions.md`, covered nowhere

1. **`packages/api-contract` (ts-rest)** — the entire contract layer: versioning, error envelope, shared Zod schemas, how `apps/web` consumes it.
2. **Better Auth** — session shape, `crossSubDomainCookies`, `trustedOrigins`, `baseURL.allowedHosts`, `rateLimit.storage`, `generateId: false`, the Drizzle adapter.
3. **Drizzle** — schema conventions, relations, transactions, `sql\`uuidv7()\``defaults,`.prepare()` on a pooler.
4. **Cloudflare R2** — presigned PUT vs proxy upload, CORS, private bucket, image pipeline with `sharp`, size limits.
5. **Cloudflare cache purge** — the API token, purge-by-URL, deploy-versioned keys (D18/D18a), what to purge when a link vs a page changes.
6. **Neon budget rules** — nothing polls, no cron < 30 min, pool settings, `57P01` retry, CU-hour monitoring, the exit ramp to Launch.
7. **Analytics** — PostHog server-side events from the redirect, Upstash `INCR`, the 6-hour flush job, fire-and-forget rule.
8. **Draft/publish** — three tiers, 10-minute sync, timestamp conflict rule, publish-sends-full-state.
9. **`/l/{nanoid}` redirect** — cacheable, purge on edit, collision handling, reserved slugs.
10. **Reserved slug list** — config-driven, with a test.
11. **`packages/config`** — `site.ts` / `plans.ts` / `routes.ts` / `rate-limits.ts`, plus the D16 route-existence test.
12. **Edge-safety boundary** — `apps/marketing` must not import `packages/db`, `packages/auth`, or anything socket-bound. A dependency-cruiser rule, not a convention.
13. **Landing page/`apps/web` split** — the "public page belongs in Astro" rule (D5) needs a written test or review check.
14. **Render** — deploy config, health check endpoint, region co-located with Neon, cold-start expectations.
15. **`_headers` / CSP** — Workers static assets, plus Fastify helmet, without duplicating the values.

---

## Suggested rewrite order

1. `security.md` — most likely to cause a real vulnerability if left.
2. `authorization.md` — rewrite around Better Auth + the Drizzle IDOR guard.
3. `devops.md` — env vars, CI, three deploy targets, the Neon budget rules.
4. `error-handling.md` — Fastify shape, `pg` codes, pino.
5. `SKILL.md` — description, pinned list, non-negotiables.
6. `dev-standards.md` — strip Next, restate the boundaries.
7. `compile-time-safety.md` — it's an index; five rows change.
8. `testing.md` — E2E environment, Astro components, drop the published-types tier.
9. `seo.md` — rewrite last; it's the most Astro-native and depends on the sitemap decision.
10. `leftover-content-not-in-skill.md` — delete, keeping `gitleaks`, `osv-scanner`, and the Dodo dashboard step.
