# Restore runbook

Neon Free provides a six-hour PITR window (D137); record the actual window for
the project here when provisioning. RPO is near-zero only inside that window;
past it, PITR cannot recover the data. RTO is one hour.

Monthly drill, first Monday, owner-run:

1. Note the incident time and create a branch from 15–60 minutes before it.
2. Run a read-only smoke query against the branch.
3. Delete the branch (or rely on automatic expiry) so no slot is left behind.
4. Record the date, the operator and the result below.

The hard beta gate is either Neon Launch (7-day PITR) or a daily encrypted
`pg_dump` to R2. No daily dump is built at M0.

## Performed drills

_The first drill is performed once before launch and signed here._
