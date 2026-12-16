# Spec and ticket templates

Reusable shapes for a spec and its implementation ticket. They are **templates, not work items**. Copy them, replace every `<...>`, and delete the worked examples before committing.

- [`spec.md`](./spec.md) — the spec. Copy to `.scratch/<feature-slug>/spec.md`.
- [`ticket.md`](./ticket.md) — the executable implementation ticket. Copy to `.scratch/<feature-slug>/issues/<NN>-<slug>.md`.

The conventions that place these files are in [`../issue-tracker.md`](../issue-tracker.md); the status and category strings are in [`../triage-labels.md`](../triage-labels.md).

## Why the templates are this long

A spec is not a summary of a ticket. It is the place where every question a reader could re-litigate is closed: the current state, the decision that wins, the engineering shape, the test seam, the execution order and the trap. A short spec is a spec that gets re-decided by the next agent. The depth is the deliverable.

Both source specs follow the same skeleton. The domain-specific sections change; the contract does not. These templates were derived from `.scratch/spec-1-monorepo-quality-scaffold/spec.md`, `.scratch/spec-2-core-packages/spec.md` and their implementation tickets, so the worked examples use real decisions from those specs.

## What is common to every spec

Keep these sections in this order. Delete only the sections marked _optional_ or _when applicable_.

| Section                                 | Required         | What it must contain                                                                                                                                          |
| --------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                                  | yes              | Status, closed date when closed, category, source tickets, source decisions, architecture, implementation ticket, milestone, dependency, one-line build scope |
| `0. How an agent should read this spec` | yes              | 3–5 non-negotiables, the precedence order, the reading order                                                                                                  |
| `1. Problem Statement`                  | yes              | The concrete gap and the one-sentence failure mode                                                                                                            |
| `2. Solution`                           | yes              | Observable outcomes and the negative measure of success                                                                                                       |
| `3. Current state`                      | yes              | `3.1` present, `3.2` recorded but not applied, `3.3` verified facts                                                                                           |
| `4. User Stories`                       | yes              | Numbered, testable, covering happy paths, refusals and operator actions                                                                                       |
| `5. Ticket coverage`                    | yes              | One subsection per source ticket: requirement, asks, acceptance, tests, current state, settled decisions, work remaining, decisions needed                    |
| `6. Implementation Decisions`           | yes              | `6.1` inherited pins, `6.2` settled decisions with action, `6.3` engineering shapes; then only the domain shapes this spec needs                              |
| `7. Testing Decisions`                  | yes              | Good-test rules, the seams, modules, prior art, fixture exclusions when applicable, what is not tested                                                        |
| `8. Execution order`                    | yes              | Phases that each leave `pnpm verify` green                                                                                                                    |
| `9. Definition of Done`                 | yes              | Every acceptance criterion as a check                                                                                                                         |
| `10. Out of Scope`                      | yes              | What this spec does not do, and the spec that owns it                                                                                                         |
| `11. Further Notes`                     | yes              | Conflicts and rulings, traps, open items                                                                                                                      |
| `12. Handoff`                           | yes              | The start point, the end point, and the no-guess rule                                                                                                         |
| `13. Closure`                           | only when closed | Commit, ticket, verified commands, owner actions, documented deviations                                                                                       |

## What is common to every ticket

| Section                           | Required | What it must contain                                                                                                                           |
| --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                            | yes      | Number, title, status, closed date when closed, category, blocked-by, milestone, source spec, source tickets, source decisions, architecture   |
| `Source of truth`                 | yes      | The four-level precedence, verbatim in intent                                                                                                  |
| `What to build`                   | yes      | The deliverable, observable outcomes, why it is one ticket, and what it must not build                                                         |
| `Why this ticket exists`          | yes      | The concrete gap, with files                                                                                                                   |
| `Before you write anything`       | yes      | The reading list, the baseline commands, the stop-and-ask rule                                                                                 |
| `What is already done`            | yes      | A table of what not to rebuild, plus the "not yet present" list                                                                                |
| `What remains`                    | yes      | One subsection per source ticket, checkbox items, plus cross-cutting                                                                           |
| `Decisions that bind this ticket` | yes      | A table of decision → action; inherited pins; optional conflicts and rulings                                                                   |
| `Acceptance criteria`             | yes      | One checkbox per observable outcome                                                                                                            |
| `Test requirements`               | yes      | Seams, before-writing rules, per-file coverage, TS rules, banned patterns, mocks, mutation, guardrail assertions when applicable, final report |
| `Execution order`                 | yes      | The spec phases plus the TDD loop, review and report                                                                                           |
| `Definition of Done`              | yes      | Acceptance, gate, frontier, proofs, review, report                                                                                             |
| `Final report format`             | yes      | The eleven numbered items                                                                                                                      |
| `Out of scope`                    | yes      | What this ticket does not do, with the owning spec                                                                                             |
| `Comments`                        | yes      | The append-only final report                                                                                                                   |

## How to fill them

1. **Header.** Copy the keys in the same order. `Source decisions` names the IDs in force, not a range you did not read. `Depends on` names a commit, not "the previous spec".
2. **Precedence.** Keep the four rules. The order is invariant: `decisions.md` → `docs/ARCHITECTURE.md` → `docs/saas/` → the spec/ticket. Never reverse it.
3. **Current state.** Verify every line. "Exists" means you ran the command or opened the file. Put the date and the commit in the sentence.
4. **Ticket coverage.** One `### T...` subsection per source ticket. If the source tickets file lists seven, the spec has seven. A ticket with no subsection is a scope hole.
5. **Settled decisions.** Quote the decision's consequence, not just its ID. If a decision supersedes a ticket's wording, say so and say why.
6. **Engineering shapes.** `N1`, `N2`, … resolve implementation questions the tickets and the decision log leave open. They are not new product decisions. If an `N` changes a product value, it is a decision and belongs in `decisions.md`.
7. **Seams.** Name the highest seam first. State what it drives and what it asserts. "No additional seam" is a valid, useful sentence.
8. **Execution order.** Each phase leaves `pnpm verify` green. If a phase cannot, it is two phases.
9. **Traps.** Write the trap an agent will actually hit, not a generic warning. "Fixtures that fail the gate they test" beats "be careful".
10. **Open items.** A missing **value** goes into `decisions.md` with the ticket it blocks. A missing **item** stays in scope. Never delete an item because its value is undecided, and never invent the value.

## What to delete before committing

- Every `> **Worked example.**` blockquote.
- Every `<...>` placeholder.
- Optional sections that do not apply: config shape, error contract, rate-limit matrix, role matrix, environment contract, guardrail fixtures, closure.
- The `[optional]` markers.

Do **not** delete the header, §0, §1–§3, §4–§5, §6.1–§6.3, §7, §8, §9, §10, §11, §12, or the ticket's source-of-truth, work, acceptance, test, execution, DoD and report sections. A document without those is not a spec or a ticket.
