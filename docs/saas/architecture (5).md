# Architecture

Working name: [Product name]

This document sets the engineering rules for the platform described in `feature.md`. It follows the final architecture and technology specification and the stack reconciliation decision log, whose decisions are cited as D1 to D47. The stack is in `techstack.md`, the open-source picks are in `opensource.md`, and the first release is in `phase-one.md`. It is written for human developers and AI coding agents. Every rule here is meant to be checked by a tool, not remembered by a person.

## 1. Purpose

This is a SaaS product that will run in production for years, with real creators and real money. It is not a prototype. The architecture has three goals.

1. Make mistakes hard to write. Strict types, strict lint rules, and enforced package boundaries stop most errors before the code runs.
2. Make change cheap. The product name, domain, routes, plans, and limits change in one package, not across the codebase.
3. Make the code the same everywhere. The code that runs in a sandbox, in CI, in staging, and in production is the same code. Only configuration differs.

## 2. Rules that do not bend

1. The repository is a pnpm and Turborepo monorepo with three apps and a set of small packages.
2. TypeScript 7 runs in the strictest mode we can enable. The compiler settings live in one base file, and the linter runs type-aware.
3. Package boundaries are enforced twice, by `exports` maps and by dependency-cruiser. A rule that exists only in this document does not count.
4. Nothing that belongs in configuration is written into code. That covers the product name, domain, routes, plans, quotas, and rate limits.
5. The product name and domain change in one file, `packages/config/lib/site.ts`.
6. No stubs, no mocks, no placeholder data, no fake delays, no unfinished markers, and no "not implemented" branches in production code. Tools reject them.
7. Never write code that only works in the environment you are building in. A sandbox, a laptop, and production run the same code paths.
8. Behavior that differs between environments comes from configuration and environment variables, never from `if (development)` branches.
9. Every external input is parsed by a Zod schema before use. Object schemas use `z.strictObject`.
10. Every invariant that Postgres can express is a database constraint, not only a handler check.
11. Only the Fastify API holds a database connection. Every query is scoped by its owner.
12. Every outbound HTTP call goes through one of two pinned paths. General calls use `safeFetch`, and user-supplied URLs use `fetchUserUrl`.
13. One command, `pnpm verify`, runs every check. Work is not done until it passes.

## 3. Repository layout

```
.
├─ AGENTS.md                  rules for AI coding agents
├─ pnpm-workspace.yaml        workspaces, install safety settings, package extensions
├─ turbo.json                 task pipeline and caching
├─ tsconfig.base.json         strict compiler settings shared by every package
├─ .oxlintrc.json             lint rules, type-aware
├─ .dependency-cruiser.cjs    package boundary rules
├─ .jscpd.json                duplicate code detection
├─ sgconfig.yml               ast-grep configuration
├─ knip.jsonc                 unused code and dependency checks
├─ vitest.config.ts           unit and property tests
├─ playwright.config.ts       end-to-end tests
├─ commitlint.config.js       Conventional Commits
├─ .gitleaks.toml             secret scanning
├─ render.yaml                API deployment
├─ docker-compose.yml         local Postgres 18
├─ .github/                   CI workflow, mutation workflow, Dependabot
├─ .husky/                    pre-commit and commit-msg hooks
├─ tools/ast-grep/rules/      structural lint rules
├─ scripts/                   hardcoded URL scanner and other checks
├─ e2e/                       Playwright tests
├─ docs/                      feature.md, prd.md, phase-one.md, techstack.md, opensource.md, architecture.md, adr/
├─ apps/
│  ├─ marketing/              Astro on Cloudflare Workers: landing, blog, creator profiles
│  ├─ web/                    Vite and React on Cloudflare Workers: creator dashboard
│  └─ api/                    Fastify on Render: REST API, Better Auth, Inngest, webhooks
└─ packages/
   ├─ config/                 site, plans, routes, limits
   ├─ api-contract/           oRPC and Zod contracts
   ├─ db/                     Drizzle schemas, migrations, pool
   ├─ auth/                   Better Auth configuration and the preview-host gate
   ├─ ui/                     shadcn/ui, Phosphor Icons, Tailwind CSS
   ├─ email/                  Brevo client and React Email templates
   ├─ security/               SSRF guard, rate limiting hook, HMAC, crypto utilities
   ├─ errors/                 AppError and the shared error vocabulary
   └─ example/                the committed template for a new package
```

