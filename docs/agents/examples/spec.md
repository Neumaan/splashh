<!--
Template: spec.md
Copy to .scratch/<feature-slug>/spec.md and replace every <...>.
Keep the section order. Delete only the sections marked [optional].
Delete every "Worked example" blockquote before committing.
-->

# Spec <N> — <Title>

Status: <needs-triage | needs-info | ready-for-agent | ready-for-human | wontfix | closed>
Closed: <YYYY-MM-DD> (commit <sha>; branch <branch>) <!-- only when Status: closed -->
Category: <enhancement | bug>
Source tickets: `docs/saas/phase-one-tickets.md` §<n> (<T0N.01–T0N.0M>)
Source decisions: `.scratch/stack-reconciliation/decisions.md` <D-ids> (the settled Spec <N> decisions), plus the inherited pins <D-ids>
Architecture: `docs/ARCHITECTURE.md` §<n> (the only architecture document)
Implementation ticket: `.scratch/spec-<N>-<slug>/issues/01-spec-<N>-<slug>.md`
Milestone: M<0>
Depends on: <spec and commit, or "nothing">
Builds: <one sentence: the deliverable, and what it must not include>

---

## 0. How an agent should read this spec

<2–4 sentences: what kind of artefact this spec is, and why its deliverables are shaped the way they are. Name the one thing an agent is most likely to get wrong.>

<Three to five things an agent must not "improve" away. Each is a rule, not a preference. A good test: would an agent who "simplified" it produce a change you would reject in review? If yes, it belongs here.>

1. **<Rule>.** <Why it exists and what not to do instead.>
2. **<Rule>.** <Why it exists and what not to do instead.>
3. **<Rule>.** <Why it exists and what not to do instead.>

> **Worked example (Spec 2).**
>
> 1. **On a conflict, `decisions.md` wins.** The tickets were written before the grilling. Where a ticket says one thing and `decisions.md` says another, use the decision.
> 2. **What no decision overrides stays as the ticket wrote it.** Record an open item only when a value is missing — never delete the item and never invent the value.
> 3. **Config is a pure leaf.** It imports no workspace package, runs no Node API, and has no runtime validation dependency.

### Source of truth and precedence

When two documents disagree, resolve it in this order. Do not guess and do not "average" the answers.

1. **`.scratch/stack-reconciliation/decisions.md` is the only truth for decisions.** For each question, the recorded answer is the one in force. Where a ticket and a decision disagree, the decision wins; where the decision log is silent, the ticket's scope item stays exactly as written.
2. **`docs/ARCHITECTURE.md` is the only architecture document.** <Name the sections this spec relies on.> It is not a decision log, so the decision log wins on any decision.
3. **The source files under `docs/saas/`** — `phase-one-tickets.md`, `phase-one-specs (4).md`, `architecture (4).md`, `feature (5).md`, `prd (4).md`, `phase-one (6).md`, `techstack (5).md`, `opensource (5).md` — are consulted only when the two above are silent. `docs/saas/architecture (4).md` is a source document, not "the architecture doc"; `docs/ARCHITECTURE.md` is.
4. **This spec and its ticket describe the work.** They never override 1–3. If they appear to, the higher source is right and this spec has a bug: record it and fix the spec.

A decision recorded in `decisions.md` always beats a sentence in `docs/ARCHITECTURE.md`, a file in `docs/saas/`, or this spec. The reverse is never true.

Read in this order before writing code:

1. `.scratch/stack-reconciliation/decisions.md` — the settled Spec <N> decisions named in the header.
2. Root `AGENTS.md` — the 15 working rules, the pins and the stop-and-ask rule.
3. `docs/ARCHITECTURE.md` §<n>.
4. This spec, then the ticket subsections in §5.
5. The local `AGENTS.md`, `README.md` and `GLOSSARY.md` of every package you touch.

---

## 1. Problem Statement

<What is broken or missing today, in concrete terms. Name the files, the gap and the consequence. Do not describe the solution here.>

<Then the evidence, as a short list. Each line is a fact a reader can verify: a missing export, a missing test, a decision recorded but not applied.>

- <Fact>.
- <Fact>.
- <Fact>.

For the owner, the failure mode is the same: **<one sentence naming the failure mode>.**

