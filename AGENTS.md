# Project

Link-in-bio SaaS monorepo. Three apps and eight packages (plus `packages/example`, a permanent template). No application code yet — every package `index.ts` is a placeholder and the product surface waits on the PRD.

## Repository map

| Path                    | Owns                                                                       |
| ----------------------- | -------------------------------------------------------------------------- |
| `apps/marketing`        | Astro site on Workers: landing, blog, public creator profile at `/@{slug}` |
| `apps/web`              | React SPA dashboard, static assets on Workers                              |
| `apps/api`              | Fastify API on Render; the only process with a Postgres connection         |
| `packages/config`       | Site, plans, routes, limits — leaf, read by everyone                       |
| `packages/api-contract` | oRPC + Zod contract, the only channel across the API boundary              |
| `packages/db`           | Drizzle schema and scoped query helpers                                    |
| `packages/auth`         | Better Auth configuration and session model                                |
| `packages/ui`           | shadcn/ui primitives and Tailwind tokens, source-only                      |
| `packages/email`        | Resend client and React Email templates                                    |
| `packages/security`     | Rate limiting, HMAC, crypto, SSRF guard                                    |
| `packages/errors`       | `AppError`, `safeFetch`, SQLSTATE mapping — leaf                           |

Each app and package has its own `README.md`, `AGENTS.md` and `GLOSSARY.md`. Read the local `AGENTS.md` before changing that directory. Every one carries `## What this package owns` and `## What it must never do`.

Packages are deep modules: see [packages/README.md](./packages/README.md) before adding or importing one. Entry points are package-root files; everything in a subfolder is private.

## The 15 rules

1. **Configuration.** No product name, URL, route, plan value, limit, reserved word, default or threshold is hardcoded. They live in `@saas/config`, the typed environment, or database settings.
2. **Text.** Every user-facing string comes from message files, never a component. Numbers, dates and plurals use `Intl`.
3. **Packages.** Import another package only through its root entry points. Internal packages are `@saas/*`. No relative imports across packages. No build step for internal packages.
4. **Errors.** Throw `AppError` with the shared vocabulary. Sanitize database errors before they reach a client.
5. **Outbound calls.** General calls use `safeFetch`; user-supplied URLs use `fetchUserUrl`. No other HTTP client.
6. **Email.** Every outbound email goes through the Messaging service. No other path sends email.
7. **Data.** Ids default to `uuidv7()` in Postgres; public short ids use `nanoid`. Every query is scoped to its owner, and a test fails on an unscoped query.
8. **Security.** Cryptography and randomness come from `node:crypto`, only through `@saas/security`. Never write your own. Never build a regex from user input. Every input has a maximum length.
9. **No stubs.** No mocks, placeholder data, fake endpoints or TODO code in production paths. A package declares `stub: true` until it is real.
10. **Tests.** Vitest for logic, real Postgres for database code, fast-check for rule-heavy logic, Playwright for flows. Test doubles only for third parties that cannot run in CI, and only MSW.
11. **Docs.** Update the `README.md`, `AGENTS.md` and `GLOSSARY.md` of every package or app you touch.
12. **Accessibility.** WCAG 2.2 AA, full keyboard use, visible focus, labelled controls, `prefers-reduced-motion` respected.
13. **Analytics.** Every significant action emits its event from the catalog.
14. **Scope.** Build only what the ticket lists. If something needed is missing or a decision is open, stop and record the question.
15. **Done.** `pnpm verify` passes, the acceptance list is true, and the ticket's tests exist and pass.

## Commands

Install and local services:

```bash
corepack enable
pnpm install                # installs Lefthook hooks through `prepare`
pnpm db:up / pnpm db:down   # local Postgres 18
pnpm dev                    # turbo dev, all three apps
```

The gate, then each check on its own:

