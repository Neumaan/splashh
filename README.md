# Link-in-bio SaaS — monorepo

Structure, tooling and deployment config. The product surface (pages, links, theming) is waiting on a PRD. The only executable code is the guardrail layer: the SSRF guard, the shared error vocabulary, and the preview-host gate.

## Workspace

| Path                    | What it is                                                     | Runs on                     |
| ----------------------- | -------------------------------------------------------------- | --------------------------- |
| `apps/marketing`        | Public Astro site: landing, blog, creator profile at `/{slug}` | Cloudflare Workers          |
| `apps/web`              | Authenticated creator dashboard, React SPA                     | Cloudflare Workers (assets) |
| `apps/api`              | Fastify API, auth handler, jobs, webhooks, short links         | Render                      |
| `packages/config`       | Site, plans, routes, limits                                    | source                      |
| `packages/api-contract` | oRPC + Zod contract                                            | source                      |
| `packages/db`           | Drizzle schema and query helpers                               | source                      |
| `packages/auth`         | Better Auth configuration                                      | source                      |
| `packages/ui`           | shadcn/ui + Tailwind components                                | source                      |
| `packages/email`        | Resend client and React Email templates                        | source                      |
| `packages/security`     | Rate limiting, HMAC, crypto, SSRF guard                        | source                      |
| `packages/errors`       | `AppError`, `safeFetch`, SQLSTATE mapping                      | source                      |

## Gates

```bash
pnpm install
pnpm verify        # format → syncpack → typecheck → lint → urls → structural → boundaries → duplication → knip → test → build → e2e
pnpm test:e2e      # Playwright; passes with no specs until the first one lands
```

- `format:check` — Prettier. The config is deliberately empty, so the defaults are the style.
- `syncpack:lint` — one version per dependency across every manifest; local packages must use `workspace:*`.
- `typecheck` — `tsc` in all 12 projects (3 apps + 9 packages), TypeScript 7, full strict config. `apps/marketing` typechecks `.ts`/`.d.ts` only: `astro check` refuses TypeScript 7, so `.astro` files join the gate when `@astrojs/ts-content-mapper` supports 7.1+.
- `lint` — `oxlint --type-aware`, zero warnings. ESLint cannot load against TypeScript 7. The shared config also enforces named numbers (`no-magic-numbers`), three levels of nesting (`max-depth`), 60-line functions (`max-lines-per-function`) and complexity 15 (`complexity`). `typescript/require-await` rejects an async function with no `await`, `typescript/no-non-null-assertion` rejects `!`, and `no-warning-comments` rejects any TODO, FIXME, MOCK, PLACEHOLDER or DUMMY comment.
- `lint:urls` — scans application source for raw `http(s)://` literals; `@saas/config` is the only allowed home.
- `lint:structural` — `ast-grep`; a direct `fetch()` or raw `process.env` outside the one transport and env schema is an error. The same scan rejects `setTimeout`/`sleep` in production, `throw new Error("not implemented")`/TODO, and empty catches.
- `lint:boundaries` — `dependency-cruiser`; deep-module, edge-safety and leaf-package rules.
- `lint:duplication` — `jscpd` in strict mode, 70-token floor, zero duplication allowed; a copied block fails the build.
- `knip` — unresolved and unlisted dependencies.
- `test` - Vitest, including fast-check property tests at 200 randomized runs per property for the SSRF guard, preview-host gate and error mapping, plus `expect-type` type-level tests that pin the public signatures of `@saas/errors`, `@saas/security` and `@saas/auth`.
- `build` — the production build for all three apps: esbuild bundles the API, Vite emits the SPA, Astro emits marketing. It runs before Playwright so E2E exercises built output.
- `test:e2e` — Playwright.

The first entry points are placeholder shells, not product code: `apps/web/index.html` + `src/main.tsx`, and `apps/marketing/src/pages/index.astro`. They exist so the build gate is real; the PRD replaces them.

