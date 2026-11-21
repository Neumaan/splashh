# Link-in-bio SaaS — monorepo

Structure, tooling and deployment config. The product surface (pages, links, theming) is waiting on a PRD. The executable code is the guardrail layer: the SSRF guard, the shared error vocabulary, and the preview-host gate. Every rule is proven to fail on a deliberately broken fixture in `tests/guardrails/`.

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

`packages/example` is the permanent template: copy it to add a package. See [packages/README.md](./packages/README.md) for the deep-module boundary.

## Gates

```bash
corepack enable
pnpm install          # Lefthook hooks are installed through `prepare`
pnpm verify           # full 13-step offline gate
pnpm test:coverage    # v8, reported but not thresholded
pnpm test:e2e         # desktop + mobile smoke against the built output
```

`.npmrc` makes installs reproducible: `engine-strict`, `auto-install-peers`, `strict-peer-dependencies=false`, `prefer-frozen-lockfile`, `save-exact` and a 1-day `minimum-release-age`.

The thirteen checks, in order:

1. `format:check` — Prettier. The config is deliberately empty, so the defaults are the style.
2. `syncpack:lint` — one version per dependency across every manifest; local packages use `workspace:*`.
3. `pnpm peers check` — unmet or missing peer dependencies; reads the lockfile.
4. `typecheck` — `tsc` in all 12 projects (3 apps + 9 packages), TypeScript 7, full strict config. `apps/marketing` typechecks `.ts`/`.d.ts` only: `astro check` refuses TypeScript 7, so `.astro` files join when `@astrojs/ts-content-mapper` supports 7.1+.
5. `lint` — `oxlint --type-aware`, zero warnings, with the size, depth, complexity, no-`any`, no-`!`, no-floating-promise and anti-stub budgets.
6. `lint:urls` — raw `http(s)://` literals in application source; `@saas/config` is the only allowed home.
7. `lint:structural` — `ast-grep`: no direct `fetch`, raw `process.env`, fake delay, TODO throw, empty catch, hand-written crypto, or `/`-prefixed route literal in `href`, `to`, `navigate()` and `redirect()`.
8. `lint:boundaries` — `dependency-cruiser`: deep-module, edge-safety and leaf-package rules.
9. `lint:duplication` — `jscpd` in strict mode, 70-token floor, zero duplication allowed.
10. `knip` — unresolved and unlisted dependencies; unused-export rules stay off while packages are stubs.
11. `test` — Vitest, including 200-case fast-check properties, `expect-type` signature tests, the docs contract, and the fixture harness that proves every guardrail fails on purpose.
12. `build` — API bundle, SPA and Astro output. It runs before Playwright so E2E exercises built output.
13. `test:e2e` — Playwright desktop Chrome and Pixel 7 projects against `apps/marketing/dist/client`, served by a dependency-free static server; one smoke spec, no `--pass-with-no-tests`.

The first entry points are placeholder shells, not product code: `apps/web/index.html` + `src/main.tsx`, and `apps/marketing/src/pages/index.astro`. They exist so the build gate is real; the PRD replaces them.

## Mutation audits

```bash
pnpm mutation          # auth + security
pnpm mutation:security
pnpm mutation:auth
```

Not part of `verify`: mutation testing audits whether the tests bite, it is not a second build. `mutation:auth` gates at 100%; `mutation:security` gates at 90% (currently 94.01% total). Reports land in `packages/*/reports/mutation/`, and the scheduled `Mutation` workflow runs both weekly. Test-only files are excluded from `mutate`.

## Dependency updates

Renovate replaces Dependabot. `renovate.json` uses `config:recommended` with semantic commits, family groups (Astro, Stryker, OpenTelemetry), a 3-day release age, at most 3 open PRs, a weekly Monday schedule, lockfile maintenance and OSV alerts. Regex managers track the five pins Dependabot could not see: `render.yaml` `NODE_VERSION`, `.node-version`, `engines.node`, workflow `node-version:` and the Compose Postgres tag. Only dev-only patch and digest updates may automerge, and only after the `verify` check passes.

`.github/renovate.yml` self-hosts Renovate because this account cannot grant repository admin for the Mend app; it needs a `RENOVATE_TOKEN` secret. OSV-Scanner stays as its own CI job and weekly run — Renovate reports what is outdated, OSV reports what is already vulnerable.

## Git hooks

`lefthook.yml` is the only hook runner. `pre-commit` runs gitleaks on staged files, Prettier and oxlint on staged files, syncpack, lint, URL scan, structural rules, duplication and boundaries **in parallel**. `pre-push` runs `typecheck` then `test` serially. `commit-msg` runs commitlint. `prepare` installs the hooks. `.gitattributes` forces LF so hook scripts keep a valid shebang on Windows. Husky and `lint-staged` are gone.

## Branches, Node and CI

Two long-lived branches. Every pull request targets `dev`; `dev` is where the build is proven. `dev` reaches `main` through a release pull request, and `main` is the only deploy target. Merges are squashed with a Conventional-Commits title. Direct pushes are a convention, not an enforced rule: GitHub Free on a private repository offers no protected branches or required reviewers, so access is the gate (ADR 0009). `workflow_dispatch` is the production gate.

Node is **26** — `.node-version`, `engines`, every workflow and `render.yaml` agree. `@types/node` follows it.

The gate is split by cost (D58):

- **Every pull request** — gitleaks, Conventional Commits, OSV advisories, format, syncpack, peers, lint, URLs, structural rules, duplication, boundaries, knip, production build and Playwright. No typecheck or test, except on `renovate/**` branches.
- **Before every push, on the machine** — `typecheck` and `test`, in `lefthook.yml`'s `pre-push`.
- **Monday and Thursday, 04:00 UTC** — the full thirteen-step `pnpm verify`, types and tests included (`weekly-verify.yml`).

A failed scheduled run opens exactly one issue naming both developers, linking the run and setting a seven-day deadline; later failures comment on that issue.

## Where the decisions live

- [docs/README.md](./docs/README.md) — index of the canonical docs and their versioned source files.
- `docs/ARCHITECTURE.md` — the only architecture document, human-facing.
- `.scratch/stack-reconciliation/decisions.md` — the decision log, with rationale.
- `docs/adr/` — immutable, hard-to-reverse decisions, including governance and the GitHub Free reality.
- `docs/runbooks/verify-gate.md` — the observed failure of each guardrail.
- `GLOSSARY-MAP.md` — one glossary per app and package.

## Status

Spec 1 (monorepo and quality scaffold) is closed as of 2026-11-20: the gate is executable, every rule has a failing fixture, and no product code exists yet. The domain is `example.com` until the real one is supplied. Owner actions still open: the second developer machine's Node version, the Renovate token, and the `DEVELOPERS` repository variable.