Internal packages use the neutral scope `@saas/*`, never the product name. Renaming the product then touches no package name, import, or file path.

Every app and package carries a `README.md`, an `AGENTS.md`, and a `GLOSSARY.md`.

## 4. Packages are deep modules

### 4.1 Layout of a package

```
packages/security/
├─ package.json     "exports" lists only the root entry points
├─ index.ts         an entry point
├─ hmac.ts          another entry point, if the package exposes one
├─ lib/             implementation, private
└─ tests/           tests, private
```

- Entry points are the files at the package root. Implementation lives in `lib/`, tests live in `tests/`, and every subfolder is private (D39).
- A package exposes several small entry points instead of one barrel that re-exports a subtree.
- There is no build step for internal packages. Their `exports` point at `./index.ts` and the root files, and both frontends compile TypeScript source directly. Only `apps/api` gets a production bundle, built with esbuild (D8). Nothing here is published.

### 4.2 Two layers of boundary enforcement

1. Native `exports` maps. Every package exposes only its root entry points, so `@saas/security/lib/ip` fails in Node with `ERR_PACKAGE_PATH_NOT_EXPORTED` and in TypeScript with `TS2307`, before a linter runs (D43). Export targets stay root files and never point into `lib/`.
2. dependency-cruiser. It catches relative paths that bypass package resolution.

### 4.3 Boundary rules in dependency-cruiser

| Rule | Meaning |
|---|---|
| entry-point boundary | App code imports a package only through its entry points |
| intra-package freedom | Files inside one package may import each other freely |
| tests through entry points | Tests import a package only through its entry points |
| tests are private | No production code imports a test file |
| no cycles | No circular dependencies, at any depth |
| leaf packages | `errors` has no internal imports and no runtime dependencies |
| contract bundle | `api-contract` stays free of Node core modules, because the edge imports it |
| apps isolated | `apps/web` and `apps/marketing` never import `apps/api`, and the reverse |
| packages not apps | Nothing in `packages/` imports from `apps/` |

The dependency-cruiser file is the source of truth. This table is a summary.

### 4.4 Who may import whom

This is the intended direction, and the boundary rules enforce it.

| Package | May import |
|---|---|
| `errors` | nothing internal |
| `config` | Zod only |
| `api-contract` | `config`, `errors` |
| `security` | `errors`, `config` |
| `db` | `config`, `errors` |
| `auth` | `db`, `security`, `config`, `errors` |
| `email` | `config`, `errors` |
| `ui` | `config` |
| `apps/web`, `apps/marketing` | `api-contract`, `ui`, `config`, `errors` |
| `apps/api` | all packages |

## 5. Strict TypeScript

### 5.1 Compiler settings

One `tsconfig.base.json` for every package (D38). No package may loosen it.

| Setting | What it prevents |
|---|---|
| `strict` | The standard strict family |
| `noUncheckedIndexedAccess` | Treating `array[i]` and `record[key]` as always present |
| `noPropertyAccessFromIndexSignature` | Reading dynamic keys with dot syntax |
| `exactOptionalPropertyTypes` | Confusing a missing property with an `undefined` value |
| `noImplicitOverride` | Overriding a method by accident |
| `noImplicitReturns` | Functions that return on some paths only |
| `noFallthroughCasesInSwitch` | Switch cases that run into the next case |
| `noUncheckedSideEffectImports` | Imports that silently resolve to nothing |
| `noUnusedLocals`, `noUnusedParameters` | Dead variables and arguments |
| `allowUnreachableCode: false`, `allowUnusedLabels: false` | Dead code |
| `verbatimModuleSyntax` | Type and value imports mixed together |
| `isolatedModules` | Constructs that break fast per-file compilers |

### 5.2 TypeScript 7 and its tool consequences

- `typescript@7` is the native compiler and exposes no `createProgram`, so `typescript-eslint` cannot load. The linter is oxlint in type-aware mode, which runs on typescript-go through `oxlint-tsgolint` (D35).
- dependency-cruiser reads TypeScript through the JavaScript API. A `packageExtensions` entry in `pnpm-workspace.yaml` gives it a private `typescript@6`, and nothing else resolves 6 (D36). Delete the extension if dependency-cruiser ships TypeScript 7 support.
- Stryker needs its own TypeScript 6 for the same reason, because its sandbox calls `ts.parseConfigFileTextToJson`, which TypeScript 7 removed (D44).
- `astro check` refuses TypeScript 7, so `apps/marketing` typechecks with `tsc`. Type-checking of `.astro` files returns when the Astro tooling supports TypeScript 7.1 and later (D40).

