<!--
Template: ticket.md
Copy to .scratch/<feature-slug>/issues/<NN>-<slug>.md and replace every <...>.
Keep the section order. Delete only the sections marked [optional].
Delete every "Worked example" blockquote before committing.
-->

# <NN>: Spec <N> — <Title>

**Status:** <needs-triage | needs-info | ready-for-agent | ready-for-human | wontfix | closed>
**Closed:** <YYYY-MM-DD> — commit `<sha>`, branch `<branch>` <!-- only when Status: closed -->
**Category:** <enhancement | bug>
**Blocked by:** <spec and commit, or "None (can start immediately)">
**Milestone:** M<0>
**Source spec:** `.scratch/spec-<N>-<slug>/spec.md`
**Source tickets:** `docs/saas/phase-one-tickets.md` §<n> (<T0N.01–T0N.0M>)
**Source decisions:** `.scratch/stack-reconciliation/decisions.md` <D-ids>
**Architecture:** `docs/ARCHITECTURE.md` §<n> (the only architecture document)

---

## Source of truth (read before anything else)

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** For each question, the recorded answer is the one in force. Where a ticket and a decision disagree, the decision wins; where the decision log is silent, the ticket's scope item stays exactly as written.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** <Name the sections this ticket relies on.> It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. `docs/saas/architecture (4).md` is a source document, not "the architecture doc"; `docs/ARCHITECTURE.md` is.
4. **This ticket and its spec describe the work.** They never override 1–3. If they appear to, the higher source is right and this ticket has a bug: record it and fix it.

<One sentence on the frontier: is it empty, or are there open items? If empty, say so; a new question is then a genuine gap, not a re-litigation.>

---

## What to build

<One paragraph: the deliverable, in plain terms.>

When this ticket is done:

- <Observable outcome>.
- <Observable outcome>.
- <Observable outcome>.

<Why this is one ticket rather than several: the shared deliverable, the dependency chain, or the fact that splitting would let a half-built piece ship.>

This ticket builds **no product feature**. <Name the things it must not build: application code, schema, mounted route, UI.>

---

## Why this ticket exists

<The concrete gap, with files. Then a short bullet list of what is missing.>

- <Gap>.
- <Gap>.
- <Gap>.

A decision that exists only in a document is a decision the next agent will re-make. This ticket turns <N> settled decisions into <the deliverable> with tests.

---

## Before you write anything: gather context (mandatory)

Do not start implementing from this ticket alone. Work through this list in order and keep notes.

1. **Load the `tdd` skill** and drive every slice red → green → refactor. Load the `testing` skill before writing any test. Load `code-review` over the finished diff. If your agent setup names these differently, follow the local convention and say why in your report.
2. **Read the decisions that bind this ticket** in `.scratch/stack-reconciliation/decisions.md`:
   - Spec <N>: <D-ids>.
   - Inherited: <D-ids, with the one-line consequence of each>.
3. **Read `AGENTS.md` at the repo root.** It carries the map, the 15 rules, the pins and the working rules.
4. **Read `docs/ARCHITECTURE.md` §<n>.** When it is silent, read the relevant source under `docs/saas/`.
5. **Read the full spec** at `.scratch/spec-<N>-<slug>/spec.md`. It is the authoritative detail: current state, every ticket, the decision table, the seams, the phases, the traps and the precedence.
6. **Read the local `README.md`, `AGENTS.md` and `GLOSSARY.md`** of every app and package you touch. <Call out any file that describes the target design ahead of the code, so it is not mistaken for evidence.>
7. **Run the baseline** and record the output:
   - `git status` and `git log --oneline -5`
   - `node --version` and `pnpm --version`
   - `pnpm verify`
   - `pnpm mutation` if the machine allows

**Stop-and-ask rule.** If a requirement is unclear, or a decision belongs to the owner, record it in `.scratch/stack-reconciliation/decisions.md` as an open item with the ticket ID it blocks and stop. Never hard-code a guess. If two documents disagree, apply the precedence at the top of this ticket. <If the frontier is empty, say that a new question is a genuine gap, not a re-litigation.>

---

## What is already done (do not rebuild)

Verify each item before assuming it is done; the repo moves. If something here is missing, say so in your report rather than silently rebuilding it.

| Area   | Already in place (from <previous spec>)   |
| ------ | ----------------------------------------- |
| <Area> | <What exists, with paths and test files.> |
| <Area> | <...>                                     |
| <Area> | <...>                                     |

**Not yet present:** <the exact gap list. This is the complement of the table and the starting point for the work.>

---

## What remains (the work)

Every item below is in scope. Work in the order given in **Execution order**; each phase must leave `pnpm verify` green.

### T0N.01 — <Title>

**Requirement:** <REQ-ID(s), or omit this line when none is named.>

- [ ] <Concrete item. Start with a verb. Name the file.>
- [ ] <Concrete item.>
- [ ] <Concrete item.>

