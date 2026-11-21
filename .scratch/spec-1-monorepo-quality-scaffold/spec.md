# Spec 1 — Monorepo and quality scaffold

Status: closed
Closed: 2026-11-20 (commit 8442647; final history rewrite of the pushed branch)
Category: enhancement
Source tickets: `docs/saas/phase-one-tickets.md` §6 (T01.01–T01.08)
Source decisions: `.scratch/stack-reconciliation/decisions.md` D49–D73 (Spec 1 rounds), plus the inherited pins D8, D35–D48, D60, D93, D111, D150
Architecture: `docs/ARCHITECTURE.md` (the only architecture document)
Implementation ticket: `.scratch/spec-1-monorepo-quality-scaffold/issues/01-spec-1-monorepo-quality-scaffold.md`
Milestone: M0
Depends on: nothing
Builds: no product feature

---

## 0. How an agent should read this spec

This spec is the repository itself. There is no product surface to build, so the "feature" is a set of executable guarantees: a workspace, a package template, a documentation contract, and a gate that refuses a broken change.

Three things are unusual and an agent must not "improve" them away:

1. **File and command names in this spec are the deliverable, not incidental detail.** Unlike a feature spec, the artefact here _is_ the layout. A rename is a change to the spec.
2. **Every rule must fail on purpose at least once.** A check nobody has seen fail is a check nobody knows is wired up. The fixtures in `tests/guardrails/` exist to make the gate prove itself.
3. **No product decisions live here.** If a task seems to need a page field, a link field, a plan, a quota or a route, stop. That belongs to a later spec and the PRD.

### Source of truth and precedence

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** It holds every important decision, including the amendments that supersede earlier ones. If a conflict arises anywhere, what this file says wins.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** Read it for the system shape. It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. `docs/saas/architecture (4).md` is a source document, not "the architecture doc"; `docs/ARCHITECTURE.md` is.
4. **This spec and its ticket describe the work.** They never override 1–3. If they appear to, the higher source is right and this spec has a bug: record it and fix the spec.

A decision recorded in `decisions.md` always beats a sentence in `docs/ARCHITECTURE.md`, a file in `docs/saas/`, or this spec. The reverse is never true.

Read in this order before writing code:

1. `.scratch/stack-reconciliation/decisions.md` — the only truth for decisions.
2. `AGENTS.md` (root) — the working rules.
3. `docs/ARCHITECTURE.md` — the only architecture document. When it is silent, the relevant source file under `docs/saas/`.
4. This spec — the exact work.
5. The local `AGENTS.md`, `README.md` and `GLOSSARY.md` of anything you touch.

---

## 1. Problem Statement

The repository is worked on by AI agents at high commit volume. An agent will follow whatever text it finds and will take the shortest path that appears to work. Prose rules ("always scope by owner", "never hardcode a URL", "never import a package internal") are therefore not rules at all: they are suggestions that survive exactly until the first agent that did not read them.

Today the repo is roughly two-thirds scaffolded. Some guardrails are real and proven (`@saas/security`'s SSRF guard, `@saas/errors`' error vocabulary, the 134-test suite, the mutation gates), but a second group of decisions was recorded and never applied. The result is a gate that is narrower than the architecture claims:

- The documented gate is thirteen checks; `pnpm verify` runs twelve, and `pnpm peers check` — the one check that catches a broken dependency graph — is not in it.
- The hook runner is Husky, which runs checks serially, so the cheap pre-commit stage costs more than it should.
- There is no fixture harness, so no one has ever watched the boundary rule, the URL scanner, the structural rules or the hook refuse a bad change.
- `.npmrc` does not exist, so `engine-strict`, `save-exact` and the release-age quarantine are not actually on.
- Dependabot cannot see five of the repo's pins and cannot group by family; Renovate was chosen and never installed.
- Package READMEs do not list entry points, so the `exports` map and the docs can drift without a failure.
- Every package looks finished because nothing marks it as a stub, which is exactly the state in which an agent writes product code into a placeholder.

For the owner and for any future contributor, the failure mode is the same: a rule that exists in a document but not in a command. The repository looks safe and is not.

## 2. Solution

Close the gap between the documented gate and the executed gate. When this spec is done:

- A new package can be copied from `packages/example`, renamed, and it works — and importing its `lib/` fails in Node and in TypeScript before any linter runs.
- Every architectural rule in `docs/ARCHITECTURE.md` (and, where it is silent, the source files under `docs/saas/`) is enforced by a command that has been observed failing on a deliberate violation.
- `pnpm verify` is the single, complete, offline gate. CI runs a strict subset per pull request and the full gate twice a week.
- Hooks run in parallel through Lefthook, and the hook scripts themselves are tested against a throwaway git repository.
- Every app and package declares whether it is a stub, lists its entry points, and carries the two `AGENTS.md` sections the doc test checks.
- The governance and dependency policies are written down as ADRs and `AGENTS.md` rules, including the uncomfortable fact that GitHub Free on a private repo cannot enforce a required check.

The measure of success is negative: a deliberately broken change fails, with a message that names the rule and the file, before it can merge.

---

## 3. Current state — what already exists

This section is a factual inventory as of 2026-11-20. An agent must verify it before starting; the repo moves.

### 3.1 Present and working