### 5.3 Patterns

- Parse, do not validate. Raw input becomes a typed value through a Zod schema at the edge, and inside the system functions accept only parsed types.
- Object schemas use `z.strictObject`, so unknown keys are rejected, not stripped. This is the only object constructor allowed in `packages/api-contract`, enforced by a test.
- Cross-field rules use `.refine()` and `.superRefine()`. Identity uses `.brand<"...">()`. A brand is compile-time only, so the runtime parse still runs, and a bare `string` is never cast into a `UserId`.
- No `any`, no non-null assertions, and no `@ts-ignore`.
- Public functions have explicit return types.
- Named exports only, except where a framework requires a default export.
- Dates and ids are never generated in domain code. Ids come from the database default, and dates come from the database or from an injected clock where a function needs one.

## 6. Executable guardrails

These checks run in `pnpm verify`, in CI, and, where fast, in the pre-commit hook (D42, D45, D46).

| Guardrail | Tool | What it rejects |
|---|---|---|
| Type-aware lint, zero warnings | oxlint with `--type-aware` | `no-floating-promises`, `no-unnecessary-condition`, `no-explicit-any`, `no-non-null-assertion`, and `require-await`, which flags an async function that never awaits because that is a stub in disguise |
| Magic numbers | oxlint `no-magic-numbers` | Number literals that should be named constants |
| Nesting, length, complexity | oxlint `max-depth` 3, `max-lines-per-function` 60, `complexity` 15 | Deeply nested or long or branchy functions |
| Unfinished markers | oxlint `no-warning-comments` | Comments containing todo, fixme, mock, placeholder, or dummy |
| Hardcoded URLs | `pnpm lint:urls`, a source scanner | `http(s)://` literals in application source. Only `@saas/config` may hold them |
| Structural bans | ast-grep rules | A direct `fetch()` outside the pinned transport, raw `process.env` outside the validated env schema, `setTimeout` or `sleep` in production code, `throw new Error("not implemented")` or TODO, and empty `catch` blocks |
| Copy and paste | jscpd, strict, 70-token floor, threshold 0 | Any duplicated block |
| One version per dependency | syncpack lint, with `workspace:*` for local packages | Version drift |
| Dead code | knip | Unused files, exports, and dependencies |
| Boundaries | dependency-cruiser | See section 4.3 |
| Formatting | Prettier, `format:check` | Unformatted files |
| Secrets | gitleaks | Keys, tokens, and connection strings in commits |
| Commit messages | commitlint | Messages that break Conventional Commits |

Exemptions are narrow and written down.

- Tests are exempt from the number and function-length rules, because fixtures are data.
- The CIDR range table in `packages/security/lib/ip.ts` has a file-scoped exception, because the prefix lengths are the table itself.
- `playwright.config.ts` may use literal retries and ports.

Disabling a rule requires a written reason, and a review.

### 6.1 Tests that test the guardrails

- Property tests. fast-check runs 200 randomized cases per property in `packages/security`, `packages/auth`, and `packages/errors`. The properties assert range invariants, for example that a private or link-local address never becomes public and that every non-default HTTPS port is rejected. Example tests stay, because properties cover the space between named cases.
- Mutation audits. Stryker runs on a schedule, not in `verify`. `packages/auth` gates at 100 percent, and `packages/security` gates at 90 percent. A surviving mutant is a test gap or dead code, not automatically a bug.

## 7. Errors and failure handling

- Shared error primitives live in `packages/errors`, which is a leaf (D22): `AppError`, `assertFound`, `safeTry`, `safeFetch`, and the mapping from Postgres error codes to HTTP statuses.
- Postgres codes map as follows: unique violation `23505`, foreign key violation `23503`, and not-null violation `23502`. `sanitizeDatabaseError` ensures database messages never reach a client.
- The dashboard uses React Router's `errorElement` for route errors.
- Expected failures are `AppError` values with a stable code. Anything else is a bug, is logged with a request id, and returns a generic message.
- Every outbound call uses `safeFetch`, a configured `ky` instance with an 8-second timeout and retries restricted to `GET` (D28). The link unfurler has its own `ky` instance with `retry: 0` and `redirect: "manual"`, because it drives redirects itself.

