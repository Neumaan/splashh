# Governance is enforced by access, not by a branch rule

**Status:** accepted (from D53, D59, D65 and D150, 2026-11-20)

## Context

D53 asked for pull requests only, one approval, a required CI `verify` check,
squash merges with a Conventional-Commits title, and an admin-only bypass.
D59 and D65 added the branch topology: every change goes to `dev` by pull
request, `dev` proves the build, and only a release pull request reaches
`main`, which is the only deploy target.

D150 records the fact that changes the enforcement: this repository is private
permanently, and GitHub Free does not offer required reviewers or protected
branches on private repositories. A rule that the plan does not enforce is a
rule that looks like protection without being protection.

## Decision

- Every change to `dev` or `main` arrives through a pull request, by convention.
  There is no branch-protection rule on this plan and none is configured.
- One owner holds merge access. That access — not a status check — is the gate.
  A second collaborator or a decision to make the repository public is the
  trigger to revisit this ADR and configure real protection.
- The `verify` job in `.github/workflows/ci.yml` is the required check _where
  the plan allows one_; on this plan it is informational. `typecheck` and
  `test` run at pre-push and in the full weekly gate (D58).
- `commitlint` runs locally and in CI, because the local hook is skippable and
  does not run for commits made in the GitHub UI.
- Merges are squash merges with a Conventional-Commits title.
- A bypass is owner-only and the pull request records that it happened.
- `workflow_dispatch` is the production approval gate: migrations and deploys
  start from a workflow the owner starts, not from an unattended push (D150).

## Consequences

`git branch --protected` does not exist here; do not claim otherwise in docs or
in reviews. The safety property rests on a single account, so adding a
collaborator without revisiting this record removes the gate. The CI check is
still worth running: it is the evidence the owner reads before merging, and it
is the check every automated update must pass before it is considered.
