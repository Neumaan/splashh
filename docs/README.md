# Documentation index

`docs/ARCHITECTURE.md` is the only architecture document. The design inputs it
was written from live under `docs/saas/` with versioned filenames; they are
source documents, not parallel copies of the architecture. Do not edit them to
"keep them in sync" — a change to a decision goes into
`.scratch/stack-reconciliation/decisions.md`, and a change to the system shape
goes into `docs/ARCHITECTURE.md`.

Decision precedence is recorded in every implementation ticket: decisions log,
then `docs/ARCHITECTURE.md`, then `docs/saas/`, then the ticket.

The [original Canvas index](<./saas/canvas/INDEX (1).md>) and [original design system](./saas/canvas/design-system.md) are also part of the source set.

## Canonical names to files

| Canonical name (from the tickets) | File                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| `architecture.md`                 | [ARCHITECTURE.md](./ARCHITECTURE.md)                         |
| `feature.md`                      | [Feature document](<./saas/feature (6).md>)                  |
| `prd.md`                          | [Product requirements](<./saas/prd (5).md>)                  |
| `phase-one.md`                    | [Phase one scope](<./saas/phase-one (7).md>)                 |
| `techstack.md`                    | [Tech stack](<./saas/techstack (6).md>)                      |
| `opensource.md`                   | [Open-source projects](<./saas/opensource (6).md>)           |
| `phase-one-specs.md`              | [Phase one specs](<./saas/phase-one-specs (5).md>)           |
| `phase-one-tickets.md`            | [Phase one tickets](<./saas/phase-one-tickets (2).md>)       |
| `architecture (5).md`             | [Original architecture source](<./saas/architecture (5).md>) |

## Other documents

- [Canvas index](./canvas/INDEX.md) and [design system](./canvas/design-system.md) — product screens and visual language.
- [Development setup](./dev-setup.md) — clone to a green `pnpm verify`.
- [Decision records](./adr/) — immutable, one per hard-to-reverse decision; use
  [the template](./adr/template.md) for a new one.
- [Verify-gate dry run](./runbooks/verify-gate.md) — the observed failure of
  each guardrail, recorded once.
- [Agent workflows](./agents/) — issue tracker, triage labels and domain docs.
- [Spec and ticket templates](./agents/examples/README.md) — reusable templates for implementation plans and issues.

## Approved implementation plans

- [Spec 5 — UI/UX scaffold](../.scratch/spec-5-ui-ux-scaffold/spec.md) defines the owner-confirmed M0–M8 contract and links one implementation issue per T05 ticket. D204–D227 are recorded in the working `decisions_H.md` and mirrored as additions to `decisions.md`. This plan reconciles older source-ticket/canvas wording; it does not claim application implementation is complete.