## 8. Data rules

- Only the Fastify API holds a database connection (D3a). Cloudflare never connects to Neon.
- Row-level security is not used (D4). Every query is scoped by `userId` in the `where`, and a test fails on an unscoped query.
- Every invariant Postgres can express is a Drizzle `check()` or a partial unique index with a `where` predicate (D47). The API may be buggy, and the database still refuses the write.
- Internal ids come from the Postgres 18 column default `uuidv7()`. Better Auth defers to it with `generateId: false`. If the Neon project is on Postgres 16 or 17, the fallback is `$defaultFn(() => uuidv7())` in the Drizzle schema (D10).
- Migrations use `drizzle-kit generate` and `migrate` only. `push` is banned outside a throwaway local branch (D17).
- The pool uses `connectionTimeoutMillis: 10000` and `idleTimeoutMillis: 10000`, with one retry for `57P01` and `ECONNRESET`.
- Nothing polls the database. No keep-warm ping and no cron shorter than about 30 minutes (D13).
- Local development and tests run Docker `postgres:18` (D34).

## 9. Dynamic by design: the config package

Nothing that can change is written into code. Values live where they match how often they change and who changes them.

| Kind of value | Lives in | Examples | Changed by |
|---|---|---|---|
| Product identity and domain | `packages/config/lib/site.ts` | Product name, branding, domain URLs, social links | A developer, in one file |
| Plan and quotas | `lib/plans.ts` | The paid plan, Dodo product ids, feature quotas | A developer, with review |
| Route paths | `lib/routes.ts` | URL paths used by marketing, web, and API | A developer |
| Rate limits | `lib/limits.ts` | Quotas per route and role | A developer |
| Secrets and deployment values | Each app's validated env schema | Database URL, API keys | An operator |
| Business rules | Code, with tests | Booking rules, subscriber states | A developer |
| Protocol facts | Named constants with a source comment | HTTP status codes, byte caps | A developer |

- Environment variables are validated with `@t3-oss/env-core`, with three prefixes: `VITE_` for the dashboard, `PUBLIC_` for Astro, and none for the API (D12). Raw `process.env` outside the env schema is rejected by ast-grep.
- Astro's router is the filesystem, so `routes.ts` cannot own page paths. Files decide paths, every `href` imports from `routes.ts`, and a test asserts that every configured route has a file on disk (D16).
- A placeholder domain lives in `site.ts` until the real one arrives. Changing it touches one place.
- To rename the product, edit `site.ts` and run `pnpm verify`. No package names, imports, or file paths change.

## 10. Web architecture rules

- A public or shareable page is an Astro page in `apps/marketing` by default (D5). `apps/web` is auth-only and `noindex`. Promoting a page out of `apps/web` is a deliberate migration.
- Creator profiles ship zero JavaScript by default (D20). Islands appear only where a feature genuinely needs one.
- `.astro` is a source format and never a public artifact (D15). No `.astro` appears in any URL, and source files are unreachable over HTTP. The Worker uploads `dist/` only.
- Page URLs are `domain.com/{slug}`, with a reserved-slug list and slug validation (D11).
- The dashboard uses React Router in data-router mode and TanStack Query (D25). Multi-step flows use XState (D47).
- Tailwind CSS v4 (D32). The React Compiler runs on `apps/web` only.
- All public and shareable pages are checked for crawlability and share previews, because the dashboard cannot provide them.

## 11. Caching and publishing rules

- Creator profiles use a long TTL plus purge-by-URL on publish, with a deploy-versioned cache key (D18, D18a). Purge goes through Cloudflare's API from Fastify.
- Editing never touches the public page. Only Publish does, and Publish sends the full state (D19).
- `/l/{nanoid}` resolves through the API on every click, with `Cache-Control: no-store` (D23).
- Click counts buffer in Upstash and flush every 6 hours (D21).
- The API's `/health` route runs no query. A cron Worker pings it every 13 minutes to keep Render awake (D31).

## 12. Security rules

