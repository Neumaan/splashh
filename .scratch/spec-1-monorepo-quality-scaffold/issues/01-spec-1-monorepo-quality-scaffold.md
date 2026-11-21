# 01: Spec 1 — Monorepo and quality scaffold

**Status:** closed
**Closed:** 2026-11-20 — commit `8442647`, branch `chore/spec-1-foundation`, pushed
**Category:** enhancement
**Blocked by:** None (can start immediately)
**Milestone:** M0
**Source spec:** `.scratch/spec-1-monorepo-quality-scaffold/spec.md`
**Source tickets:** `docs/saas/phase-one-tickets.md` §6 (T01.01–T01.08)
**Source decisions:** `.scratch/stack-reconciliation/decisions.md` D49–D73, plus the inherited pins D8, D35–D48, D60, D93, D111, D150
**Architecture:** `docs/ARCHITECTURE.md` (the only architecture document)

---

## Source of truth (read before anything else)

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** Every important decision is there, including the amendments that supersede earlier ones. If a conflict arises anywhere, what this file says wins.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** Read it for the system shape. It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. `docs/saas/architecture (4).md` is a source document, not "the architecture doc"; `docs/ARCHITECTURE.md` is.
4. **This ticket and its spec describe the work.** They never override 1–3. If they appear to, the higher source is right and this ticket has a bug: record it and fix it.

A decision recorded in `decisions.md` always beats a sentence in `docs/ARCHITECTURE.md`, a file in `docs/saas/`, or this ticket. The reverse is never true.

---

## What to build

Close the gap between the gate this repository documents and the gate it actually runs.

When this ticket is done, `pnpm verify` is the single complete offline gate; a new package can be copied from `packages/example` and works while a deep import fails in Node and TypeScript; Lefthook replaces Husky and the hook scripts are themselves tested; every architectural rule has a deliberately broken fixture that proves it fails; every app and package declares whether it is a stub, lists its entry points, and carries the two `AGENTS.md` sections the doc test checks; and Renovate, the weekly gate, the red-run issue and the governance ADR are in place.

This is one ticket because every piece is the same deliverable seen from a different angle: the repository's ability to refuse a bad change. Splitting it would let half a gate ship and look green.

This ticket builds **no product feature**. No application code, no database schema, no API route, no UI.

---

## Why this ticket exists

The repo is roughly two-thirds scaffolded. The rules that are already executable are real: `@saas/security`'s SSRF guard, `@saas/errors`' vocabulary, 134 tests, the mutation gates. The problem is the second group — decisions recorded and never applied — which leaves a gate narrower than the architecture claims:

- `pnpm peers check` is clean but not gated.
- Husky runs checks serially.
- No one has ever watched the boundary rule, the URL scanner, the structural rules or the hook refuse a bad change.
- `.npmrc` does not exist, so `engine-strict`, `save-exact` and the release-age quarantine are off.
- Dependabot cannot see five of the repo's pins.
- Package READMEs do not list entry points.
- Nothing marks a package as a stub, which is exactly the state in which an agent writes product code into a placeholder.

A rule that lives only in a document is not a rule. This ticket makes each one a command that has been observed failing.

---

## Before you write anything: gather context (mandatory)

Do not start implementing from this ticket alone. Work through this list in order and keep notes. The first mistake an agent makes here is "fixing" a deliberate decision because it did not read the decision log.