```bash
pnpm verify                 # the full 13-step offline gate
pnpm format / pnpm format:check
pnpm syncpack:lint
pnpm peers check
pnpm typecheck
pnpm lint / pnpm lint:fix
pnpm lint:urls / pnpm lint:structural / pnpm lint:boundaries / pnpm lint:duplication
pnpm knip
pnpm test / pnpm test:watch / pnpm test:coverage
pnpm build
pnpm test:e2e
pnpm mutation               # Stryker: auth 100%, security 90%
```

## How to add a package

1. Copy `packages/example` to `packages/<name>`. The template is permanent — it is what the template test copies.
2. Rename the package in `package.json` to `@saas/<name>` and keep `exports` pointed at root files only. Add extra root files for extra entry points; never export a `lib/` path.
3. Extend `tsconfig.base.json` with an `include` of `*.ts`, `lib` and `tests`; strictness lives in the base config.
4. Update `README.md`, `AGENTS.md` and `GLOSSARY.md`. The README needs `## Entry points`; add `## Config keys` only if the source reads environment variables. AGENTS.md needs the two required headings.
5. Add `"stub": true` until the package has real behaviour.
6. Run `pnpm verify`.

## How to add a migration

Arrives with Spec 3. `packages/db` owns generated migrations; never hand-edit one, and never create a schema file outside that package. Migration scripts land with the first real schema, not before.

## How to add a message

Arrives with Spec 9. All user-facing text lives in message files owned by the i18n layer, never in a component. A new string is a data change, not JSX copy.

## How to add a config value

Decide first: a product value goes in `@saas/config`, a deployment value goes in the typed environment schema, a secret goes in the environment only. Never invent the value, a plan or a quota ahead of a decision. Name it once, add it to the relevant `GLOSSARY.md`, and keep it out of application literals.

## Stop and ask

When a decision is missing or a requirement is unclear, record it in `.scratch/stack-reconciliation/decisions_H.md` as an open item naming the ticket it blocks, and stop. Never hard-code a guess. When two documents disagree, the order is: decisions log, `docs/ARCHITECTURE.md`, `docs/saas/`, then the ticket.

## Flaky tests

Never re-run a test until it goes green (D63). Quarantine a flaky test the same day with an issue link in the test, and fix or delete it within five working days. One re-run is allowed only for a proven infrastructure failure — a runner timeout or a download outage, not a red assertion.

## Dependency intake

Every runtime dependency is justified in its pull request: (a) why neither the standard library nor an existing package does the job, (b) its bundle cost, (c) its maintenance signal. Licences MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC and 0BSD are allowed without comment; anything else needs a written exception. GPL tools are acceptable when they run as separate processes or in CI. The release-age quarantine stays on; `minimumReleaseAgeExclude` grows only for a deliberately pinned version. A same-day security patch may bypass it with a one-line exclusion and a note in the PR.

## Pins

- **Node 26**, pnpm 12.8.1. `engines`, `.node-version`, every workflow and `render.yaml` all say 26; do not lower a pin to make a machine work — upgrade the machine. `.npmrc` enables `engine-strict` only with that floor.
- **Branches:** `fix/`, `chore/` and `feat/` branches open only when a ticket needs them. Every pull request targets `dev`; `dev` is where the build is proven; a release pull request takes `dev` to `main`; `main` deploys. No direct pushes or force-pushes.
- **Gate split:** `typecheck` and `test` run in `lefthook.yml`'s `pre-push` and in the weekly full gate; every other check blocks the pull request. `pnpm verify` is still the full local gate.
- **Decisions:** the working log is `.scratch/stack-reconciliation/decisions_H.md`; the hard-to-reverse ones are promoted to `docs/adr/`. GitHub Free on this private repo cannot enforce a required check: governance is by single-owner access, recorded in ADR 0009.
- **Finish with `pnpm verify`**: all thirteen checks, every time.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles with label strings equal to their names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`, plus the categories `bug` and `enhancement`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: the root `GLOSSARY-MAP.md` indexes one `GLOSSARY.md` per app and package; system-wide decisions live in `docs/adr/`. See `docs/agents/domain.md`.