- Hostile URLs. User-supplied URLs are fetched only through `fetchUserUrl`: HTTPS on port 443, DNS resolution with rejection of every non-public answer, a socket pinned to the checked address, manual redirects with 3 hops at most and a recheck on each hop, a 2 MB read cap, and one 8-second deadline (D6, D42).
- Webhooks. The Dodo webhook is a plain Fastify route with raw-body capture registered per route, size-capped, and verified with HMAC and `timingSafeEqual` (D29).
- Preview environments authenticate with Better Auth's `bearer()` plugin, scoped to previews and unreachable in the production configuration (D30). Production stays cookie-only.
- Cookies are cross-subdomain on the shared parent domain, from configuration (D2).
- Better Auth's rate limiter stores in Upstash, the same instance as the route limiter (taken without asking).
- Randomness uses `crypto.randomBytes()` and `crypto.randomInt()`. `Math.random()` is never used.
- Public ids use `nanoid`, inserted under a unique constraint with a retry on collision.
- Google tokens and other sensitive fields are encrypted before storage.

## 13. No stubs, no mocks, no placeholders, no sandbox assumptions

### 13.1 Forbidden in production code

- Functions that return canned data or fake responses.
- `throw new Error("not implemented")`, TODO comments, and "will be connected later" branches.
- Fake delays such as `setTimeout` and `sleep`.
- Empty `catch` blocks.
- Placeholder text, sample images, sample videos, or demo creators written into code.
- Hard-coded demo numbers in dashboards or analytics.
- Authentication, payment, or permission bypasses, even behind a flag.
- In-memory replacements for databases or storage in application code.
- Different behavior when `NODE_ENV` is `development`, other than log verbosity.
- Absolute file paths, `localhost`, fixed ports, fixed hostnames, or sandbox-specific paths.

### 13.2 What to do instead

- Build the real implementation against the real interface, even if it cannot run where you are working.
- If a provider is not configured, the feature is off. Startup and the health route report it, and the interface shows a real empty state or hides the feature.
- If a feature needs a service that is unavailable in the current environment, write and typecheck the real code and its tests, and say plainly what could not be run.
- Media comes from storage and from the creator's uploads. When there is none, show an empty state.

### 13.3 Do not build for the sandbox

| Do not | Do |
|---|---|
| Hard-code `localhost:3000` | Read the public URL from configuration or the request |
| Swap Postgres for SQLite because it is easier here | Use Postgres 18 everywhere, locally through Docker |
| Write to a local folder instead of object storage | Write through the storage adapter, pointed at a real store by configuration |
| Disable authentication to test a screen | Create a real test user through the real sign-up flow |
| Fake a payment success | Use Dodo's test mode with test keys from the environment |
| Skip a failing check by weakening the rule | Fix the code, or raise the issue |

### 13.4 Development data

Development data is created by running the real product flows through scripts that call the public API. Nothing is inserted as fake rows, and no script can run when the environment is production.

## 14. Testing

| Level | What runs | Scope |
|---|---|---|
| Unit | Vitest | Pure functions, config schemas, query helpers |
| Property | fast-check inside Vitest | Guardrail code, 200 cases per property |
| Component | Testing Library and user-event | `packages/ui` and dashboard pages |
| Integration | Vitest with Docker Postgres | Routes and queries against real Postgres. Billing uses Dodo's test mode |
| End to end | Playwright against the production build | Sign-up, profile view, link reordering, checkout |
| Mutation | Stryker, weekly | `packages/auth` at 100 percent, `packages/security` at 90 percent |
| Architecture | dependency-cruiser, ast-grep, lint | Boundaries and forbidden patterns |

There are no network mocks. Tests use real Postgres and the providers' own test modes. A test double is allowed only for a third party that cannot run in CI, and it must live in test code that production cannot import.

## 15. Quality gate

`pnpm verify` runs these checks, and CI runs the same ones (D40, D42). CI cancels superseded runs and builds the production bundles before Playwright.