> **Worked example (Spec 2, T02.01).**
>
> **Requirement:** LOC-01, BIL-02.
>
> - [ ] Create the five root entries (`site`, `plans`, `routes`, `limits`, `defaults`) and private `lib/`; expand `exports` to the five root subpaths. Targets stay root files (D43). Clear `stub` when the invariants pass.
> - [ ] Write `site.ts` with D95/D108/D156–D158: `Splashh`, canonical `https://splashh.me`, `app.`/`api.`, `www` redirect, `support@splashh.me`, no social links, tagline, sender name, default `en`, supported `["en"]`. All are config values.
> - [ ] Write `plans.ts`: plan key and display name (`pro` / `Pro`), intervals, the two Dodo product-id env names, quotas and a pure `entitlementsFor(planId)`. Prices and interval values live here; displayed copy is resolved through the message layer.
> - [ ] Write `routes.ts`: typed builders by surface only for routes whose files exist; `reservedSlugs` for unbuilt names; slug rules and reserved list, matched exactly and case-insensitively.
> - [ ] Write `limits.ts`: every numeric family — rate limits, per-IP ceilings, budget, click buffer, ops retention, upload sizes, block counts, text lengths, new-account sending, pause thresholds, grace period, export time and the short-link max. Reminder timing is in `defaults.ts`, not here.
> - [ ] Write `defaults.ts`: double opt-in, one 12-hour reminder, 8-hour confirmation TTL, timing-token bounds, badge on and removable, analytics retention and the static product flags.
> - [ ] Add Vitest invariants: unique paths, leading slash, no trailing slash except `/`, reserved names disjoint from route segments, positive integers, unique plan ids, lowercase URL-safe slugs. Assert concrete expected values, not just "all unique".
> - [ ] Add the route-file-on-disk test and the product-name grep test. Keep config a leaf.

### T0N.02 — <Title>

<Repeat the same shape for every source ticket. If the source tickets file lists seven tickets, this section has seven subsections. A missing subsection is a scope hole.>

### Cross-cutting

- [ ] <Docs: every touched package's `README.md`, `AGENTS.md` and `GLOSSARY.md`.>
- [ ] <Guardrail fixtures: the new fixtures and their per-tool excludes.>
- [ ] <Stub flags: clear only where acceptance passes.>
- [ ] <Dependency justification: why not the standard library or an existing package, bundle cost, maintenance signal.>
- [ ] <Run `pnpm verify` and `pnpm mutation`; record the final report.>

---

## Decisions that bind this ticket

These are not suggestions. The "Action" column is what this ticket must do.

| ID    | Decision                        | Action                      |
| ----- | ------------------------------- | --------------------------- |
| D<id> | <The decision in one sentence.> | <What this ticket must do.> |
| D<id> | <...>                           | <...>                       |

Inherited pins: <D-ids>. <Short version of the consequence of each: no package build step, leaf packages stay leaves, one HTTP client, no `lib/` export targets, no mutation inside `verify`, no duplicate rule, no invented product values.>

### Conflicts and rulings (do not re-litigate) [optional]

<Only if the spec has conflicts. Each ruling is an application of the precedence, not a new decision.>

- **<Source A> vs <Source B>.** Ruling: <the resolution>. <What not to do.>
- **<Source A> vs <Source B>.** Ruling: <...>.

---

## Acceptance criteria

- [ ] `pnpm verify` passes.
- [ ] <Every observable outcome from "What to build", one per checkbox.>
- [ ] <The spec-specific proof: fixtures, smoke, invariants, parity tests.>
- [ ] No product code, database schema, mounted route or UI has been added. <Adjust to the ticket's scope.>
- [ ] No conflict was resolved by guessing: `decisions.md` won, then `docs/ARCHITECTURE.md`, then `docs/saas/`, then this ticket.

---

## Test requirements (read the `testing` skill before writing any test)

### Seams

The seams are already agreed; do not ask again.

1. **<Seam> (highest seam).** <What it drives and what it asserts.>
2. **<Seam>.** <...>
3. **<Seam>.** <...>

No additional seam. <Why.>

### Before writing a test

- Write the behaviour down in plain English at the top of the test file: what it must do, what it must refuse, what happens when things go wrong.
- If the requirement is unclear, ask. Do not guess and then lock the guess in.
- Expected values must come from the requirement, a hand-worked example with the working in a comment, official docs, or a human-reviewed fixture. **Never** from running the code and pasting the output. Never compute the expectation with the function under test.

### What each test file must cover

- The happy path with realistic input and a full-result assertion.
- Every validation rule: missing, wrong type, too long, negative, empty, bad format.
- Boundary values: zero, one, the maximum, one above, empty array, large input, unicode.
- Permission and ownership: who is allowed, who is refused, and what the refusal looks like.
- Failure paths: <the failure modes this ticket has — expiry, tamper, timeout, unavailable dependency, malformed input>.
- Side effects: <what must be observed, and what must not happen>.
- Repeat and concurrent calls: <the same request twice, two checks at once, a retry after a failure>.
- State after failure: nothing was saved, sent or rewritten.

### TypeScript rules