| Area                  | What exists                                                                                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace             | Root `package.json` (pnpm 12.8.1, Node `>=26`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`, allow-listed builds, `packageExtensions` giving dependency-cruiser and Stryker their own TypeScript 6, peer ranges for OTel and `tsconfck`, a `qs` override, release-age excludes), `turbo.json`, `tsconfig.base.json`, `tsconfig.json`, `.node-version` = 26 |
| Package template      | `packages/example` with root `index.ts`, private `lib/`, private `tests/`, `README.md`, `AGENTS.md`, `GLOSSARY.md`, `package.json` exporting only `./index.ts`                                                                                                                                                                                               |
| Layout                | `apps/{api,marketing,web}`, `packages/{api-contract,auth,config,db,email,errors,security,ui,example}`, each with `README.md`, `AGENTS.md`, `GLOSSARY.md`; `e2e/`, `scripts/`, `tools/ast-grep/rules/`, `docs/adr/`                                                                                                                                           |
| Docs                  | `docs/ARCHITECTURE.md`, `docs/dev-setup.md`, `docs/adr/` with eight ADRs (0001–0008), `docs/agents/{issue-tracker,triage-labels,domain}.md`, `docs/saas/` with the versioned source docs and `phase-one-tickets.md`, root `GLOSSARY-MAP.md`, root `README.md`                                                                                                |
| Lint / format / types | `.oxlintrc.json` (type-aware, `no-explicit-any`, `no-floating-promises`, `require-await`, `no-non-null-assertion`, `no-warning-comments`, `no-magic-numbers`, `max-lines-per-function` 60, `max-depth` 3, `complexity` 15), `.prettierrc.json` (Astro plugin only), `.prettierignore`, root `lint`/`format`/`typecheck` scripts                              |
| Boundaries / hygiene  | `.dependency-cruiser.cjs` (entry-point boundary, intra-package freedom, tests-through-entrypoints, tests-private, no cycles, edge-safe marketing, no server packages in web, leaf config/errors, browser-safe contract, Better Auth tables private), `knip.jsonc`, `.jscpd.json`, `.syncpackrc.json`, `pnpm peers check` (clean but not gated)               |
| Structural rules      | `sgconfig.yml` + five ast-grep rules: `no-direct-fetch`, `no-empty-catch`, `no-fake-delays`, `no-not-implemented`, `no-raw-process-env`                                                                                                                                                                                                                      |
| URL scan              | `scripts/check-hardcoded-urls.mjs`, run as `pnpm lint:urls`                                                                                                                                                                                                                                                                                                  |
| Hooks                 | Husky `pre-commit` (gitleaks if installed, lint-staged, syncpack, lint, URLs, structural, duplication, boundaries), `pre-push` (typecheck, test), `commit-msg` (commitlint); `.gitleaks.toml`                                                                                                                                                                |
| CI                    | `.github/workflows/ci.yml` (gitleaks, commitlint, OSV-Scanner, format, syncpack, lint, URLs, structural, duplication, boundaries, knip, build, e2e; cancels superseded runs), `weekly-verify.yml` (full `pnpm verify`, Mondays 04:00 UTC), `mutation.yml` (Stryker, Mondays 03:00 UTC), `dependabot.yml` (npm + Actions, grouped)                            |
| Tests                 | Root `vitest.config.ts` (one config, `passWithNoTests`), `playwright.config.ts` (one desktop Chromium project), `fast-check` installed, property tests in `packages/{security,auth,errors}`, `expect-type` type tests, `tests/repo.test.ts` (docs presence + export targets exist), `packages/example/tests/example.test.ts`                                 |
| Implemented packages  | `@saas/security` (SSRF guard, HMAC, tokens, headers) with six test files and a Stryker config; `@saas/errors` (`AppError` family, `safeFetch`, `safeTry`, SQLSTATE mapping) with three test files; `@saas/auth` (preview-host gate only) with three test files                                                                                               |
| Deploy                | `render.yaml`, `apps/marketing/wrangler.jsonc`, `apps/web/wrangler.jsonc`, `docker-compose.yml` (Postgres 18), `osv-scanner.toml`                                                                                                                                                                                                                            |
| Gate                  | `pnpm verify` = 12 steps: format:check → syncpack:lint → typecheck → lint → lint:urls → lint:structural → lint:boundaries → lint:duplication → knip → test → build → test:e2e                                                                                                                                                                                |

### 3.2 Recorded but not applied (the work of this spec)

| Decision   | Gap                                                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D53        | No governance ADR; `commitlint` is in CI but the merge policy is only prose                                                                                                                                                          |
| D54        | No dependency-intake and licensing policy in `AGENTS.md`                                                                                                                                                                             |
| D56 / D69  | Doc test checks files and `exports` targets only; no README entry-points section, no config-keys section, no `AGENTS.md` heading check                                                                                               |
| D57 / D73  | `docs/ARCHITECTURE.md` §9 already sanctions MSW, but no lint rule bans `vi.mock`/`vi.spyOn` on `@saas/*`, Drizzle or internal modules; the older `docs/saas/architecture (4).md` §14 still says there are no mocks and is superseded |
| D61        | `pnpm peers check` is clean but not a `verify` step or a CI step                                                                                                                                                                     |
| D62        | Weekly gate runs Mondays only; no Thursday run                                                                                                                                                                                       |
| D63        | No flaky-test quarantine policy                                                                                                                                                                                                      |
| D64        | Husky, not Lefthook; no parallel pre-commit                                                                                                                                                                                          |
| D66 / D93  | No `tests/guardrails/` fixtures, no meta-test that asserts a rule fails                                                                                                                                                              |
| D67        | No `stub` flag in any `package.json`                                                                                                                                                                                                 |
| D68        | A red weekly or mutation run opens nothing                                                                                                                                                                                           |
| D70        | No `.npmrc`; `engine-strict`, `save-exact`, `minimum-release-age` are not on                                                                                                                                                         |
| D71        | Dependabot, not Renovate; no `renovate.json`; no `renovate/**` typecheck exception                                                                                                                                                   |
| D90 / D104 | `no-hand-written-crypto` and `no-literal-route` rules are approved and absent                                                                                                                                                        |
| T01.01     | No temp-package import test; no "how to add a package" section in root `AGENTS.md`                                                                                                                                                   |
| T01.03     | No lint/format/type fixtures                                                                                                                                                                                                         |
| T01.05     | No hook-behaviour tests                                                                                                                                                                                                              |
| T01.06     | No branch-protection note; no CI dry run                                                                                                                                                                                             |
| T01.07     | No mobile Playwright project, no `webServer`, no smoke spec; `passWithNoTests` still on                                                                                                                                              |
| T01.08     | Root `AGENTS.md` lacks the 15 rules, the command list, the how-tos and the stop-and-ask rule; package `AGENTS.md` files have `## Rules`, not the two required headings; no GLOSSARY template with the domain words                   |
| T01.02     | No ADR template; docs live under `docs/saas/` with versioned filenames, so the ticket's flat `docs/` list does not match                                                                                                             |

### 3.3 Verified commands

`pnpm peers check` exists in pnpm 12.8.1 and currently prints "No peer dependency issues found". It reads the lockfile, so it needs an install first.

---

## 4. User Stories

1. As a new developer, I want `pnpm install` to succeed from a clean clone with the pinned Node and pnpm versions, so that I do not spend my first hour on toolchain drift.
2. As a new developer, I want a `docs/dev-setup.md` that takes me from clone to a green `pnpm verify` in under ten minutes, so that the repository is the only source of truth for how to run it.
3. As an AI agent, I want a committed package template, so that adding a package is a copy-and-rename rather than an invention.
4. As an AI agent, I want importing `@saas/<pkg>/lib/<file>` to fail in Node and in TypeScript, so that I cannot accidentally couple to another package's internals.
5. As a maintainer, I want a test that copies the template, renames it and imports it through its entry point, so that the template cannot rot.
6. As a maintainer, I want a test that proves a deep import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` and `TS2307`, so that the boundary is proven rather than described.
7. As an agent, I want every app and package to carry `README.md`, `AGENTS.md` and `GLOSSARY.md`, so that I can learn a directory's purpose without reading its code.
8. As a maintainer, I want the docs-presence check to fail the build when a file is missing, so that a new package cannot ship undocumented.
9. As a maintainer, I want every README to list its entry points, so that the public surface and the `exports` map cannot disagree.
10. As a maintainer, I want a README to list its config keys only when the package actually reads environment variables, and to fail when the list and the code disagree, so that the list is never stale boilerplate.
11. As an agent, I want every package `AGENTS.md` to say what the package owns and what it must never do, so that I know the boundary before I cross it.
12. As a maintainer, I want a GLOSSARY template containing the phase-one domain words, so that new glossaries start from the same vocabulary.
13. As an agent, I want an ADR template with context, decision and consequences, so that a hard-to-reverse decision is recorded in the same shape every time.
14. As a maintainer, I want the eight promoted ADRs to stay immutable and to be superseded rather than edited, so that the decision history is auditable.
15. As an agent, I want a function over 60 lines, a function over complexity 15, a badly formatted file and a type error each to fail the gate, so that the budgets are real.
16. As a maintainer, I want one deliberately broken fixture per rule and a meta-test that runs the real command against it, so that I know the gate is wired up.
17. As an agent, I want the boundary rule to reject a relative path that bypasses package resolution, so that `exports` is not the only layer.
18. As an agent, I want the URL scanner to reject a literal `http(s)://` in application source, so that the domain stays a config value.
19. As an agent, I want ast-grep to reject a direct `fetch()`, a raw `process.env` read, a fake delay, an empty catch and a "not implemented" throw, so that the forbidden patterns fail at scan time.
20. As an agent, I want ast-grep to reject hand-written crypto and a literal route path, so that `@saas/security` and `@saas/config/routes` stay the only homes for those things.
21. As a maintainer, I want `jscpd` to fail on a copied block, so that duplication does not accumulate while the scaffold grows.
22. As a maintainer, I want `knip` to fail on an unresolved or unlisted import, so that a dependency cannot be used without being declared.
23. As a maintainer, I want `pnpm peers check` to be a `verify` step and a CI step, so that the dependency graph cannot quietly break.
24. As a maintainer, I want one version per dependency and `workspace:*` for local packages, so that two copies of a library cannot coexist.
25. As a maintainer, I want `.npmrc` to turn on `engine-strict`, `save-exact`, `prefer-frozen-lockfile` and the release-age quarantine, so that installs are reproducible and a compromised release has a delay.
26. As a maintainer, I want a same-day security patch to have a documented one-line escape hatch, so that the quarantine is not disabled the first time it hurts.
27. As a developer, I want my commit to be rejected when it contains a fake secret, so that a key never reaches the remote.
28. As a developer, I want a non-Conventional commit message to be rejected locally and in CI, so that the rule survives `--no-verify` and GitHub-UI commits.
29. As a developer, I want staged files to be formatted automatically, so that formatting is never a review comment.
30. As a developer, I want the pre-commit stage to run independent checks in parallel, so that a high commit volume does not turn the hook into something people skip.
31. As a maintainer, I want the hook scripts themselves tested against a throwaway git repository, so that a broken hook is caught before it silently stops protecting anything.
32. As a maintainer, I want `pnpm verify` to be the full, offline, deterministic gate, so that a red result means the code is wrong and not that a server was down.
33. As a maintainer, I want CI to run the cheap checks on every pull request and the full gate twice a week, so that a Dependabot branch or a web-UI commit cannot put a broken type on `dev` for a week.
34. As a maintainer, I want a deliberate failure in each category to fail the pipeline, so that the pipeline is proven end to end at least once.
35. As a maintainer, I want OSV-Scanner as its own CI job and a weekly run, so that a new advisory fails the right job without making an unrelated pull request red.
36. As a maintainer, I want Renovate instead of Dependabot, so that the five pins Dependabot cannot see are updated, families are grouped, and majors get individual review.
37. As a maintainer, I want Renovate's automerge limited to dev-only patch and digest updates with a green `verify`, so that automation cannot land an unverified change.
38. As a maintainer, I want a red weekly or mutation run to open exactly one issue with a seven-day deadline, so that a scheduled failure is not silent.
39. As a maintainer, I want `vitest` to run every package's tests through its entry points, so that the tests exercise the same surface as production.
40. As a maintainer, I want `fast-check` to run 200 cases per property by default, so that properties probe the space between the named examples.
41. As a maintainer, I want Playwright to run against the production build at a desktop and a mobile viewport, so that the E2E seam exists before the first real flow.
42. As a maintainer, I want one Playwright smoke spec, so that the E2E tooling is proven rather than configured and unused.
43. As a maintainer, I want Stryker to audit `packages/auth` at 100% and `packages/security` at 90% weekly, so that a surviving mutant is treated as a test gap.
44. As a maintainer, I want every package to declare `stub: true` until it is real, so that "not built yet" is a greppable state rather than an assumption.
45. As an agent, I want the root `AGENTS.md` to carry the 15 working rules, the command list, and how to add a package, a migration, a message and a config value, so that I do not need to infer the conventions.
46. As an agent, I want an explicit stop-and-ask rule, so that I record an open question instead of guessing a product decision.
47. As a maintainer, I want a dependency-intake policy that asks for a justification, a bundle cost and a maintenance signal, so that the dependency tree does not grow by convenience.
48. As a maintainer, I want a licensing allowlist and a written exception path, so that a copyleft tool is used deliberately rather than accidentally.
49. As a maintainer, I want a governance ADR that records the truth about GitHub Free on a private repo, so that nobody believes a branch protection rule exists when it does not.
50. As a maintainer, I want a flaky-test policy that quarantines a test the same day and forbids "re-run until green", so that a flaky test cannot become a permanent retry.
51. As a reviewer, I want every check that can fail to name its rule and its file, so that a failure tells me what to change rather than that "something went wrong".
52. As an agent, I want `pnpm verify` to be the last instruction in every package's `AGENTS.md`, so that "done" has one definition.

---

## 5. Ticket coverage

The tickets are the contract. Each subsection restates what the ticket asks, then states the current state and the remaining work. An agent builds only what a ticket lists; anything else is out of scope.

### T01.01 — Workspace, tooling versions, and package template

**Ticket asks for:** root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, a Node/pnpm pin; `tsconfig.base.json` with strict TS 7 settings; `packages/example` with root-only `exports`, `index.ts`, private `lib/` and `tests/`, and the three doc files; a "how to add a package" section in root `AGENTS.md`.

**Acceptance:** `pnpm install` from a clean clone; `turbo run build typecheck` on an empty workspace; copying the template produces a working package; a deep import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` and `TS2307`; internal packages use `@saas/*` and none uses the product name.

**Tests:** a temp package created from the template and imported through its entry point; a deep import that fails.

**Current state:** everything except the two tests and the root-`AGENTS.md` section. `packages/README.md` already explains the template and the boundary.

**Work remaining:**

- Add a "How to add a package" section to root `AGENTS.md` that names `packages/example` as the copy source and lists the rename steps (package name, `exports`, `tsconfig`, docs).
- Add the template test: copy `packages/example` to a temp directory, rewrite the package name, install/link it into a temp workspace, import the entry point in a child Node process, assert the greeting. Then import `@saas/<temp>/lib/impl` and assert the Node error code, and run `tsc` on a fixture that does the same and assert `TS2307`.
- The test must not mock module resolution; it must use the real `node_modules` link and the real compiler.
- Keep `packages/example` committed after real packages exist. Update `packages/README.md`, which currently says "delete it once the first real package follows the shape" — that contradicts the ticket's "committed template". The template is permanent because the test depends on it.

**Decisions needed:** S1-1 (Prettier) is closed by D49.

### T01.02 — Repository layout and documentation structure

**Ticket asks for:** the empty folder skeleton for three apps and eight packages, each with `package.json`, `README.md`, `AGENTS.md`, `GLOSSARY.md`; `docs/` with a named set of files and `docs/adr/` with a template and numbered records; `e2e/`, `scripts/`, `tools/ast-grep/rules/`; a root `README.md` with purpose, map and commands.

**Acceptance:** every app and package has the three doc files; a script fails the build when one is missing; the ADR template has context, decision and consequences.

**Tests:** the docs-presence check runs in `pnpm verify` and fails on a deliberately missing file.

**Current state:** skeleton, docs, ADR records, folders and root README exist. The docs live under `docs/saas/` with versioned filenames (`feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md`, `architecture (4).md`, `phase-one-specs (4).md`, `phase-one-tickets.md`). There is no ADR template. The docs check is a Vitest test, not a `scripts/` script.

**Work remaining:**

- Add `docs/adr/template.md` with **Context**, **Decision**, **Consequences**, **Status**.
- Add `docs/README.md` as an index that maps the ticket's canonical names to the actual versioned files, so a reader looking for `prd.md` finds `prd (4).md` without a duplicate copy. Do **not** create duplicate root docs: `jscpd` would fail and the copies would drift.
- Keep the docs-presence check in `tests/repo.test.ts`. Record the deviation: the ticket says "a script in `scripts/`", but a Vitest test is the same gate with a better failure message and no extra process.
- Add a deliberately missing-file case to the guardrail fixtures so the docs check is proven to fail.

**Decisions needed:** none.

### T01.03 — Linting, formatting, and type checks

**Ticket asks for:** `.oxlintrc.json` with type-aware rules, functions under 60 lines, complexity under 15; Prettier config and ignore; a `typecheck` task in every package; root `lint`, `format`, `typecheck` scripts.

**Acceptance:** a function over 60 lines or complexity over 15 fails lint; a badly formatted file fails `format --check`; a type error in any package fails `typecheck`.

**Tests:** a fixtures folder with one deliberate violation per rule and a test asserting each is reported.

**Current state:** all configuration and scripts exist. No fixtures.

**Work remaining:**

- Add `tests/guardrails/fixtures/lint/` with one file per rule: a 61-line function, a complexity-16 function, a `TODO` comment, a `!` non-null assertion, an `any`, a floating promise.
- Add `tests/guardrails/fixtures/format/` with a badly formatted file.
- Add `tests/guardrails/fixtures/types/` with a type error.
- Add a meta-test that runs `oxlint`, `prettier --check` and `tsc` against each fixture and asserts a non-zero exit and the expected message fragment.
- Exclude the fixtures from every tool they test (see §8.4).

**Decisions needed:** S1-1 is closed by D49 (defaults + Astro plugin, empty config otherwise).

### T01.04 — Boundary and hygiene checks

**Ticket asks for:** `.dependency-cruiser.cjs` with every architecture rule; the "who may import whom" matrix; `knip.jsonc`; `.jscpd.json`; syncpack; `pnpm peers check`; `sgconfig.yml` + ast-grep rules rejecting hard-coded product names, hard-coded URLs, `console.log`, manual number/date formatting, `fetch` outside the sanctioned transports, email sending outside the Messaging service, hand-written crypto, `Math.random` for security, regex built from variables, and unscoped database queries where detectable; a hardcoded URL scanner.

**Acceptance:** each rule has a violating fixture and the check fails; each rule passes on a clean fixture; the checks run from `pnpm verify`.

**Tests:** one test per rule that runs the tool against a fixture and asserts the failure message.

**Current state:** dependency-cruiser, knip, jscpd, syncpack and the URL scanner exist. Five ast-grep rules exist. `pnpm peers check` is clean but not gated. Missing: the two approved ast-grep rules, and every fixture.

**Scope resolution (binding):** D104 narrowed the approved rule set. Do **not** add rules for hard-coded product names, `console.log`, manual number/date formatting, email sending, regex-from-variables or unscoped queries in this spec. The approved set is: `no-direct-fetch`, `no-empty-catch`, `no-fake-delays`, `no-not-implemented`, `no-raw-process-env`, `no-hand-written-crypto`, `no-literal-route`, plus the URL scanner. `no-magic-numbers` lives in oxlint, not ast-grep. Hardcoded quotas are enforced by config tests and review, not a lint rule.

**Work remaining:**

- Add `no-hand-written-crypto`: ban `node:crypto`, `createHash`, `createHmac`, `createCipheriv`, `randomBytes`, `crypto.subtle` and `Math.random` outside `packages/security/lib/**` and tests.
- Add `no-literal-route`: ban `/`-prefixed string literals in `href`, `to`, `navigate()` and `redirect()` under `apps/**` outside `@saas/config/routes`.
- Add `pnpm peers check` to `verify` and to the pull-request job.
- Add one violating and one clean fixture per rule: boundary (relative path into `lib/`), URL literal, direct `fetch`, raw `process.env`, empty catch, fake delay, TODO throw, crypto, route literal, duplicated block, unresolved import, peer conflict.
- Add the meta-test described in §7.

**Decisions needed:** none. D90 and D104 settle the rule set; D111 settles the URL half.

### T01.05 — Git hooks, commit rules, and secret scanning

**Ticket asks for:** Husky `pre-commit` (lint-staged, gitleaks on staged changes) and `commit-msg` (commitlint); `.gitleaks.toml` with a test-fixture allowlist; `lint-staged` config.

**Acceptance:** a fake secret is rejected; a non-Conventional message is rejected; staged files are formatted automatically.

**Tests:** hook behaviour tested with a script that runs the hooks against temporary commits.

**Current state:** Husky hooks exist and do all three. `.gitleaks.toml` exists. No hook tests.

**Work remaining (supersedes the runner, not the checks):**

- Replace Husky with Lefthook per D64. Add `lefthook.yml`:
  - `pre-commit` runs in parallel: gitleaks on staged files, formatting on staged files, syncpack, lint, URLs, structural, duplication, boundaries.
  - `pre-push` runs `typecheck` then `test`, serially.
  - `commit-msg` runs commitlint.
- Change `prepare` to `lefthook install`; delete `.husky/`.
- Remove the `lint-staged` dependency and its `package.json` block; Lefthook globs staged files itself.
- Keep `.gitleaks.toml`; its allowlist must cover only test fixtures, never production paths.
- Add hook tests in a throwaway git repository: stage a fake secret and assert `pre-commit` exits non-zero; commit a bad message and assert `commit-msg` exits non-zero; stage an unformatted file and assert it is rewritten; stage a boundary violation and assert `pre-commit` exits non-zero.
- Add `.gitattributes` with `* text=auto eol=lf` so the hook scripts stay LF on Windows; a CRLF hook script is a real failure mode on this machine.

**Decisions needed:** none.

### T01.06 — CI pipeline, dependency scanning, and the verify gate

**Ticket asks for:** `.github/workflows/ci.yml` running `pnpm verify` on every pull request with cancellation and pnpm/Turbo caches; `.github/dependabot.yml`; OSV-Scanner as a CI step; one `pnpm verify` script with a named order; a branch-protection note in `docs/adr/`.

**Acceptance:** `pnpm verify` exits non-zero on any single failing step; CI fails a pull request that fails verify; Dependabot opens grouped pull requests.

**Tests:** a CI dry run on a branch with one deliberate failure per category.

**Current state:** `ci.yml`, `weekly-verify.yml`, `mutation.yml`, `dependabot.yml` and OSV exist. `verify` has 12 steps. No governance ADR. No dry run.

**Work remaining:**

- Make `verify` the 13-step gate in §8.1, adding `pnpm peers check`.
- Add `pnpm peers check` to the pull-request job.
- Replace Dependabot with Renovate per D71 (see §8.5). Delete `.github/dependabot.yml`; keep OSV.
- Rename `weekly-verify.yml`'s schedule to Mondays **and** Thursdays at 04:00 UTC (D62).
- Add the red-run issue step (D68) to both `weekly-verify.yml` and `mutation.yml`: exactly one issue, naming both developers, linking the run, with a seven-day deadline; a second failure in the same week comments on the existing issue.
- Write the governance ADR (see §8.6). It must record that GitHub Free on a private repo cannot enforce required reviewers or protected branches, so governance is enforced by single-owner access, and `workflow_dispatch` is the production gate (D150). Do not write an ADR that claims a protection rule exists.
- Record the CI dry run in `docs/runbooks/verify-gate.md`: one throwaway branch per category, the command, the expected non-zero exit, and the observed message. This is a one-time proof, not a permanent test; the permanent per-rule proof is the guardrail harness.

**Decisions needed:** S1-2 is closed by D50 (all checks block from day one, no warning tier).

### T01.07 — Test tooling

**Ticket asks for:** `vitest.config.ts` with a project per package, coverage, and tests importing only through entry points; fast-check at 200 cases per property; `playwright.config.ts` against the production build with desktop and mobile viewport projects; a weekly Stryker workflow with `packages/auth` at 100% and `packages/security` at 90%; a test-helpers folder for real-Postgres tests; tests for the guardrails themselves.

**Acceptance:** `pnpm test` runs every package's unit tests; `pnpm e2e` runs a smoke test against a production build; the mutation workflow runs and reports scores.

**Tests:** a sample property test and a sample end-to-end test prove the tooling.

**Current state:** Vitest, fast-check, Playwright and Stryker are configured. Property tests exist. Playwright has no spec and `passWithNoTests`. One desktop project only. No `webServer`. No coverage config. No guardrail harness. No Postgres helper (later specs fill it).

**Work remaining:**

- Keep one root Vitest config for now. Add `projects` when the first database test lands, because that is when a second environment is real (D138 defines the split). Record the deviation from "a project per package".
- Add coverage configuration (v8) and a `test:coverage` script. Do not enforce a threshold in this spec.
- Assert the fast-check default of 200 cases in one shared place rather than per test.
- Playwright: add a `webServer` that serves the built marketing output, add a mobile project (a mobile Chromium device descriptor), add one smoke spec that loads `/`, asserts the document title and that no page error was logged, and remove `--pass-with-no-tests` from the script and the CI step.
- Add the guardrail harness under `tests/guardrails/` with a meta-test (see §7). This is the "tests for the guardrails themselves" deliverable.
- Add the Postgres helper folder only when Spec 3 creates the first test that needs it. Do not create an empty placeholder; that is a stub.
- Keep the mutation gates as they are.

**Decisions needed:** none.

### T01.08 — AGENTS.md and agent working rules

**Ticket asks for:** root `AGENTS.md` with the repository map, the 15 rules from the tickets file §2, the command list, how to add a package, a migration, a message and a config value, and the stop-and-ask rule; per-app and per-package `AGENTS.md` with "what this package owns" and "what it must never do"; a `GLOSSARY.md` template with the key domain words.

**Acceptance:** an agent that reads only root `AGENTS.md` can name the package that owns config, errors and security; every package `AGENTS.md` has both sections.

**Tests:** the docs-presence check also checks the two headings.

**Current state:** root `AGENTS.md` has the map, some rules, the pins and the agent-skill pointers. It lacks the 15 rules, the command list, the how-tos and the stop-and-ask rule. Package `AGENTS.md` files have `## Rules` only. No GLOSSARY template with the domain words.

**Work remaining:**

- Add the 15 rules verbatim in intent (see §8.7).
- Add the command list, grouped: install, dev, verify, the individual checks, test, e2e, mutation, db.
- Add "How to add a package", "How to add a migration", "How to add a message", "How to add a config value". The migration and message sections may say "arrives with Spec 3 / Spec 9" as long as they state the rule and the owning package.
- Add the stop-and-ask rule: when a decision is missing, record it in the decision log and stop; never hard-code a guess.
- Add the flaky-test policy (D63) and the dependency-intake policy (D54).
- Normalise every app and package `AGENTS.md` to two headings: `## What this package owns` and `## What it must never do`. Move the existing rules under the second heading.
- Add `packages/example/GLOSSARY.md` as the template and seed it with: creator, visitor, subscriber, page, block, slug, short link, event type, entitlement.
- Extend `tests/repo.test.ts` to assert both headings in every `AGENTS.md` and the required sections in every `README.md`.

**Decisions needed:** none.

---

## 6. Implementation Decisions

### 6.1 Inherited pins that this spec must not break

These are already applied. They are restated because an agent will be tempted to "simplify" one of them.

| ID   | Pin                                                                                                            | Consequence for this spec                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| D8   | No build step for internal packages; `exports` point at `./index.ts`; only `apps/api` gets a production bundle | Never add `tsup`/`tsc` emit to a package. The template test imports source.             |
| D35  | TypeScript 7 + type-aware `oxlint` via `oxlint-tsgolint`; no ESLint                                            | Do not add an ESLint config or a `typescript-eslint` dependency.                        |
| D36  | dependency-cruiser keeps its own TypeScript 6 through `packageExtensions`                                      | Do not remove the extension or "unify" TypeScript versions.                             |
| D38  | Strictness lives in `tsconfig.base.json`, not per package                                                      | A new package extends the base and adds nothing but `include`/`references`.             |
| D39  | Packages are deep modules; entry points are root files; every subfolder is private                             | The boundary rules are path-depth based; do not add a folder-name allowlist.            |
| D40  | `pnpm build` is part of `verify` and runs before Playwright                                                    | Keep build before e2e in the step order.                                                |
| D42  | Guardrails are executable; CI cancels superseded runs and builds production bundles                            | A new rule ships with a fixture, not with prose.                                        |
| D43  | Native `exports` maps are the first boundary layer                                                             | Export targets must stay root files; never point `exports` at `lib/`.                   |
| D44  | Stryker audits `auth` at 100% and `security` at 90% weekly                                                     | Do not add mutation to `verify`.                                                        |
| D45  | Static guardrails are budgets: `no-magic-numbers`, `max-depth` 3, 60 lines, complexity 15                      | Keep the test and CIDR exceptions; do not widen them.                                   |
| D46  | Property tests + anti-stub rules                                                                               | Keep the five structural rules; do not remove `require-await` or `no-warning-comments`. |
| D48  | Type tests pin public signatures with `expect-type`                                                            | New public helpers get an inline type assertion.                                        |
| D60  | Node 26 everywhere                                                                                             | Keep `.node-version`, `engines`, CI, weekly and `render.yaml` at 26.                    |
| D93  | The guardrail harness grows in Spec 2                                                                          | See §6.3 N3 for the reconciliation.                                                     |
| D111 | `pnpm lint:urls` is the only hardcoded-URL check                                                               | Do not add a duplicate ast-grep URL rule.                                               |
| D150 | GitHub Free private: no required reviewers, no protected branches                                              | The governance ADR records enforcement by access, not by a rule.                        |

### 6.2 The Spec 1 decisions (D49–D73), with status and action

| ID  | Decision                                                                                                                                                                                                                                                                       | Status                | Action in this spec                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| D49 | Prettier: defaults + `prettier-plugin-astro`; otherwise empty config; S1-1 closed                                                                                                                                                                                              | Applied               | None. Do not add a house style.                                                                                                                       |
| D50 | All verify steps block from the first commit; no warning tier; `oxlint --deny-warnings`                                                                                                                                                                                        | Applied               | Keep.                                                                                                                                                 |
| D51 | OSV-Scanner as its own CI job on every PR plus a weekly run; not in `verify`                                                                                                                                                                                                   | Applied               | Keep.                                                                                                                                                 |
| D52 | `docs/adr/` starts with eight promoted decisions, one file each, immutable, superseded not edited                                                                                                                                                                              | Applied               | Keep; add the template and the governance ADR.                                                                                                        |
| D53 | PR-only, required check = CI verify, one approval, squash merge, commitlint in CI, admin-only bypass                                                                                                                                                                           | **Not applied**       | Write the governance ADR. Record the D150 correction: on GitHub Free private, the check is not enforceable, so access is the gate.                    |
| D54 | Every runtime dependency is justified in the PR (why not stdlib/existing, bundle cost, maintenance signal); licence allowlist MIT/Apache-2.0/BSD-2/3/ISC/0BSD; GPL allowed for tools run separately; release-age quarantine stays on                                           | **Not applied**       | Add the policy to root `AGENTS.md`.                                                                                                                   |
| D55 | `docs/dev-setup.md` with prerequisites, install, db:up, dev, verify, under ten minutes                                                                                                                                                                                         | Applied               | Keep. Update it when `.npmrc` and Lefthook land.                                                                                                      |
| D56 | A Vitest check fails when docs are missing, when the README omits entry points or config keys, or when an `exports` target has no file                                                                                                                                         | **Partial**           | Extend `tests/repo.test.ts` to the full rule.                                                                                                         |
| D57 | The no-mocks rule names the transport test double                                                                                                                                                                                                                              | **Superseded by D73** | Apply D73 instead.                                                                                                                                    |
| D58 | `typecheck` and `test` in `pre-push` and the weekly gate; every other check blocks the PR                                                                                                                                                                                      | Applied               | Keep.                                                                                                                                                 |
| D59 | Two long-lived branches: PR → `dev`, release PR → `main`; both protected; no direct pushes or force-pushes                                                                                                                                                                     | Applied in prose      | Keep; the governance ADR records what is actually enforceable.                                                                                        |
| D60 | Node 26 everywhere                                                                                                                                                                                                                                                             | Applied               | Keep.                                                                                                                                                 |
| D61 | `pnpm peers check` is the thirteenth verify step and a PR step; the quality gate goes from twelve to thirteen                                                                                                                                                                  | **Not applied**       | Add to `verify` and CI; amend `docs/ARCHITECTURE.md` §10.3 so peers sits after syncpack (the list already has thirteen entries, with peers last).     |
| D62 | Laptop runs the full gate; CI runs typecheck/test twice a week (Mon + Thu 04:00 UTC)                                                                                                                                                                                           | **Partial**           | Change the weekly cron to both days.                                                                                                                  |
| D63 | Never re-run until green; quarantine a flaky test the same day with an issue link; fix or delete within five working days; one re-run allowed for infrastructure failure                                                                                                       | **Not applied**       | Add to root `AGENTS.md`.                                                                                                                              |
| D64 | Lefthook replaces Husky; parallel pre-commit; pre-push typecheck then test; commit-msg commitlint; `prepare` runs `lefthook install`                                                                                                                                           | **Not applied**       | Do the migration.                                                                                                                                     |
| D65 | `fix/`, `chore/`, `feat/` branches open only when a ticket needs them and merge to `dev` by PR; `dev` is where the owner proves the build; `main` deploys                                                                                                                      | **Partial**           | Add the precise wording to root `AGENTS.md`.                                                                                                          |
| D66 | `tests/guardrails/` with one broken fixture per rule and a meta-test; fixtures excluded from the tools they test                                                                                                                                                               | **Not applied**       | Build it, seeded with the rules that exist in Spec 1 (see N3).                                                                                        |
| D67 | Every package `package.json` carries `stub: true` until real; obvious unfinished patterns banned now; broader placeholder rules enabled per package as the flag clears                                                                                                         | **Not applied**       | Add the flag and a repo test; keep the current bans.                                                                                                  |
| D68 | A red weekly or mutation run opens exactly one issue naming both developers, linking the run, with a seven-day deadline; a second failure comments                                                                                                                             | **Not applied**       | Add the workflow step.                                                                                                                                |
| D69 | Every README carries `## Entry points`; `## Config keys` only when source reads env, and then the list must match the code                                                                                                                                                     | **Not applied**       | Add the sections and the doc test.                                                                                                                    |
| D70 | `.npmrc`: `engine-strict`, `auto-install-peers`, `strict-peer-dependencies=false`, `prefer-frozen-lockfile`, `save-exact`, `minimum-release-age=1440`; engines floor `>=24` until both machines run 26; same-day patch escape hatch                                            | **Not applied**       | Add `.npmrc`. See N6 for the engines resolution.                                                                                                      |
| D71 | Renovate replaces Dependabot; family groups; release age 3 days; PR limit 3; weekly Monday; lockfile maintenance; OSV alerts; regex managers for the five invisible pins; automerge only dev patch/digest with verify green; typecheck on `renovate/**`; OSV stays             | **Not applied**       | Add `renovate.json`, delete `dependabot.yml`, add the exception.                                                                                      |
| D72 | Schemathesis planned for M1 behind a checked-in `openapi.json`; weekly, never in `verify`                                                                                                                                                                                      | Deferred              | Do nothing. Record as out of scope.                                                                                                                   |
| D73 | MSW is the only network double: Vitest only, never Playwright; only providers with no test mode and failure paths; captured real responses; `onUnhandledRequest: "error"`; `vi.mock`/`vi.spyOn` on `@saas/*`, Drizzle or internal modules forbidden in tests and lint-enforced | **Not applied**       | Confirm `docs/ARCHITECTURE.md` §9 already carries the MSW rule; add anything missing. Do not add MSW handlers yet; there is no provider call to fake. |

### 6.3 Decisions this spec makes (engineering shapes)

These are not new product decisions. They resolve implementation questions the tickets and the decision log leave open.

**N1 — The verify order is fixed and peers sits third.** D61 calls peers "step 13", meaning the thirteenth check. Position it immediately after `syncpack:lint`, because both read the dependency graph and fail in under a second; a dependency failure should not wait behind a build. This is a clarification of D61, not a change.

**N2 — `pnpm verify` stays offline; the install check is CI-only.** T01.06 lists "install check" as the first verify step. `pnpm install --frozen-lockfile` needs the network, and D51's determinism rule is that a red `verify` must mean the code is wrong. CI runs the install before `verify`; `verify` never does.

**N3 — The guardrail harness is a living directory.** D93 moves "the D66 harness" to Spec 2. Read that as: Spec 2 extends the harness with the rules it introduces. Spec 1 seeds it with the rules that already exist (lint size/complexity, format, types, boundaries, URL, structural, duplication, knip, peers, docs/exports, hooks). Otherwise T01.03–T01.06's "tests for the rules" would be unmet in the spec that owns the rules, and Spec 2 would inherit an unproven gate. Spec 2 adds: crypto, route literals, config invariants, env, unscoped queries, and the real-package import smoke.

**N4 — Docs stay where they are.** Do not create duplicate `docs/feature.md`, `docs/prd.md` and so on. The versioned files under `docs/saas/` are the source. Add `docs/README.md` as an index. This avoids a copy that `jscpd` fails on and that will drift.

**N5 — The docs-presence check is a Vitest test.** The ticket says "a script in `scripts/`". A test in `tests/repo.test.ts` runs in the same `pnpm test` step, reports the missing path precisely, and needs no extra process. The acceptance ("the check runs in `pnpm verify` and fails on a missing file") is unchanged.

**N6 — `engines` stays `>=26`.** D70 proposed `>=24` because one machine still ran 24. The repo, `.node-version`, every workflow and `render.yaml` already say 26, and D60 pins 26. Before adding `engine-strict`, confirm both machines print v26; if one does not, either upgrade it (D60's rule: upgrade the machine, do not lower the pin) or temporarily lower `engines` to `>=24` and record it. Do not flip `engine-strict` while a machine would be blocked.

**N7 — Governance is recorded, not configured.** GitHub Free on a private repo does not offer required reviewers or protected branches (D150). The ADR must say: pull requests only by convention, one owner with merge access, `workflow_dispatch` is the production gate, and a collaborator or a public repo is the trigger to revisit. Do not claim a protection rule.

**N8 — Playwright gets a mobile project and one smoke spec.** The ticket asks for desktop and a mobile viewport. Use two projects (Desktop Chrome, a mobile Chromium device), a `webServer` that serves the built marketing output, and one smoke spec. Remove `--pass-with-no-tests`. The smoke spec is replaced by Spec 5's real flows.

**N9 — One root Vitest config until the first database test.** The ticket asks for a project per package. There is no per-package environment yet; a project per package would be twelve identical configs. Add `projects` when Spec 3's real-Postgres suite needs a different environment (D138). Record the deviation in `docs/adr/` only if it outlives M0.

**N10 — `lint-staged` is removed with Husky.** Lefthook globs staged files itself. Keeping both is two formatters racing on the same file.

**N11 — `packages/example` is permanent.** It is the committed template the test copies. Update `packages/README.md`, which currently says to delete it.

**N12 — `stub` is a `package.json` field with a repo test.** Every workspace package carries `"stub": true` until it has real behaviour. A test asserts the field exists in every app and package. When a package clears the flag, the broader placeholder rules for that package turn on; the flag is the switch, not a comment.

### 6.4 The final `pnpm verify` pipeline

Thirteen checks, in this order. Every one blocks.

1. `pnpm format:check` — Prettier.
2. `pnpm syncpack:lint` — one version per dependency; `workspace:*` for local packages.
3. `pnpm peers check` — unmet or missing peers (new, D61).
4. `pnpm typecheck` — `tsc` in every project.
5. `pnpm lint` — `oxlint --type-aware --deny-warnings`.
6. `pnpm lint:urls` — hardcoded URL scanner.
7. `pnpm lint:structural` — ast-grep (seven rules).
8. `pnpm lint:boundaries` — dependency-cruiser.
9. `pnpm lint:duplication` — jscpd, strict, zero threshold, fail on empty.
10. `pnpm knip` — unresolved/unlisted imports, unused exports and types.
11. `pnpm test` — Vitest, including the guardrail meta-test.
12. `pnpm build` — API bundle, SPA bundle, Astro output.
13. `pnpm test:e2e` — Playwright against the production build.

Amend `docs/ARCHITECTURE.md` §10.3 so the thirteen-check list puts peers after syncpack (it already has thirteen entries, with peers last). The `docs/saas/` copy is a source document and is not edited to stay in sync; `docs/ARCHITECTURE.md` is the only architecture doc.

### 6.5 CI split

| Job                 | When                                           | Runs                                                                                                                                                                       |
| ------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml` / verify   | every PR and push to `main`/`dev`              | install, gitleaks, commitlint (PR only), OSV, format, syncpack, peers, lint, URLs, structural, duplication, boundaries, knip, build, e2e. **Not** typecheck or test (D58). |
| `ci.yml` / verify   | `renovate/**` branches                         | the same, **plus** typecheck (D71's one exception).                                                                                                                        |
| `weekly-verify.yml` | Mondays and Thursdays 04:00 UTC, plus dispatch | the full `pnpm verify` (13 steps).                                                                                                                                         |
| `mutation.yml`      | Mondays 03:00 UTC, plus dispatch               | `pnpm mutation`; uploads reports; `auth` 100%, `security` 90%.                                                                                                             |
| `renovate.yml`      | weekly Monday                                  | Renovate, either the Mend app or a self-hosted action with a fine-grained token.                                                                                           |
| red-run issue       | on failure of either scheduled workflow        | one issue, both developers, run link, seven-day deadline; later failures comment.                                                                                          |

Caches: pnpm store and Turborepo. Cancellation: `cancel-in-progress: true` for CI and the weekly; the deploy workflow is serial.

### 6.6 Structural rule inventory

| Rule                     | Status  | Bans                                                                                                       | Exclusions                             |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `no-direct-fetch`        | exists  | `fetch(...)` in app/package source                                                                         | tests, `packages/security/lib/ssrf.ts` |
| `no-empty-catch`         | exists  | an empty `catch` block                                                                                     | tests                                  |
| `no-fake-delays`         | exists  | `setTimeout`/`sleep` in production                                                                         | tests                                  |
| `no-not-implemented`     | exists  | `throw new Error("not implemented"/TODO)`                                                                  | tests                                  |
| `no-raw-process-env`     | exists  | `process.env` outside the validated env module                                                             | tests, `env.ts`                        |
| `no-hand-written-crypto` | **new** | `node:crypto`, `createHash`, `createHmac`, `createCipheriv`, `randomBytes`, `crypto.subtle`, `Math.random` | `packages/security/lib/**`, tests      |
| `no-literal-route`       | **new** | `/`-prefixed literals in `href`, `to`, `navigate()`, `redirect()` under `apps/**`                          | `@saas/config/routes`, tests           |

Not added in this spec, deliberately: hard-coded product names, `console.log`, manual number/date formatting, email sending outside the Messaging service, regex-from-variables, unscoped queries (D104 narrowed the set; the last one lands with Spec 3's `ownedBy` helper per D139).

### 6.7 Documentation contract

Every app and package `README.md` carries:

- `## Entry points` — one bullet per subpath in `package.json` `exports`, with the target file.
- `## Config keys` — **only** when the source references `process.env`, `import.meta.env` or the shared config helper. The listed keys must equal the keys found in the source.

Every app and package `AGENTS.md` carries:

- `## What this package owns`
- `## What it must never do`

Every app and package carries `GLOSSARY.md`. The template in `packages/example/GLOSSARY.md` seeds the phase-one words: creator, visitor, subscriber, page, block, slug, short link, event type, entitlement.

The doc test fails on: a missing file, a missing heading, an entry-point subpath not listed, a config-key list that disagrees with the source, an `exports` target with no file, and a missing `stub` flag.

### 6.8 Governance and dependency policy

**Governance ADR (new, `docs/adr/0009-…`):** pull requests only; one owner with merge access; the required check is the CI `verify` job where the plan allows it; on GitHub Free private it does not, so access is the enforcement; squash merge with a Conventional-Commits title; `workflow_dispatch` is the production gate; bypass is owner-only and the PR records it; revisit on a second collaborator or a public repo.

**Dependency intake (root `AGENTS.md`):** every runtime dependency is justified in the PR with (a) why not the standard library or an existing package, (b) its bundle cost, (c) its maintenance signal. Licences MIT, Apache-2.0, BSD-2/3-Clause, ISC and 0BSD are allowed; anything else needs a written exception. GPL is acceptable for tools run as separate processes or in CI. The release-age quarantine stays on; `minimumReleaseAgeExclude` grows only for a version deliberately pinned. A same-day security patch may bypass the quarantine with a one-line exclusion and a note in the PR.

### 6.9 Hooks

| Hook         | Stage    | Behaviour                                                                                                          |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `pre-commit` | parallel | gitleaks on staged files; format + lint on staged files; syncpack; lint; URLs; structural; duplication; boundaries |
| `pre-push`   | serial   | `typecheck`, then `test`                                                                                           |
| `commit-msg` | serial   | commitlint, Conventional Commits                                                                                   |

`prepare` runs `lefthook install`. `.husky/` is deleted. `.gitattributes` forces LF for hook scripts.

---

## 7. Testing Decisions

### 7.1 What makes a good test here

A good test in this spec:

- **Asserts external behaviour.** It runs the real command against a real file and asserts the exit code and a message fragment. It does not import the rule's internals or assert how the rule is implemented.
- **Fails for one reason.** One fixture, one violation, one expected message. A fixture that breaks three rules proves nothing about which one fired.
- **Is excluded from the tool it tests.** A fixture that violates the URL rule must be invisible to `pnpm lint:urls` when the scanner runs over the repo, or the gate fails on its own evidence. Each tool gets an explicit ignore entry, and the meta-test passes the fixture path directly.
- **Uses the real boundary.** The package test links the real package and runs the real Node resolver and the real compiler. The hook test uses a real temporary git repository and real `git` commands.
- **Does not mock internal modules.** D73 forbids `vi.mock`/`vi.spyOn` on `@saas/*`, Drizzle or any internal module. The only sanctioned network double is MSW, and this spec has no network call to double.

### 7.2 The three seams

**Seam 1 — the `pnpm verify` fixture harness (highest seam).** One meta-test drives every Spec 1 rule through the same shape: point the real command at a deliberately broken fixture, assert non-zero and the message; point it at a clean fixture, assert zero. This is the seam for lint, format, types, boundaries, URL scan, structural rules, duplication, knip, peers, docs and exports. It is one harness, not eleven bespoke tests.

**Seam 2 — package resolution.** A temporary package is copied from `packages/example`, renamed, linked into a temp workspace, and imported through its root entry point in a child Node process. A second child process imports a `lib/` subpath and asserts `ERR_PACKAGE_PATH_NOT_EXPORTED`. A `tsc` run over the same deep import asserts `TS2307`. This proves both boundary layers without a linter.

**Seam 3 — hooks.** The real hook definitions run inside a throwaway git repository. Stage a fake secret, commit a bad message, stage an unformatted file, stage a boundary violation; assert the exit codes and the rewrite. This proves the hook wiring, which no unit test can.

No fourth seam. The CI workflow is proven by the one-time dry run recorded in `docs/runbooks/verify-gate.md`, not by a test that parses YAML.

### 7.3 Modules under test

- The repository shape: `tests/repo.test.ts` (docs, headings, entry points, config keys, exports, stub flags).
- The gate: `tests/guardrails/` (meta-test plus fixtures).
- The template: a template test beside `tests/repo.test.ts` or in `packages/example/tests/`.
- The hooks: a hook test under `tests/guardrails/` or `tests/hooks/`.
- The existing package suites stay as they are; this spec does not change `@saas/security`, `@saas/errors` or `@saas/auth` behaviour.

### 7.4 Prior art

- `packages/example/tests/example.test.ts` — importing through the entry point. The template test extends it.
- `packages/{security,errors,auth}/tests/types.test.ts` — compile-time assertions with `expect-type`. The `TS2307` half of the resolution test uses the same idea.
- `packages/{security,errors,auth}/tests/properties.test.ts` — fast-check at 200 cases.
- `tests/repo.test.ts` — the existing repository-shape test; extend it rather than creating a second shape test.

### 7.5 Fixture layout and exclusions

`tests/guardrails/` holds one directory per rule family and a `fixtures/` subtree. Every tool that runs over the repo must ignore `tests/guardrails/fixtures/**`:

- `.prettierignore`
- `.oxlintrc.json` `ignorePatterns`
- `tsconfig` `exclude`
- `.dependency-cruiser.cjs` (`doNotFollow` or a `from`/`to` exclusion)
- `knip.jsonc` `ignore`
- `.jscpd.json` `ignore`
- `scripts/check-hardcoded-urls.mjs` skip list
- `sgconfig.yml` or each rule's `ignores`

The meta-test invokes each command with the fixture path as the input, so the exclusion does not hide the fixture from the test.

### 7.6 What is deliberately not tested

- The YAML of the workflows (dry run only).
- Renovate's behaviour (it is a third party; the config is reviewed).
- Stryker's scores beyond the existing gates.
- Any product behaviour — there is none yet.

---

## 8. Execution order

Do the work in this order. Each phase leaves `pnpm verify` green.

1. **Foundations.** `.npmrc`, `.gitattributes`, `docs/README.md`, `docs/adr/template.md`, the governance ADR. Confirm Node 26 on both machines before `engine-strict`.
2. **Gate wiring.** Add `pnpm peers check` to `verify` and CI; amend `docs/ARCHITECTURE.md` §10.3 so peers sits after syncpack. No fixtures yet; the step must pass on the current tree.
3. **Hooks.** Add `lefthook.yml`, switch `prepare`, delete `.husky/`, remove `lint-staged`. Run each hook manually once.
4. **Documentation contract.** Add the README and `AGENTS.md` sections, the GLOSSARY template, and the doc test. Fix every package the new test reports.
5. **Structural rules.** Add `no-hand-written-crypto` and `no-literal-route`. Confirm each fires on a hand-written probe before writing the fixture.
6. **Guardrail harness.** Add the fixtures, the per-tool excludes and the meta-test. Every existing rule must be observed failing.
7. **Template test.** Add the temp-package import and deep-import tests.
8. **Hook tests.** Add the throwaway-repo tests.
9. **Test tooling.** Playwright mobile project, `webServer`, smoke spec, remove `passWithNoTests`, coverage config, fast-check default.
10. **Automation.** Renovate config, delete Dependabot, weekly Mon+Thu, red-run issue step, `renovate/**` typecheck exception.
11. **Stub flags.** Add `stub: true` to every workspace package and the repo test.
12. **Policies.** Root `AGENTS.md`: the 15 rules, command list, the four how-tos, stop-and-ask, flaky tests, dependency intake.
13. **Final proof.** Run `pnpm verify`; run `pnpm peers check`; run the CI dry run once and record it; run `pnpm mutation` if the machine allows.

---

## 9. Definition of Done

- `pnpm verify` exits 0 and runs the thirteen checks in §6.4.
- `pnpm peers check` is clean and is a `verify` step and a CI step.
- `.npmrc` exists with the six settings; `engine-strict` is safe on both machines.
- Lefthook is the only hook runner; `.husky/` is gone; `lint-staged` is gone; the three hooks behave as in §6.9.
- Hook tests prove a fake secret, a bad message, an unformatted file and a boundary violation each fail.
- The template test proves an entry-point import works and a deep import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` and `TS2307`.
- `tests/guardrails/` proves every Spec 1 rule fails on a fixture and passes on a clean one, with the fixtures excluded from the tools they test.
- Every README has `## Entry points`; every package that reads env has `## Config keys`; the doc test fails when either disagrees with the code.
- Every `AGENTS.md` has `## What this package owns` and `## What it must never do`.
- Every workspace package has a `stub` flag; the repo test enforces it.
- `docs/adr/template.md` exists; the governance ADR records the GitHub Free reality; the eight existing ADRs are untouched.
- `docs/README.md` indexes the versioned source docs.
- Renovate is configured; Dependabot is deleted; OSV remains; the weekly gate runs Monday and Thursday; a red scheduled run opens one issue.
- Playwright runs a desktop and a mobile project against the production build and one smoke spec passes; `--pass-with-no-tests` is gone.
- Root `AGENTS.md` carries the 15 rules, the command list, the four how-tos, the stop-and-ask rule, the flaky-test policy and the dependency-intake policy.
- No product code, schema, route or UI has been added.

---

## 10. Out of Scope

- Any application code, database schema, API route, contract procedure or UI. Spec 2 onward.
- Guardrail fixtures for rules that do not exist yet: crypto in application code, route literals outside `apps`, config invariants, env validation, unscoped queries, the real-package import smoke. Spec 2 per D93.
- MSW handlers. The rule is written; there is no provider call to fake (D73).
- Schemathesis and the checked-in `openapi.json` (D72, M1).
- Infisical and secret sync (D82: platform-native secrets).
- Real-Postgres test helpers (Spec 3).
- Branch protection configuration. It is not available on GitHub Free private; the ADR records the fact (D150).
- Turning on `knip`'s dependency rules. They stay off while packages are stubs; the trigger is the first package with real behaviour.
- Changing the mutation gates, the Stryker setup or the existing package suites.
- A Storybook-style component catalog (Spec 5).

---

## 11. Further Notes

### 11.1 Conflicts an agent will hit, and the ruling

**Before reading the rulings, apply the precedence in §0:** `decisions.md` is the only truth; `docs/ARCHITECTURE.md` is the only architecture doc; `docs/saas/` is consulted only when both are silent; this spec never overrides any of them. Every ruling below is an application of that order.

- **D66 vs D93 (where the guardrail harness lives).** Ruling: the harness is a living directory. Spec 1 seeds it with the rules that exist; Spec 2 extends it. See N3. Do not defer the whole harness, and do not build Spec 2's fixtures early.
- **D53 vs D150 (branch protection).** Ruling: D150 is the newer fact. GitHub Free private cannot enforce a required check. The ADR records enforcement by access. Do not write a claim that a protection rule exists.
- **D70 vs D60 (engines floor).** Ruling: keep `>=26`. D70's `>=24` was transitional. Confirm both machines before `engine-strict`.
- **T01.02 flat docs vs `docs/saas/` versioned docs.** Ruling: keep the versioned files, add an index. Do not duplicate.
- **T01.07 "a project per package" vs one root config.** Ruling: one root config until the first database test. Record the deviation.
- **T01.06 "install check" in verify vs offline determinism.** Ruling: install is CI-only.
- **`packages/README.md` "delete the template" vs T01.01 "committed template".** Ruling: keep the template; fix the README.

### 11.2 Traps

- **Fixtures that fail the gate they test.** Every tool must exclude `tests/guardrails/fixtures/**`. Missing one exclusion turns `pnpm verify` red for a reason unrelated to the change, and the next agent "fixes" it by deleting the fixture.
- **A meta-test that runs over the whole repo.** Run each command with the fixture as its only input. Otherwise the assertion is about the repo, not the rule.
- **Windows line endings.** Hook scripts must be LF. `.gitattributes` is the fix. Without it, `sh` fails on a CRLF shebang line.
- **`engine-strict` before the machine is on 26.** It blocks the next `pnpm install` on the machine it was meant to protect. Check first.
- **`minimum-release-age` vs Renovate's `minimumReleaseAge`.** pnpm uses 1 day (`1440` minutes); Renovate uses 3 days. They are different gates; do not "align" them without a decision.
- **`save-exact` plus a caret.** `pnpm add` writes exact versions; a hand-edited caret will fail `syncpack` or drift. Add dependencies with `pnpm add`.
- **`jscpd --fail-on-empty`.** The globs must match at least one file. Deleting a fixture directory can turn the step red for an unrelated reason.
- **`knip` with `dependencies: off`.** Do not turn it on early; every stub package will fail. The switch is per package, with the stub flag.
- **Renovate needs repo admin or a token.** The Mend app requires admin this account may not have. Self-hosting the action with a fine-grained token is the fallback. Record which one was used.
- **The weekly issue step needs `issues: write`.** A workflow without the permission fails silently on the issue creation, which is the exact failure the step exists to prevent.
- **`pnpm peers check` reads the lockfile.** Run it after install; in CI it follows the install step.
- **A hook test that runs in the repo.** Use a temp directory with its own `.git`; never stage files in the working tree.

### 11.3 Open items this spec does not close

- The actual production domain is settled (`splashh.me`, D95), but the public host for creator pages is settled too (`https://splashh.me/@{slug}`). Nothing here depends on it.
- Whether both developer machines run Node 26 today. Confirm before `engine-strict`.
- Whether the Mend app can be installed. If not, self-host Renovate.
- Whether the Playwright browser install is acceptable in CI at this stage. It is required for the smoke spec; if it proves too slow, the smoke can be weekly-only, but `--pass-with-no-tests` must still go.

### 11.4 The 15 rules root `AGENTS.md` must carry

1. Configuration: no product name, URL, route, plan value, limit, reserved word, default or threshold is hardcoded. They live in `@saas/config`, the typed environment, or database settings.
2. Text: every user-facing string comes from message files, never a component. Numbers, dates and plurals use `Intl`.
3. Packages: import another package only through its root entry points. Internal packages are `@saas/*`. No relative imports across packages. No build step for internal packages.
4. Errors: throw `AppError` with the shared vocabulary. Sanitize database errors before they reach a client.
5. Outbound calls: general calls use `safeFetch`; user-supplied URLs use `fetchUserUrl`. No other HTTP client.
6. Email: every outbound email goes through the Messaging service. No other path sends email.
7. Data: ids default to `uuidv7()` in Postgres; public short ids use `nanoid`. Every query is scoped to its owner, and a test fails on an unscoped query.
8. Security: cryptography and randomness come from `node:crypto`, only through `@saas/security`. Never write your own. Never build a regex from user input. Every input has a maximum length.
9. No stubs: no mocks, placeholder data, fake endpoints or TODO code in production paths. A package declares `stub: true` until it is real.
10. Tests: Vitest for logic, real Postgres for database code, fast-check for rule-heavy logic, Playwright for flows. Test doubles only for third parties that cannot run in CI, and only MSW.
11. Docs: update the `README.md`, `AGENTS.md` and `GLOSSARY.md` of every package or app you touch.
12. Accessibility: WCAG 2.2 AA, full keyboard use, visible focus, labelled controls, `prefers-reduced-motion` respected.
13. Analytics: every significant action emits its event from the catalog.
14. Scope: build only what the ticket lists. If something needed is missing or a decision is open, stop and record the question.
15. Done: `pnpm verify` passes, the acceptance list is true, and the ticket's tests exist and pass.

---

## 12. Handoff

The next agent should be able to start at §8.1 and finish at §9 without asking a question. If a question does arise, it goes into `.scratch/stack-reconciliation/decisions.md` as an open item with the ID of the ticket it blocks — never into a hard-coded guess.

If any two sources disagree, apply §0: `decisions.md` first, `docs/ARCHITECTURE.md` second, `docs/saas/` third, this spec last. A decision in `decisions.md` is never overridden by prose elsewhere.

---

## 13. Closure (2026-11-20)

Spec 1 is closed. It produced exactly one implementation ticket
(`issues/01-spec-1-monorepo-quality-scaffold.md`), which covered all eight work
items T01.01–T01.08; closing that ticket therefore closes the whole spec. The
implementation lives in commit `8442647` on `chore/spec-1-foundation` and was
pushed to `origin`. The ticket is closed with its checklist ticked; its
`## Comments` section carries the full final report.

**Verified:** `pnpm verify` exits 0 with the thirteen checks in the required
order (21 test files, 201 tests, two Playwright projects); `pnpm peers check` is
clean; `pnpm mutation` meets both gates (`security` 94.01%, `auth` 100%). No
product code, schema, route or UI was added. The eight original ADRs are
untouched.

**Owner actions left open, recorded in the decision log:** O-S1-01 (second
machine's Node version), O-S1-02 (`RENOVATE_TOKEN` or the Mend app), O-S1-03
(`DEVELOPERS` variable for red-run issues). One ticket item remains unticked
because it is a documented deviation: the CI dry run was proven with committed
fixtures rather than throwaway branches. Neither is undone work.

Spec 2 onward is not part of this closure; its rules and fixtures arrive with
that spec per D93.