## 2. Solution

<What "done" looks like, as a list of observable outcomes. Start with the main deliverable, then the supporting ones. Each bullet is something a reviewer can check.>

When this spec is done:

- <Outcome>.
- <Outcome>.
- <Outcome>.

If this is a guardrail spec, the measure of success is negative: **<what a deliberately broken change must do — fail, with a message that names the rule and the file>.** Otherwise state the observable measure a reviewer can check.

---

## 3. Current state — what already exists

Factual inventory as of <YYYY-MM-DD>, after <previous spec/commit>. An agent must verify it before starting; the repo moves.

### 3.1 Present and working

| Area   | What exists                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------ |
| <Area> | <Files, exports, tests, commands. Be specific enough that a reader can tell whether it is still true.> |
| <Area> | <...>                                                                                                  |
| <Area> | <...>                                                                                                  |

### 3.2 Recorded but not applied (the work of this spec)

| Gap   | Evidence                                                       |
| ----- | -------------------------------------------------------------- |
| <Gap> | <The decision ID and the file or command that proves the gap.> |
| <Gap> | <...>                                                          |

### 3.3 Verified facts the agent can rely on

- <Fact> — <how it was verified: a command, a file, a test result>.
- <Fact> — <...>.
- <Fact> — <...>.

---

## 4. User Stories

<One numbered list. Each story: "As a <role>, I want <capability>, so that <outcome>." No story without a testable outcome. Cover happy paths, refusals, failure modes, operator actions, maintainer actions and agent actions. A spec of this depth normally has 20–100 stories; if you have five, the scope is not understood yet.>

1. As a <role>, I want <capability>, so that <outcome>.
2. As a <role>, I want <capability>, so that <outcome>.
3. As a <role>, I want <capability>, so that <outcome>.

---

## 5. Ticket coverage

The tickets define **scope**. Each subsection restates the ticket's work in neutral terms, then gives the current state, the settled decisions that answer it, and the remaining work. Where a ticket conflicts with `decisions.md`, only the decision is recorded; where no decision covers a ticket item, the ticket's wording is kept as-is and only a missing value becomes an open item. An agent builds only what a ticket lists; anything else is out of scope.

### T0N.01 — <Title>

**Requirement:** <REQ-ID(s), or "none named".>

**Ticket asks for:** <the ticket's deliverables in neutral terms. Do not copy marketing prose.>

**Acceptance (ticket):** <the ticket's acceptance list, restated as observable outcomes.>

**Tests (ticket):** <the ticket's test list.>

**Current state:** <what exists today, with file paths and the exact gap. "Exists" means verified, not assumed.>

**Settled decisions:**

- **D<id>** — <the decision in force, plus the consequence for this ticket. If the decision supersedes the ticket's wording, say so and say why.>
- **D<id>** — <...>.

**Work remaining:**

- <Concrete, checkable item. Start with a verb. Name the file.>
- <Concrete, checkable item.>
- <Concrete, checkable item.>

**Decisions needed:** <"none", or the open item ID and what it blocks. A missing value is recorded in `decisions.md`; it is never filled with a guess.>

> **Worked example (Spec 2, T02.01).**
>
> **Requirement:** LOC-01 (product name), BIL-02 (plan in config).
>
> **Ticket asks for:** `site.ts` (product name, tagline, support email, sender names, default language, supported languages, canonical origin), `plans.ts` (the single paid plan: key, display name, Dodo product-id env names, entitlements), `routes.ts` (typed route constants by surface plus a reserved-slug list), `limits.ts` (all numeric limits), config validation, and a route-file-exists test helper.
>
> **Acceptance (ticket):** changing the product name updates interface, emails and metadata with no other code change; config validation fails fast with a readable message.
>
> **Current state:** `index.ts` is `export {}`; `stub: true`; one `exports` entry; no tests.
>
> **Settled decisions:** D78 (five root entry points), D80 (`as const satisfies` + Vitest invariants), D95/D108 (name, origin, subdomains), D76/D97/D98/D109 (plan values).
>
> **Work remaining:** create the five root entry files and a private `lib/`; write `site.ts` with the D108 values; write `plans.ts` with the plan key and display name (`pro` / `Pro`) and a pure `entitlementsFor(planId)`; write `routes.ts` with only the routes whose files exist; write `limits.ts` with every numeric family; add the invariants and the route-on-disk test; keep config a leaf.
>
> **Decisions needed:** none.