- Strict compile; no `any`, no `@ts-ignore`, no `!` to make a test compile.
- Invalid input uses `as unknown as T` with a comment.
- Typed factories for test data; no large copied literals.
- `await` every promise.
- Check thrown errors by class and by code or message.
- Freeze time with `vi.useFakeTimers()`; never use the real clock for token expiry or rate-limit windows.
- Wait with `vi.waitFor` or by awaiting the real promise; no fixed sleeps.

### Banned patterns

No assertion-free tests; no `toBeDefined()`/`toBeTruthy()` as the only check; no bare `toThrow()`; no `try/catch` that swallows; no `skip`/`todo`/`only`; no changing an assertion to match wrong output; no loosening a check; no snapshot as the only logic check; no real internet; no fixed sleeps; no coverage-chasing; no re-implementing the production formula in the test.

### Mocks

- Never mock the function under test, internal modules, `@saas/*`, Drizzle or the database layer (D73).
- <Real backends this ticket uses — real Postgres, the real Redis shim, the real compiler, the real resolver — never an in-memory fake.>
- MSW is the only network double, Vitest only, with `onUnhandledRequest: "error"`; handlers are captured real responses, not hand-typed guesses. Use it only for third-party failure paths a sandbox cannot produce.
- <The injection seams this ticket uses> — not `vi.mock`.

### Mutation testing

- Run Stryker on any TypeScript **production** file you change in the gated packages (`auth` 100%, `security` 90%). Do not change the gates.
- Read every survived mutant. Fix the test, not the threshold. Do not add `// Stryker disable` except for an equivalent mutant, with the narrowest form and the reason.
- If this ticket changes no production TypeScript under a gated package, say so explicitly in the report.

### What to assert for the guardrail fixtures [optional]

- The real command's exit code.
- The message fragment that names the rule.
- That the clean fixture exits zero.
- That the fixture is excluded from the repo-wide run.
- That the meta-test passes the fixture path directly, so the exclusion does not hide it.

### Final test report

Include: the behaviours tested in plain English; what was not tested and why; assumptions; any fakes and how closely they match; the Stryker score per changed file and the survivors handled; any disable comments; the exact command and result.

---

## Execution order

Follow this order. Do not skip a step because the change "looks small". Steps 1–3 are spec §8; steps 4–8 are the TDD loop.

0. **Gather context.** Complete the reading list and baseline commands above. Record the baseline `pnpm verify` result.
1. **<Phase>.** <What lands, and what must be true at the end.>
2. **<Phase>.** <...>
3. **<Phase>.** <...>
4. **Final proof.** Run `pnpm verify`, `pnpm mutation`, and the CI dry run if the machine allows. Record any open item in `decisions.md` with the ticket it blocks.
5. **Plan the slices.** Turn the work list into an ordered set of vertical slices. Each slice is one helper or one contract, not "all config".
6. **Red → green.** For each slice, load `testing`, write the behaviour list, write the failing test at the agreed seam, confirm it fails for the intended reason, then write the minimum implementation. Keep `pnpm verify` green between slices.
7. **Code review.** Load `code-review`. Review the diff against the fixed point `HEAD` at the start of the ticket (record the SHA) on both axes: **Standards** and **Spec**, as parallel sub-agents. Fix every finding or rebut it explicitly in the report.
8. **Final report.** Write the format below and append it under `## Comments`.

Do not refactor during the red → green loop. Refactoring belongs to the review stage.

---

## Definition of Done

- Every acceptance criterion above is true.
- `pnpm verify` is green from a clean install; `pnpm mutation` meets the existing gates.
- The spec's open items are still closed — no new question was resolved by a guess.
- <The spec-specific proofs: fixtures, smoke, invariants, parity tests.>
- Every touched package's three docs are current; `stub` flags are cleared only where acceptance passes.
- The code-review findings are fixed or explicitly rebutted.
- No product code, database schema, mounted route or UI has been added.
- The report below is complete.

---

## Final report format

Write this at the end of your response, and append it under a `## Comments` heading in this ticket file:

1. **What changed** — grouped by ticket and by cross-cutting item.
2. **Context read** — the files and decisions you read, and the baseline `pnpm verify` result.
3. **Behaviours tested** — a plain-English list.
4. **Not tested** — what and why.
5. **Assumptions** — where the requirement was unclear and what you did.
6. **Fakes** — any, and how closely they match the real system.
7. **Mutation** — score per changed production file, survivors handled, disable comments.
8. **Commands** — the exact commands run and their results (`pnpm verify`, `pnpm test`, `pnpm mutation`).
9. **Code review** — the Standards and Spec findings, and how each was resolved.
10. **Deviations** — any place you departed from this ticket or the spec, and why.
11. **Open items** — anything you could not resolve, recorded in the decision log with the blocking ticket ID.

---

## Out of scope

- <What this ticket does not do> — <the spec that owns it>.
- <What this ticket does not do> — <the spec that owns it>.
- <A rule that is written but not enforced yet> — <the trigger that turns it on>.

---

## Comments

<Append the final report here when done. Do not rewrite history.>