Tests are exempt from `no-magic-numbers` and `max-lines-per-function`: fixtures are data. The CIDR prefix table is the same kind of data and has a file-scoped exception. Everywhere else a number is named, including HTTP statuses, redirect bounds, byte units and the `pgCode` cause-depth limit.

Property tests live beside the package tests (`packages/*/tests/properties.test.ts`) and run 200 cases per property. They assert invariants the examples cannot cover exhaustively: private ranges never become public, every non-default HTTPS port is rejected, preview-host whitespace and lookalike suffixes fail, and error mapping never leaks or throws on arbitrary input.

## Mutation audits

```bash
pnpm mutation          # auth + security
pnpm mutation:security
pnpm mutation:auth
```

Not part of `verify`: mutation testing audits whether the tests bite, it is not a second build. `mutation:auth` gates at 100%; `mutation:security` gates at 90% (currently 94.62% total, 97.24% covered). Reports land in `packages/*/reports/mutation/`, and the scheduled `Mutation` workflow runs both weekly.

- The valid CIDR table is mutated at module load. A malformed network throws before any test runs, so Stryker reports it as a runtime error rather than a kill; those are expected for the table mutants, not a test gap.
- The transport is tested with mocked `ky`/`undici`, so the safety options (`redirect: "manual"`, `retry: 0`, `credentials: "omit"`, the 2 MB cap) are asserted without a network call.

Local database: `pnpm db:up` (Docker `postgres:18`), not a Neon branch.

## Dependency updates

Dependabot runs weekly on Monday at 06:00 UTC. Minor and patch updates are grouped into one development PR and one runtime PR; majors stay ungrouped so a breaking change gets its own review. GitHub Actions are grouped separately. Every Dependabot PR runs the same CI as a human PR, so a bump that breaks `verify` cannot merge silently.

The config is `.github/dependabot.yml`. `pnpm-lock.yaml` is the lockfile Dependabot updates, and `syncpack:lint` keeps one version per dependency across the workspace.

## Git hooks

`.husky/pre-commit` runs gitleaks when it is installed, then `lint-staged`, `syncpack:lint`, `lint`, `lint:urls`, `lint:structural`, `lint:duplication` and the boundary check. `.husky/pre-push` runs `typecheck` and `test`. `.husky/commit-msg` runs commitlint (Conventional Commits). Hooks activate after `git init`; the repo now has one.

## Branches, Node and CI

Two long-lived branches. `dev` is the integration branch: every pull request targets it, and it is where "does it work" is answered. `main` is the deploy branch: it receives `dev` through a release pull request and nothing else. Direct pushes to both are blocked; the required status check is the `verify` job.

Node is **26** — `.node-version`, `engines`, every workflow and `render.yaml` agree. `@types/node` follows it.

The gate is split by cost (D58):

- **Every pull request** — gitleaks, Conventional Commits, OSV dependency advisories, format, syncpack, lint, hardcoded URLs, structural rules, duplication, boundaries, knip, the production build, and Playwright.
- **Before every push, on the machine** — `typecheck` and `test`, in `.husky/pre-push`.
- **Weekly, Mondays 04:00 UTC** — the full `pnpm verify`, types and tests included, as the backstop for a push that skipped the hook (`weekly-verify.yml`).

`pnpm verify` remains the full twelve-step gate. Run it before you call work done; CI runs a strict subset of it on each pull request.

## Where the decisions live

- `docs/ARCHITECTURE.md` — the stack, human-facing.
- `.scratch/stack-reconciliation/decisions.md` — the decision log, with rationale.
- `.agents/saas-engineering-standards/` - the engineering rules.
- `GLOSSARY-MAP.md` — one glossary per app and package.

## Status

Scaffolded 2026-11-14. Not built: the config surface, schema, contract, auth wiring, pages, components, emails, tests. The domain is `example.com` until the real one is supplied.