1. **Load the `ask-matt` skill.** Use it to confirm the flow for this ticket. The expected route is: `ask-matt` → drive `tdd` per slice → `testing` for the test rules → `code-review` over the finished diff. If `ask-matt` points somewhere else, follow it and say why in your report.
2. **Read the decisions that bind this ticket** in `.scratch/stack-reconciliation/decisions.md`. This file is the only truth; if anything later conflicts with it, it wins.
   - Spec 1: D49–D73.
   - Inherited: D8 (no package build step), D35 (TS 7 + oxlint), D36 (dependency-cruiser's own TS 6), D38 (strictness in the base config), D39 (deep modules), D40 (build in the gate), D42 (executable guardrails), D43 (exports maps), D44 (mutation gates), D45 (static budgets), D46 (property + anti-stub), D48 (type tests), D60 (Node 26), D93 (harness grows in Spec 2), D111 (URL scanner), D150 (GitHub Free governance fact).
3. **Read `AGENTS.md` at the repo root.** It carries the map, the pins and the working rules.
4. **Read `docs/ARCHITECTURE.md`.** It is the only architecture document. When it is silent, read the relevant source file under `docs/saas/` (for example `architecture (4).md` for the long-form rules). Do not treat `docs/saas/architecture (4).md` as "the architecture doc".
5. **Read the full spec** at `.scratch/spec-1-monorepo-quality-scaffold/spec.md`. It is the authoritative detail for this ticket: current state, every ticket's work, the decision table, the three test seams, the execution order, the traps and the conflicts.
6. **Read the local `README.md`, `AGENTS.md` and `GLOSSARY.md`** of every app and package you touch. They are short.
7. **Run the baseline** and record the output:
   - `git status` and `git log --oneline -5`
   - `node --version` and `pnpm --version`
   - `pnpm verify`
   - `pnpm peers check`
8. **Check the two facts the decisions leave open:** whether both developer machines print Node v26 (before `engine-strict`), and whether the Mend app can be installed for Renovate (otherwise self-host the action with a fine-grained token).

**Stop-and-ask rule.** If a requirement is unclear, or a decision belongs to the owner, record it in `.scratch/stack-reconciliation/decisions.md` as an open item with the ticket ID it blocks and stop. Never hard-code a guess. If two documents disagree, apply the precedence at the top of this ticket: `decisions.md` wins, then `docs/ARCHITECTURE.md`, then `docs/saas/`, then this ticket. The known conflicts are already ruled on in the spec §11.1; do not re-litigate them.

---

## What is already done (do not rebuild)

Verify each item before assuming it is done; the repo moves. If something here is missing, say so in your report rather than silently rebuilding it.

| Area                  | Already in place                                                                                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace             | Root `package.json` (pnpm 12.8.1, Node `>=26`), `pnpm-workspace.yaml` (workspaces, allow-listed builds, `packageExtensions` for dependency-cruiser and Stryker, peer ranges, `qs` override, release-age excludes), `turbo.json`, `tsconfig.base.json`, `tsconfig.json`, `.node-version` = 26 |
| Package template      | `packages/example` with root `index.ts`, private `lib/` and `tests/`, three doc files, `exports` = `./index.ts` only                                                                                                                                                                         |
| Layout                | `apps/{api,marketing,web}`, `packages/{api-contract,auth,config,db,email,errors,security,ui,example}`, each with `README.md`, `AGENTS.md`, `GLOSSARY.md`; `e2e/`, `scripts/`, `tools/ast-grep/rules/`, `docs/adr/`                                                                           |
| Docs                  | `docs/ARCHITECTURE.md`, `docs/dev-setup.md`, eight ADRs (0001–0008), `docs/agents/`, `docs/saas/` with the versioned source docs, root `GLOSSARY-MAP.md`, root `README.md`                                                                                                                   |
| Lint / format / types | `.oxlintrc.json` (type-aware, size/complexity budgets, anti-stub rules), `.prettierrc.json`, `.prettierignore`, `lint`/`format`/`typecheck` scripts                                                                                                                                          |
| Boundaries / hygiene  | `.dependency-cruiser.cjs` (all deep-module and architecture rules), `knip.jsonc`, `.jscpd.json`, `.syncpackrc.json`, `pnpm peers check` (clean)                                                                                                                                              |
| Structural rules      | `sgconfig.yml` + five rules: `no-direct-fetch`, `no-empty-catch`, `no-fake-delays`, `no-not-implemented`, `no-raw-process-env`                                                                                                                                                               |
| URL scan              | `scripts/check-hardcoded-urls.mjs`, run as `pnpm lint:urls`                                                                                                                                                                                                                                  |
| Hooks                 | Husky `pre-commit` (gitleaks if installed, lint-staged, syncpack, lint, URLs, structural, duplication, boundaries), `pre-push` (typecheck, test), `commit-msg` (commitlint); `.gitleaks.toml`                                                                                                |
| CI                    | `ci.yml` (gitleaks, commitlint, OSV, format, syncpack, lint, URLs, structural, duplication, boundaries, knip, build, e2e; cancels superseded runs), `weekly-verify.yml` (Mondays), `mutation.yml` (Mondays), `dependabot.yml`                                                                |
| Tests                 | Root `vitest.config.ts`, `playwright.config.ts` (one desktop project), `fast-check`, property tests in `security`/`auth`/`errors`, `expect-type` type tests, `tests/repo.test.ts` (docs presence + export targets), `packages/example/tests/example.test.ts`                                 |
| Implemented packages  | `@saas/security` (SSRF, HMAC, tokens, headers), `@saas/errors` (`AppError`, `safeFetch`, `safeTry`, SQLSTATE), `@saas/auth` (preview-host gate only)                                                                                                                                         |
| Deploy                | `render.yaml`, both `wrangler.jsonc`, `docker-compose.yml` (Postgres 18), `osv-scanner.toml`                                                                                                                                                                                                 |
| Gate                  | `pnpm verify` = 12 steps: format → syncpack → typecheck → lint → URLs → structural → boundaries → duplication → knip → test → build → e2e                                                                                                                                                    |

---

## What remains (the work)

Every item below is in scope. Work in the order given in **Execution order**; each phase must leave `pnpm verify` green.

### T01.01 — Workspace, tooling versions, package template

- [x] Add a "How to add a package" section to root `AGENTS.md`: copy `packages/example`, rename the package, update `exports`, `tsconfig`, and the three doc files.
- [x] Add a template test that copies `packages/example` to a temp directory, renames it, links it, and imports the entry point in a child Node process.
- [x] Add a deep-import test that asserts `ERR_PACKAGE_PATH_NOT_EXPORTED` in Node and `TS2307` from `tsc`.
- [x] Update `packages/README.md`: the template is permanent, not "delete it once the first real package exists".

### T01.02 — Repository layout and documentation structure

- [x] Add `docs/adr/template.md` with **Context**, **Decision**, **Consequences**, **Status**.
- [x] Add `docs/README.md` as an index mapping the ticket's canonical doc names to the actual versioned files under `docs/saas/`. Do not duplicate the files.
- [x] Keep the docs-presence check in `tests/repo.test.ts`; record the deviation from "a script in `scripts/`".
- [x] Add a missing-docs fixture so the check is proven to fail.

### T01.03 — Linting, formatting, type checks

- [x] Add fixtures: a 61-line function, a complexity-16 function, a `TODO` comment, an `any`, a `!` assertion, a floating promise.
- [x] Add a badly formatted file fixture.
- [x] Add a type-error fixture.
- [x] Add a meta-test that runs `oxlint`, `prettier --check` and `tsc` against each fixture and asserts a non-zero exit and the expected message.

### T01.04 — Boundary and hygiene checks

- [x] Add `no-hand-written-crypto` (bans `node:crypto`, `createHash`, `createHmac`, `createCipheriv`, `randomBytes`, `crypto.subtle`, `Math.random` outside `packages/security/lib/**` and tests).
- [x] Add `no-literal-route` (bans `/`-prefixed literals in `href`, `to`, `navigate()`, `redirect()` under `apps/**` outside `@saas/config/routes`).
- [x] Add `pnpm peers check` to `verify` and to the pull-request job.
- [x] Add one violating and one clean fixture per rule: boundary, URL literal, direct `fetch`, raw `process.env`, empty catch, fake delay, TODO throw, crypto, route literal, duplicated block, unresolved import, peer conflict.
- [x] Add the meta-test harness that drives each command against its fixture.
- [x] Add every per-tool exclusion for `tests/guardrails/fixtures/**` (Prettier, oxlint, tsconfig, dependency-cruiser, knip, jscpd, URL scanner, ast-grep).

### T01.05 — Git hooks, commit rules, secret scanning

- [x] Add `lefthook.yml`: `pre-commit` in parallel (gitleaks on staged files, format + lint on staged files, syncpack, lint, URLs, structural, duplication, boundaries); `pre-push` serial (typecheck, then test); `commit-msg` (commitlint).
- [x] Switch `prepare` to `lefthook install`; delete `.husky/`; remove the `lint-staged` dependency and its `package.json` block.
- [x] Add `.gitattributes` with `* text=auto eol=lf` so hook scripts stay LF on Windows.
- [x] Add hook tests in a throwaway git repo: fake secret rejected, bad message rejected, unformatted file rewritten, boundary violation rejected.

### T01.06 — CI pipeline, dependency scanning, verify gate

- [x] Make `verify` the 13-step gate with `pnpm peers check` third, after `syncpack:lint`.
- [x] Amend `docs/ARCHITECTURE.md` §10.3 so the thirteen-check list puts peers after syncpack (it already has thirteen entries, with peers last). The `docs/saas/` copy is a source document and is not edited to stay in sync; `docs/ARCHITECTURE.md` is the only architecture doc.
- [x] Replace Dependabot with Renovate: `renovate.json` (recommended config, semantic commits, family groups, 3-day release age, PR limit 3, weekly Monday, lockfile maintenance, OSV alerts, regex managers for the five invisible pins, automerge only dev patch/digest with green verify), delete `.github/dependabot.yml`, add the `renovate/**` typecheck exception, keep OSV.
- [x] Change the weekly cron to Mondays **and** Thursdays at 04:00 UTC.
- [x] Add the red-run issue step to `weekly-verify.yml` and `mutation.yml`: exactly one issue, both developers, run link, seven-day deadline; later failures comment. Grant `issues: write`.
- [x] Write the governance ADR (`docs/adr/0009-…`): PR-only, one owner with merge access, the CI `verify` check where the plan allows it, the GitHub Free private reality (D150), squash merge with a Conventional-Commits title, `workflow_dispatch` as the production gate, bypass owner-only and recorded, revisit on a second collaborator or a public repo.
- [ ] Record the one-time CI dry run in `docs/runbooks/verify-gate.md`: one throwaway branch per category, the command, the expected non-zero exit, the observed message. _(Closed with a documented deviation: committed fixtures were used instead of throwaway branches.)_

### T01.07 — Test tooling

- [x] Playwright: add a `webServer` that serves the built marketing output; add a mobile Chromium project; add one smoke spec that loads `/`, asserts the title and that no page error was logged; remove `--pass-with-no-tests` from the script and the CI step.
- [x] Add coverage configuration (v8) and a `test:coverage` script. Do not enforce a threshold.
- [x] Assert the fast-check default of 200 cases in one shared place.
- [x] Keep one root Vitest config; add `projects` only when the first database test lands. Record the deviation.
- [x] Add the guardrail harness under `tests/guardrails/` with the meta-test.
- [x] Do not create a Postgres helper placeholder; it arrives with Spec 3.

### T01.08 — AGENTS.md and agent working rules

- [x] Add the 15 rules to root `AGENTS.md` (spec §11.4).
- [x] Add the command list, grouped.
- [x] Add "How to add a package", "How to add a migration", "How to add a message", "How to add a config value".
- [x] Add the stop-and-ask rule.
- [x] Add the flaky-test policy (D63) and the dependency-intake policy (D54).
- [x] Normalise every app and package `AGENTS.md` to `## What this package owns` and `## What it must never do`.
- [x] Add `packages/example/GLOSSARY.md` as the template with: creator, visitor, subscriber, page, block, slug, short link, event type, entitlement.
- [x] Extend `tests/repo.test.ts` to assert both headings, the README entry-points section, the conditional config-keys section, and the `stub` flag.

### Cross-cutting

- [x] Add `"stub": true` to every app and package `package.json` until it has real behaviour; add the repo test that enforces the flag.
- [x] Keep the existing `knip` dependency rules off while packages are stubs.

---

## Decisions that bind this ticket

Do not treat these as suggestions. The "Action" column is what this ticket must do.

| ID  | Decision                                                                                    | Status                | Action                                                     |
| --- | ------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------- |
| D49 | Prettier defaults + Astro plugin; S1-1 closed                                               | Applied               | Leave it alone; do not add a house style.                  |
| D50 | Every check blocks; no warning tier; `--deny-warnings`                                      | Applied               | Keep.                                                      |
| D51 | OSV as its own CI job + weekly; not in `verify`                                             | Applied               | Keep.                                                      |
| D52 | Eight ADRs, immutable, superseded not edited                                                | Applied               | Keep; add the template and the governance ADR.             |
| D53 | PR-only, required check = CI verify, one approval, squash, commitlint in CI                 | **Not applied**       | Write the governance ADR, corrected by D150.               |
| D54 | Dependency justification, licence allowlist, quarantine                                     | **Not applied**       | Add to root `AGENTS.md`.                                   |
| D55 | `docs/dev-setup.md`, under ten minutes                                                      | Applied               | Update it for `.npmrc` and Lefthook.                       |
| D56 | Doc test: files, entry points, config keys, exports                                         | **Partial**           | Complete the rule.                                         |
| D57 | Transport-double exception                                                                  | **Superseded by D73** | Apply D73 instead.                                         |
| D58 | typecheck + test in pre-push and weekly; other checks per PR                                | Applied               | Keep.                                                      |
| D59 | PR → `dev` → release PR → `main`                                                            | Applied in prose      | Keep; record enforceability in the ADR.                    |
| D60 | Node 26 everywhere                                                                          | Applied               | Keep.                                                      |
| D61 | `pnpm peers check` is the thirteenth verify step and a PR step                              | **Not applied**       | Add it; amend `docs/ARCHITECTURE.md` §10.3.                |
| D62 | CI typecheck/test twice weekly (Mon + Thu)                                                  | **Partial**           | Change the cron.                                           |
| D63 | Never re-run until green; quarantine same day; fix or delete in five days; one infra re-run | **Not applied**       | Add to root `AGENTS.md`.                                   |
| D64 | Lefthook replaces Husky; parallel pre-commit                                                | **Not applied**       | Do the migration.                                          |
| D65 | Branch types, `dev` is staging, `main` deploys                                              | **Partial**           | Add the precise wording.                                   |
| D66 | `tests/guardrails/` + meta-test + per-tool excludes                                         | **Not applied**       | Build it (see the ruling on D93).                          |
| D67 | `stub: true` until real; obvious unfinished patterns banned now                             | **Not applied**       | Add the flag and the test.                                 |
| D68 | A red scheduled run opens one issue with a seven-day deadline                               | **Not applied**       | Add the workflow step.                                     |
| D69 | README `## Entry points`; `## Config keys` only when real                                   | **Not applied**       | Add the sections and the test.                             |
| D70 | `.npmrc` with six settings; engines floor; patch escape hatch                               | **Not applied**       | Add `.npmrc`. Keep `>=26` (see the ruling).                |
| D71 | Renovate replaces Dependabot; family groups; conservative automerge; OSV stays              | **Not applied**       | Do the swap.                                               |
| D72 | Schemathesis at M1                                                                          | Deferred              | Do nothing; out of scope.                                  |
| D73 | MSW is the only network double; internal `vi.mock` banned                                   | **Not applied**       | Confirm `docs/ARCHITECTURE.md` §9 carries it. No handlers. |

Inherited pins: D8, D35, D36, D38, D39, D40, D42, D43, D44, D45, D46, D48, D60, D93, D111, D150. The full consequence of each is in spec §6.1. The short version: no package build step, no ESLint, no TypeScript version unification, no `lib/` export targets, no mutation inside `verify`, no duplicate URL rule, and no claim that GitHub Free enforces a branch protection rule.

### Conflicts and rulings (do not re-litigate)

- **D66 vs D93:** the harness is a living directory. Seed it in this ticket with the rules that exist; Spec 2 extends it. Do not defer the whole harness, and do not build Spec 2's fixtures early.
- **D53 vs D150:** D150 is the newer fact. GitHub Free on a private repo cannot enforce a required check. The ADR records enforcement by access.
- **D70 vs D60:** keep `engines` `>=26`. D70's `>=24` was transitional. Confirm both machines before `engine-strict`.
- **Flat `docs/` vs versioned `docs/saas/`:** keep the versioned files, add an index. No duplicates.
- **"A project per package" vs one root Vitest config:** one config until the first database test.
- **"Install check" in verify vs offline determinism:** install is CI-only.
- **`packages/README.md` "delete the template" vs "committed template":** keep the template; fix the README.

---

## Acceptance criteria

- [x] `pnpm verify` exits 0 and runs the thirteen checks in this order: format, syncpack, peers, typecheck, lint, URLs, structural, boundaries, duplication, knip, test, build, e2e.
- [x] `pnpm peers check` is clean and is both a `verify` step and a CI step.
- [x] `.npmrc` exists with `engine-strict`, `auto-install-peers`, `strict-peer-dependencies=false`, `prefer-frozen-lockfile`, `save-exact`, `minimum-release-age=1440`.
- [ ] `engine-strict` does not block either developer machine. _(This machine: v26.13.1. Second machine: open item O-S1-01.)_
- [x] Lefthook is the only hook runner; `.husky/` and the `lint-staged` dependency are gone; the three hooks behave as specified.
- [x] Hook tests prove a fake secret, a bad commit message, an unformatted staged file and a boundary violation each fail or are corrected.
- [x] The template test proves an entry-point import works and a deep import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` and `TS2307`.
- [x] `tests/guardrails/` proves every Spec 1 rule fails on a fixture and passes on a clean fixture, with the fixtures excluded from the tools they test.
- [x] Every README has `## Entry points`; every package that reads env has `## Config keys`; the doc test fails when either disagrees with the code.
- [x] Every `AGENTS.md` has `## What this package owns` and `## What it must never do`.
- [x] Every workspace package has a `stub` flag, and the repo test enforces it.
- [x] `docs/adr/template.md` exists; the governance ADR records the GitHub Free reality; the eight existing ADRs are untouched.
- [x] `docs/README.md` indexes the versioned source docs.
- [x] Renovate is configured; Dependabot is deleted; OSV remains; the weekly gate runs Monday and Thursday; a red scheduled run opens one issue.
- [x] Playwright runs a desktop and a mobile project against the production build and one smoke spec passes; `--pass-with-no-tests` is gone.
- [x] Root `AGENTS.md` carries the 15 rules, the command list, the four how-tos, the stop-and-ask rule, the flaky-test policy and the dependency-intake policy.
- [x] No product code, schema, route or UI has been added.
- [x] No conflict was resolved by guessing: every one was resolved by `decisions.md` first, `docs/ARCHITECTURE.md` second, `docs/saas/` third, and this ticket last.
- [x] `docs/saas/architecture (4).md` is still treated as a source document; the only architecture doc edited is `docs/ARCHITECTURE.md`.
- [x] The final report lists what ran, what passed, what could not run and why.

---

## Test requirements (read the `testing` skill before writing any test)

The `testing` skill is mandatory for this ticket. The rules below are its requirements applied to this repo.

### Seams

The seams are already agreed; do not ask again.

1. **The `pnpm verify` fixture harness (highest seam).** One meta-test points each real command at a deliberately broken fixture and asserts non-zero plus the message, then at a clean fixture and asserts zero. This covers lint, format, types, boundaries, URL scan, structural rules, duplication, knip, peers, docs and exports.
2. **Package resolution.** A temp package copied from `packages/example`, linked, imported through its root entry point in a child Node process; a second child process imports a `lib/` subpath and asserts `ERR_PACKAGE_PATH_NOT_EXPORTED`; a `tsc` run asserts `TS2307`.
3. **Hooks.** The real hook definitions run inside a throwaway git repository; assert the exit codes and the rewrite.

No fourth seam. The CI workflow is proven by the one-time dry run in `docs/runbooks/verify-gate.md`, not by a test that parses YAML.

### Before writing a test

- Write the behaviour down in plain English at the top of the test file: what it must do, what it must refuse, what happens when things go wrong.
- If the requirement is unclear, ask. Do not guess and then lock the guess in.
- Expected values must come from the requirement, a hand-worked example with the working in a comment, official docs, or a human-reviewed fixture. **Never** from running the code and pasting the output. Never compute the expectation with the function under test.

### What each test file must cover

- The happy path with realistic input and a full-result assertion.
- Every validation rule: missing, wrong type, too long, negative, empty, bad format.
- Boundary values: zero, one, the maximum, one above, empty array, large input, unicode.
- Permission and ownership: who is allowed, who is refused, and what the refusal looks like.
- Failure paths: the tool crashes, the file is missing, the command exits non-zero for the wrong reason.
- Side effects: the file was rewritten, the row was written, the event was emitted, nothing extra happened.
- Repeat and concurrent calls: the same command twice, two commands at once.
- State after failure: nothing was saved, sent or rewritten.

### TypeScript rules

- Strict compile; no `any`, no `@ts-ignore`, no `!` to make a test compile.
- Invalid input uses `as unknown as T` with a comment.
- Typed factories for test data; no large copied literals.
- `await` every promise.
- Check thrown errors by class and by code or message.
- Freeze time with `vi.useFakeTimers()`; never use the real clock.
- Wait with `vi.waitFor` or by awaiting the real promise; no fixed sleeps.

### Banned patterns

No assertion-free tests; no `toBeDefined()`/`toBeTruthy()` as the only check; no bare `toThrow()`; no `try/catch` that swallows; no `skip`/`todo`/`only`; no changing an assertion to match wrong output; no loosening a check; no snapshot as the only logic check; no real internet; no fixed sleeps; no coverage-chasing; no re-implementing the production formula in the test.

### Mocks

- Mock only what you do not own. This ticket should need almost none.
- Never mock the function under test, the internal modules, the database layer, or `@saas/*`.
- The only sanctioned network double is MSW (D73), and this ticket has no provider call to fake. Do not add MSW handlers.
- If you fake anything, make it behave like the real system, including its errors, and assert the exact arguments and count.

### Mutation testing

- Run Stryker on any TypeScript **production** file you change. Test-only files are excluded from `mutate`.
- The repo gates are `packages/auth` at 100% and `packages/security` at 90%; do not change them.
- Read every survived mutant. Fix the test, not the threshold. Do not add `// Stryker disable` except for an equivalent mutant, with the narrowest form and the reason.
- If this ticket changes no production TypeScript, say so explicitly in the report.

### What to assert for the guardrail harness

- The real command's exit code.
- The message fragment that names the rule.
- That the clean fixture exits zero.
- That the fixture is excluded from the repo-wide run (run the command over the repo and confirm the fixture is not reported).
- That the meta-test passes the fixture path directly, so the exclusion does not hide it.

### Final test report

Include: the behaviours tested in plain English; what was not tested and why; assumptions; any fakes and how closely they match; the Stryker score per changed file and the survivors handled; any disable comments; the exact command and result.

---

## Execution order

Follow this order. Do not skip a step because the change "looks small".

1. **Gather context.** Complete the reading list and the baseline commands above. Write down the baseline `pnpm verify` result.
2. **Plan the slices.** Turn "What remains" into a short ordered list of vertical slices. Each slice is one rule or one document contract, not "all tests" or "all config".
3. **Red.** For each slice, load the `testing` skill, write the behaviour list, then write the failing test at the agreed seam. Run it and confirm it fails for the intended reason.
4. **Green.** Write the minimum implementation that passes. Do not anticipate the next slice.
5. **Repeat.** One slice at a time. Keep `pnpm verify` green between slices where possible; if a slice cannot be green alone, say so and sequence it.
6. **Full gate.** Run `pnpm verify`, `pnpm peers check`, and `pnpm mutation` if the machine allows. Fix every failure.
7. **Code review.** Load the `code-review` skill. Review the diff against the fixed point `HEAD` at the start of the ticket (record the SHA) on both axes: **Standards** (does it follow this repo's documented standards?) and **Spec** (does it implement this ticket and the spec?). Run the two axes as parallel sub-agents, as the skill requires.
8. **Fix.** Address every finding. If you disagree, say why in the report; do not silently ignore a finding.
9. **Final report.** Use the format below.

Do not refactor during the red → green loop. Refactoring belongs to the review stage.

---

## Definition of Done

- Every acceptance criterion above is true.
- `pnpm verify` is green from a clean install.
- `pnpm peers check` is clean.
- The guardrail fixtures prove every Spec 1 rule fails on purpose.
- The template test and the hook tests pass.
- The `code-review` findings are fixed or explicitly rebutted.
- No conflict was resolved by guessing; the precedence order at the top of this ticket was applied every time.
- No product code, schema, route or UI has been added.
- The report below is complete.

---

## Final report format

Write this at the end of your response, and append it under a `## Comments` heading in this ticket file:

1. **What changed** — grouped by ticket (T01.01–T01.08) and by cross-cutting item.
2. **Context read** — the files and decisions you read, and the baseline `pnpm verify` result.
3. **Behaviours tested** — a plain-English list.
4. **Not tested** — what and why.
5. **Assumptions** — where the requirement was unclear and what you did.
6. **Fakes** — any, and how closely they match the real system.
7. **Mutation** — score per changed production file, survivors handled, disable comments.
8. **Commands** — the exact commands run and their results (`pnpm verify`, `pnpm peers check`, `pnpm test`, `pnpm test:e2e`, `pnpm mutation`).
9. **Code review** — the Standards and Spec findings, and how each was resolved.
10. **Deviations** — any place you departed from this ticket or the spec, and why.
11. **Open items** — anything you could not resolve, recorded in the decision log with the blocking ticket ID.

---

## Out of scope

- Any application code, database schema, API route, contract procedure or UI.
- Guardrail fixtures for rules that do not exist yet (crypto in application code, route literals outside `apps`, config invariants, env validation, unscoped queries, the real-package import smoke). Spec 2 per D93.
- MSW handlers. The rule is written; there is no provider call to fake.
- Schemathesis and the checked-in `openapi.json` (D72, M1).
- Infisical and secret sync (D82).
- Real-Postgres test helpers (Spec 3).
- Branch protection configuration. It is not available on GitHub Free private; the ADR records the fact.
- Turning on `knip`'s dependency rules while packages are stubs.
- Changing the mutation gates, the Stryker setup or the existing package suites.
- A Storybook-style component catalog (Spec 5).

## Comments

### Final report (2026-11-20)

**1. What changed**

- **T01.01:** Root `AGENTS.md` now has “How to add a package”. `packages/example/index.ts` imports its private helper with an explicit `.ts` extension so real Node type-stripping can load a renamed copy; its tsconfig enables `allowImportingTsExtensions`. New `tests/template.test.ts` proves the entry-point import works and that a `lib/` deep import fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` (Node) and `TS2307` (tsc). `packages/README.md` now calls the template permanent.
- **T01.02:** Added `docs/adr/template.md`, `docs/README.md` (index to the versioned `docs/saas/` files, with no duplicates) and `docs/adr/0009-governance-is-enforced-by-access.md`. The docs check stays in `tests/repo.test.ts` (N5) and has a missing-file fixture.
- **T01.03:** Six lint fixtures, a format fixture and a type fixture with clean counterparts; all are driven by the guardrail meta-test and excluded from the repo-wide runs.
- **T01.04:** Added `no-hand-written-crypto` and the JSX/call pair `no-literal-route` / `no-literal-route-call` (ast-grep needs two parsers). `pnpm peers check` is step 3 of `verify` and a CI step. Added boundary, URL, direct-fetch, env, catch, delay, TODO-throw, crypto, route, duplication, knip, peers and docs fixtures with per-tool exclusions.
- **T01.05:** `lefthook.yml` replaces Husky: parallel pre-commit, serial pre-push, commit-msg commitlint. `prepare` runs `lefthook install`; `.husky/`, `lint-staged` and its config block are gone. `.gitattributes` forces LF. `scripts/hooks/secret-scan.mjs` wires gitleaks to staged files. New `tests/hooks.test.ts` uses throwaway git repositories for all four hook behaviours.
- **T01.06:** 13-step `verify` order with peers third; `docs/ARCHITECTURE.md` §10.3 amended. `renovate.json` replaces Dependabot; self-hosted `.github/workflows/renovate.yml` added because the account cannot install the Mend app. Weekly gate is Mon+Thu 04:00 UTC. Both scheduled workflows call `scripts/github/red-run-issue.mjs` behind `if: failure()` with `issues: write`. CI runs typecheck on `renovate/**` and installs Chromium for the smoke spec. Dry run recorded in `docs/runbooks/verify-gate.md`.
- **T01.07:** Playwright has a static `webServer` over `apps/marketing/dist/client`, desktop and Pixel 7 projects, and `e2e/smoke.spec.ts`; `--pass-with-no-tests` is gone from script, CI and Vitest. V8 coverage and `test:coverage` added without thresholds; `tests/setup/fast-check.ts` configures 200 cases and `fast-check.test.ts` counts them.
- **T01.08:** Root `AGENTS.md` carries the 15 rules, grouped commands, four how-tos, stop-and-ask, flaky-test and dependency-intake policies. All 12 app/package `AGENTS.md` files use the two required headings; all READMEs have `## Entry points`; `packages/example/GLOSSARY.md` carries the nine phase-one terms; `tests/repo.test.ts` enforces all of it plus the stub flag.
- **Cross-cutting:** `"stub": true` in all 12 workspace manifests; knip dependency rules remain off; `docs/dev-setup.md` updated for `.npmrc` and Lefthook; `.npmrc` and `.gitattributes` added.

**2. Context read**

Decisions D49–D73 and inherited pins (especially D8, D35–D48, D60, D93, D111, D150), root `AGENTS.md`, the full spec and ticket, `docs/ARCHITECTURE.md` (§§9, 10, especially §10.3), all touched `README.md`/`AGENTS.md`/`GLOSSARY.md`, `docs/dev-setup.md`, the ADRs, and every gate config before changing it. Baseline: Node v26.13.1, pnpm 12.8.1, `git log` at `70f3c52`; baseline `pnpm verify` failed at `format:check` on pre-existing unformatted `docs/ARCHITECTURE.md` and untracked `docs/saas/*`. Those files were formatted, not rewritten. `pnpm peers check` was already clean.

**3. Behaviours tested**

Lint budgets (line count, complexity, TODO, `any`, non-null, floating promise), Prettier, TypeScript, entry-point boundary, URL scanner, all seven structural rules plus the crypto/route additions, jscpd, knip, peers, docs/heading/entry-point/stub contracts, template import vs deep import in Node and TypeScript, the four hook behaviours, 200-case fast-check default, and the Playwright smoke spec at both viewports. Every fixture is proven excluded from its repo-wide run.

**4. Not tested**

Workflow YAML (dry run only, per spec §7.6), Renovate's third-party behaviour, Stryker scores beyond the existing gates, and any product behaviour (none exists). The red-run issue script is reviewed, not executed against GitHub.

**5. Assumptions**

The second developer machine was not available; `engines` stays `>=26` and `.npmrc` enables `engine-strict` on that basis (O-S1-01). No repo admin, so the self-hosted Renovate workflow was added and a `RENOVATE_TOKEN` secret is required (O-S1-02). Both developer handles are not recorded anywhere; the red-run script uses the `DEVELOPERS` repository variable with an owner/actor fallback (O-S1-03). `docs/saas/*` and `docs/TECH-STACK-AND-TOOLS.md` were untracked at the start; the former were committed because `docs/README.md` indexes them, the latter was left unstaged and only formatted so the gate stays green.

**6. Fakes**

The hook test supplies a fake `gitleaks` command that behaves like the real CLI's `version` and staged-scan paths. This is a deliberate exception to D73's MSW-only rule: it doubles a third-party binary that cannot be installed here, not a network provider or an internal module. No `@saas/*`, Drizzle or internal module is mocked.

**7. Mutation**

`pnpm mutation`: `packages/security` 94.01% (gate 90, 249 killed, 10 equivalent survivors, 46 runtime errors from invalid-CIDR table mutants); `packages/auth` 100% (gate 100). No mutation-gated production TypeScript changed. The only production TS edit was `packages/example/index.ts` (explicit `.ts` import), which has no Stryker config. No `// Stryker disable` comments were added.

**8. Commands**

`pnpm verify` — exit 0, 13 steps in order, 21 files / 201 tests passed. `pnpm peers check` — “No peer dependency issues found”. `pnpm test` — 201 passed. `pnpm test:e2e` — 2 passed (desktop + mobile). `pnpm mutation` — all gates met. `pnpm install` — passes with `.npmrc` active. Full command outputs were captured to temporary logs during the run.

**9. Code review**

Fixed point `70f3c52`; commit `e565174`; both axes ran in parallel sub-agents.

- **Standards — 4 findings + 3 smells.** Fixed: config-helper detection now also requires/validates `## Config keys`; duplicated process/copy helpers extracted to `tests/support/process.ts`; the red-run issue script extracted to one shared file instead of duplicated inline YAML; CI Playwright retries removed to honour D63. Rebutted: the fake gitleaks binary (no alternative without installing a third-party CLI, and no internal module is mocked); `process.env` in root test/build config (pre-existing pattern, out of application source); untouched per-package glossaries (no new domain terms; the ticket scopes glossary work to the template). The “shotgun” fixture-exclusion smell is inherent to eight unrelated tool config formats and is enforced by a meta-test.
- **Spec — 8 findings.** Fixed: Renovate schedule is weekly Monday; `renovate.yml` runner added; red-run issues use a configurable `DEVELOPERS` variable so both handles can be named; fixture-exclusion assertion extended to all eight tools. Rebutted: the dry run uses committed fixtures instead of throwaway CI branches (recorded deviation); `docs/saas/*` were pre-existing untracked source documents needed by the docs index, not newly authored content. The final report is this section.

**10. Deviations**

- Two ast-grep rule IDs for the route rule (`no-literal-route` for JSX, `no-literal-route-call` for `navigate`/`redirect`) because ast-grep's TypeScript and Tsx parsers are separate.
- The fixture harness is seeded with Spec 1 rules only, per D93; no Spec 2 fixtures or MSW handlers.
- CI dry run recorded from fixtures, not branches; the smoke spec is replaced by real flows in a later spec.

**11. Open items**

O-S1-01 (second machine's Node version), O-S1-02 (`RENOVATE_TOKEN` or Mend app), O-S1-03 (`DEVELOPERS` variable) — all recorded in `.scratch/stack-reconciliation/decisions.md` with this ticket's ID.

### Closure (2026-11-20)

This ticket and Spec 1 are closed. Spec 1 had exactly one implementation ticket
— this file — covering all eight work items T01.01–T01.08, so closing it closes
the whole spec. Final tree: commit `8442647` on `chore/spec-1-foundation`,
pushed to `origin`. `pnpm verify` is green with all
thirteen checks (21 files / 201 tests, desktop and mobile smoke specs),
`pnpm peers check` is clean, and `pnpm mutation` meets the 90/100 gates.

All work items are complete. Two checkboxes are deliberately left unticked: the
CI dry-run item (closed with the documented fixture-based deviation) and
`engine-strict` on the second developer machine (open item O-S1-01). O-S1-02 and
O-S1-03 are the other owner actions. See the final report above for the full
account of what ran, what passed and what could not be verified here.