### T0N.02 — <Title>

<Repeat the same eight fields for every source ticket. If the source tickets file lists seven tickets, this section has seven subsections. A missing subsection is a scope hole.>

---

## 6. Implementation Decisions

### 6.1 Inherited pins that this spec must not break

These are already applied. They are restated because an agent will be tempted to "simplify" one of them.

| ID    | Pin                        | Consequence for this spec |
| ----- | -------------------------- | ------------------------- |
| D<id> | <The pin in one sentence.> | <What not to do.>         |
| D<id> | <...>                      | <...>                     |

### 6.2 The settled Spec <N> decisions, with action

| ID    | Decision                 | Action in this spec                                   |
| ----- | ------------------------ | ----------------------------------------------------- |
| D<id> | <The decision in force.> | <What this spec must do, or "Keep." or "Do nothing."> |
| D<id> | <...>                    | <...>                                                 |

### 6.3 Decisions this spec makes (engineering shapes)

These are not new product decisions. They resolve implementation questions the tickets and the decision log leave open.

**N1 — <Shape>.** <What it is, why, and the exact consequence. If it clarifies a decision, say which one. If it deviates from a ticket, say why and record the deviation.>

**N2 — <Shape>.** <...>

**N3 — <Shape>.** <...>

> **Worked example (Spec 2, N1).**
>
> **N1 — Config has five root entries, not one barrel.** `site`, `plans`, `routes`, `limits` and `defaults` are separate subpath exports because marketing bundles config and must not bundle plan quotas. A barrel would pull every value into the Worker. Implementation lives in `lib/`; only root files are exported (D43, D78).

### 6.4 <Domain shape — config package> [optional]

<Use only if the spec owns a config package. State the entry points, the shape of each file, what is `as const`, what is a pure function, and what must never enter the package (Node APIs, workspace imports, runtime validators).>

### 6.5 <Domain shape — error contract> [optional]

<Use only if the spec owns an error vocabulary. Give the closed code union, the code → status → meaning → retryable table, the `details` shapes, the SQLSTATE map and the request-id rule.>

### 6.6 <Domain shape — rate limits / capability matrix / pipeline> [optional]

<Use only if the spec owns a numeric matrix, a capability matrix, a verify pipeline or a CI split. A table is better than prose. State every value and where it lives.>

### 6.7 <Domain shape — environment and secrets> [optional]

<Use only if the spec owns env validation. Give the per-app prefix, the required keys, the optional keys and what "absent" means, the fail-fast rule and the `.env.example` parity rule.>

### 6.8 <Domain shape — guardrail fixtures> [optional]

<Use only if the spec extends the guardrail harness. List each new fixture, the rule it proves, and the per-tool exclusion it needs.>

---

## 7. Testing Decisions

### 7.1 What makes a good test here

A good test in this spec:

- **Asserts external behaviour.** <What "external" means here: a command's exit code, a public entry point, a response, a stored row.>
- **Fails for one reason.** <One fixture, one violation, one expected message.>
- **Uses the real boundary.** <The real compiler, the real resolver, the real Postgres, the real Redis shim — whichever applies.>
- **Does not mock internal modules.** D73 forbids `vi.mock`/`vi.spyOn` on `@saas/*`, Drizzle or any internal module. The only sanctioned network double is MSW.

### 7.2 The seams

**Seam 1 — <name> (highest seam).** <What it drives and what it asserts.>

**Seam 2 — <name>.** <...>

**Seam 3 — <name>.** <...>

No additional seam. <Why. If the CI workflow is proven by a one-time dry run, say so here.>

> **Worked example (Spec 2, Seam 1).**
>
> **Seam 1 — Pure-data invariants (highest seam).** One Vitest project drives config invariants, error-table mapping, role-matrix permissions and environment schemas through their public entries with injected data. No I/O, no mocks. This is the seam for every closed union and every `as const satisfies` table.

### 7.3 Modules under test

- <File or module> — <what it proves>.
- <File or module> — <...>.