| Step | Command | Fails when |
|---|---|---|
| 1 | `pnpm format:check` | A file is not formatted |
| 2 | `pnpm syncpack:lint` | A dependency has two versions, or a local package skips `workspace:*` |
| 3 | `pnpm typecheck` | Any type error in the 3 apps and the packages |
| 4 | `oxlint --type-aware` | Any lint error or warning |
| 5 | `pnpm lint:urls` | A hardcoded URL in source |
| 6 | `ast-grep scan` | A structural ban |
| 7 | `pnpm depcruise` | A boundary or cycle violation |
| 8 | `jscpd` | Duplicated code |
| 9 | `knip` | Unused files, exports, or dependencies |
| 10 | `vitest` | A failing test |
| 11 | `pnpm build` | The API bundle, the SPA bundle, or the Astro build fails |
| 12 | `playwright` | An end-to-end test fails |

Other checks. A weekly workflow runs the mutation audits. `pnpm peers check` must stay clean, with the acknowledged ranges in `pnpm-workspace.yaml`. Dependabot runs weekly for npm and GitHub Actions, groups minor and patch updates by dependency type, and leaves majors ungrouped for review. The install needs no manual build approval, because the install scripts that are needed are allow-listed and the unwanted ones are denied.

## 16. Rules for AI coding agents

These rules go into `AGENTS.md` at the repository root. They apply to every agent and every task.

1. Read this document and the `AGENTS.md` and `README.md` of the package you are changing before you write code.
2. Do not build for the environment you are in. Write code that is correct in production.
3. Never hard-code a value that could change. If no key exists, add it to the config package, then use it.
4. Never type the product name, a domain, a route path, a plan, or a limit. Import them from `@saas/config`.
5. Never write a stub, mock, fake delay, placeholder, or "not implemented" branch. If you cannot finish something, say so, and write what you can do properly.
6. Never weaken a check. No `any`, no non-null assertion, no `@ts-ignore`, no lint disable, no loosened compiler setting, and no edits to boundary rules.
7. Import a package only through its entry points. Never reach into `lib/`.
8. Parse all external input with `z.strictObject` schemas. Put database invariants in the schema as constraints.
9. Scope every query by its owner. Never open a database connection outside `apps/api`.
10. Use `safeFetch` for outbound calls and `fetchUserUrl` for user-supplied URLs. Never call `fetch` directly.
11. Put public and shareable pages in `apps/marketing`, never in `apps/web`.
12. Run `pnpm verify` before you finish. Fix what it reports.
13. When a requirement is unclear or a decision belongs to the owner, ask. Do not guess and hard-code the guess.
14. In your summary, list what you ran, what passed, and what you could not run and why.

## 17. Conventions

- Files stay small, and functions stay under 60 lines with complexity under 15, as enforced by lint.
- Commit messages follow Conventional Commits.
- Architecture decisions are written as short records in `docs/adr/`, one file per decision, and never edited after acceptance except to mark them superseded. The hard-to-reverse decisions in the decision log are promoted there, and the project-specific pins go into `AGENTS.md`.
- Every package README lists its purpose, its entry points, and the configuration keys it reads.

## 18. Open items

1. The real domain string.
2. Prettier settings, which are parked and non-blocking.
3. The translation approach for user-facing text.
4. How page views are counted with long-lived cached HTML.
5. Drizzle config and the `generate` and `migrate` scripts in `packages/db`, which are still to be written.

## Appendix A. Compiler base

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noPropertyAccessFromIndexSignature": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "allowUnreachableCode": false,
    "allowUnusedLabels": false,
    "verbatimModuleSyntax": true,
    "isolatedModules": true
  }
}
```

The repository's file also sets the target, module resolution, and library options. The web app adds the DOM library and its own JSX settings.

## Appendix B. Draft of AGENTS.md

```md
# Instructions for AI coding agents

Read docs/architecture.md before changing code. The short version follows.

- Write production-correct code. Do not build for the sandbox you are in.
- Never hard-code names, domains, routes, plans, or limits. Import them from @saas/config.
  If no key exists for a value, add it to the config package first.
- Never write stubs, mocks, fake delays, placeholders, or "not implemented" branches.
- Never weaken a check. No any, no !, no ts-ignore, no lint disables, no loosened rules.
- Import a package only through its entry points. Never reach into lib/.
- Parse external input with z.strictObject. Put database invariants in the schema.
- Scope every query by its owner. Only apps/api connects to the database.
- Use safeFetch for outbound calls and fetchUserUrl for user-supplied URLs.
- Public and shareable pages belong in apps/marketing, never in apps/web.
- Run `pnpm verify` before finishing. If something is unclear or blocked, ask.
```
