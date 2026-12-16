# Documentation index

`docs/ARCHITECTURE.md` is the only architecture document. The design inputs it
was written from live under `docs/saas/` with versioned filenames; they are
source documents, not parallel copies of the architecture. Do not edit them to
"keep them in sync" — a change to a decision goes into
`.scratch/stack-reconciliation/decisions.md`, and a change to the system shape
goes into `docs/ARCHITECTURE.md`.

Decision precedence is recorded in every implementation ticket: decisions log,
then `docs/ARCHITECTURE.md`, then `docs/saas/`, then the ticket.

The `saas/` source documents are a local-only reference set and are not
committed. The table below names them for readers who have that set on disk;
`docs/ARCHITECTURE.md` is the committed source of truth in every checkout.

## Canonical names to files

| Canonical name (from the tickets) | File                                                           |
| --------------------------------- | -------------------------------------------------------------- |
| `architecture.md`                 | `ARCHITECTURE.md` (the only architecture document)             |
| `feature.md`                      | `saas/feature (6).md`                                          |
| `prd.md`                          | `saas/prd (5).md`                                              |
| `phase-one.md`                    | `saas/phase-one (7).md`                                        |
| `techstack.md`                    | `saas/techstack (6).md`                                        |
| `opensource.md`                   | `saas/opensource (6).md`                                       |
| `phase-one-specs.md`              | `saas/phase-one-specs (5).md`                                  |
| `phase-one-tickets.md`            | `saas/phase-one-tickets (2).md`                                |
| `architecture (5).md`             | `saas/architecture (5).md` (source document, not architecture) |

## Other documents

- [Canvas index](./canvas/INDEX.md) and [design system](./canvas/design-system.md) — product screens and visual language.
- [Development setup](./dev-setup.md) — clone to a green `pnpm verify`.
- [Decision records](./adr/) — immutable, one per hard-to-reverse decision; use
  [the template](./adr/template.md) for a new one.
- [Verify-gate dry run](./runbooks/verify-gate.md) — the observed failure of
  each guardrail, recorded once.
- [Agent workflows](./agents/) — issue tracker, triage labels and domain docs.

## Approved implementation plans

- [Spec 5 — UI/UX scaffold](../.scratch/spec-5-ui-ux-scaffold/spec.md) defines the owner-confirmed M0–M8 contract and links one implementation issue per T05 ticket. D204–D227 are recorded in the working `decisions_H.md` and mirrored as additions to `decisions.md`. This plan reconciles older source-ticket/canvas wording; it does not claim application implementation is complete.