### 7.4 Prior art

- `<path>` — <what it already proves; extend it rather than creating a second shape.>
- `<path>` — <...>.

### 7.5 Fixture layout and exclusions [optional]

<If the spec adds guardrail fixtures: the directory, the per-tool ignore entries, and the rule that the meta-test passes the fixture path directly so the exclusion does not hide it. List every tool that must ignore the fixtures.>

### 7.6 What is deliberately not tested

- <What> — <why>.
- <What> — <why>.

---

## 8. Execution order

Do the work in this order. Each phase leaves `pnpm verify` green.

1. **<Phase>.** <What lands, and what must be true at the end.>
2. **<Phase>.** <...>
3. **<Phase>.** <...>
4. **Final proof.** Run `pnpm verify`; run `pnpm mutation` if the machine allows; run the CI dry run once if this spec changes CI and record it in `docs/runbooks/`.

---

## 9. Definition of Done

- `pnpm verify` exits 0 and runs the checks in the required order.
- <Every acceptance criterion from §5, restated as a check.>
- <The spec-specific proof: fixtures, smoke, invariants, parity tests.>
- <Every touched package's `README.md`, `AGENTS.md` and `GLOSSARY.md` is current.>
- No product code, database schema, mounted route or UI has been added. <Adjust to the spec's scope.>
- The open items in §11.3 are closed or recorded in `decisions.md` with the ticket they block.
- The final report is appended to the ticket.

---

## 10. Out of Scope

- <What this spec deliberately does not do> — <the spec that owns it>.
- <What this spec deliberately does not do> — <the spec that owns it>.
- <A rule that is written but not enforced yet> — <the trigger that turns it on>.

---

## 11. Further Notes

### 11.1 Conflicts an agent will hit, and the ruling

**Before reading the rulings, apply the precedence in §0:** `decisions.md` is the only truth; `docs/ARCHITECTURE.md` is the only architecture doc; `docs/saas/` is consulted only when both are silent; this spec never overrides any of them. Every ruling below is an application of that order.

- **<Source A> vs <Source B>.** Ruling: <the resolution>. See N<k>. <What not to do.>
- **<Source A> vs <Source B>.** Ruling: <...>.

> **Worked example (Spec 2).**
>
> **D77 vs the T02.01 wording (where the reminder lives).** Ruling: the ticket says `limits.ts`; D77 and `docs/ARCHITECTURE.md` §3 put it in `defaults.ts`. The decision wins on placement only; the value and the ticket item stay in scope. Do not delete the reminder or duplicate it in both files.

### 11.2 Traps

- **<Trap>.** <Why it bites, and the fix.>
- **<Trap>.** <...>
- **<Trap>.** <...>

> **Worked example (Spec 1).**
>
> **Fixtures that fail the gate they test.** Every tool must exclude `tests/guardrails/fixtures/**`. Missing one exclusion turns `pnpm verify` red for a reason unrelated to the change, and the next agent "fixes" it by deleting the fixture.

### 11.3 Open items this spec does not close

- <Item> — <who owns it, what it blocks, where it is recorded>.
- <Item> — <...>.

If the frontier is empty, say so explicitly: **The Spec <N> frontier is empty.** Then list any carry-forward items from earlier specs that this spec does not touch.

---

## 12. Handoff

The next agent should be able to start at §8 phase 1 and finish at §9 without asking a question. If a question does arise, it goes into `.scratch/stack-reconciliation/decisions.md` as an open item naming the ticket it blocks, never into a hard-coded guess.

If any two sources disagree, apply §0: `decisions.md` first, `docs/ARCHITECTURE.md` second, `docs/saas/` third, this spec last. In `decisions.md`, the newest entry for a question is the one in force; this spec already records only that answer.

The definition of done is §9. `pnpm verify` is the last command.

---

## 13. Closure (<YYYY-MM-DD>) [only when closed]

<What shipped, the commit and branch, the ticket that closed it, and the verified commands. Then the owner actions left open and any documented deviations. A closure is a record, not a new plan.>

**Verified:** <the exact commands and results>.

**Owner actions left open, recorded in the decision log:** <O-S<N>-01 ...>.

**Documented deviations:** <what departed from the spec, and why it is not undone work>.
