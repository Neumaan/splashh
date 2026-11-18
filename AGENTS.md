# Project

Link-in-bio SaaS monorepo. Three apps and eight packages (plus `packages/example`, a template). No application code yet — every package `index.ts` is a placeholder and the product surface waits on a PRD.

## Repository map

| Path                    | Owns                                                                      |
| ----------------------- | ------------------------------------------------------------------------- |
| `apps/marketing`        | Astro site on Workers: landing, blog, public creator profile at `/{slug}` |
| `apps/web`              | React SPA dashboard, static assets on Workers                             |
| `apps/api`              | Fastify API on Render; the only process with a Postgres connection        |
| `packages/config`       | Site, plans, routes, limits — leaf, read by everyone                      |
| `packages/api-contract` | oRPC + Zod contract, the only channel across the API boundary             |
| `packages/db`           | Drizzle schema and scoped query helpers                                   |
| `packages/auth`         | Better Auth configuration and session model                               |
| `packages/ui`           | shadcn/ui primitives and Tailwind tokens, source-only                     |
| `packages/email`        | Brevo client and React Email templates                                    |
| `packages/security`     | Rate limiting, HMAC, crypto, SSRF guard                                   |
| `packages/errors`       | `AppError`, `safeFetch`, SQLSTATE mapping — leaf                          |

Each app and package has its own `README.md`, `AGENTS.md` and `GLOSSARY.md`. Read the local `AGENTS.md` before changing that directory.

Packages are deep modules: see [packages/README.md](./packages/README.md) before adding or importing one. Entry points are package-root files; everything in a subfolder is private.

## Rules

- **No application code until the PRD lands.** Do not invent page fields, link fields, plans, limits or routes.
- **Config-driven.** Anything a product decision can change lives in `packages/config`; no literal URLs or quotas elsewhere.
- **Boundaries are enforced**, not advisory: `.dependency-cruiser.cjs` plus `.oxlintrc.json`. Only `apps/api` may import `@saas/db`.
- **TypeScript 7** (`tsc`), full strict config, type-aware `oxlint`. Do not reintroduce ESLint — it cannot load against TS 7.
- **`ky` is the HTTP client.** Never replace it with native `fetch`.
- **Finish with `pnpm verify`**: typecheck, lint, boundaries, knip, tests.

## Pins

- **Node 26**, pnpm 12.8.1. `engines`, `.node-version`, every workflow and `render.yaml` all say 26; do not lower a pin to make a machine work — upgrade the machine.
- **Branches:** pull request → `dev` → release pull request → `main`. `main` deploys; `dev` is where working is proven. No direct pushes, one approval, squash merge, Conventional Commits.
- **Gate split:** `typecheck` and `test` run in `.husky/pre-push` and in the weekly full gate; every other check blocks the pull request. `pnpm verify` is still the full local gate.
- **Decisions:** the working log is `.scratch/stack-reconciliation/decisions.md`; the hard-to-reverse ones are promoted to `docs/adr/`.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles with label strings equal to their names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`, plus the categories `bug` and `enhancement`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: the root `GLOSSARY-MAP.md` indexes one `GLOSSARY.md` per app and package; system-wide decisions live in `docs/adr/`. See `docs/agents/domain.md`.
