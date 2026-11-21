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

| Canonical name (from the tickets) | File                                                          |
| --------------------------------- | ------------------------------------------------------------- |
| `architecture.md`                 | `ARCHITECTURE.md` (the only architecture document)            |
| `feature.md`                      | `saas/feature (5).md`                                         |
| `prd.md`                          | `saas/prd (4).md`                                             |
| `phase-one.md`                    | `saas/phase-one (6).md`                                       |
| `techstack.md`                    | `saas/techstack (5).md`                                       |
| `opensource.md`                   | `saas/opensource (5).md`                                      |
| `phase-one-specs.md`              | `saas/phase-one-specs (4).md`                                 |
| `phase-one-tickets.md`            | `saas/phase-one-tickets.md`                                   |
| `architecture (4).md`             | not present in this checkout; `ARCHITECTURE.md` supersedes it |

## Other documents

- [Development setup](./dev-setup.md) — clone to a green `pnpm verify`.
- [Decision records](./adr/) — immutable, one per hard-to-reverse decision; use
  [the template](./adr/template.md) for a new one.
- [Verify-gate dry run](./runbooks/verify-gate.md) — the observed failure of
  each guardrail, recorded once.
- [Agent workflows](./agents/) — issue tracker, triage labels and domain docs.
