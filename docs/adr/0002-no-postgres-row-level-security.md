# No Postgres row-level security

**Status:** accepted (from D4, 2026-11-14)

Row-level security is not used. Every query is scoped by its owner in the `where` clause, and a test fails on an unscoped query.

The API holds exactly one owner-role connection, so there is no claim to key a policy off and no non-owner connection for a policy to restrict. A policy in that position is protection that only looks like protection, which is worse than none because it stops anyone from looking for the real guard.

**Consequences:** ownership scoping is a code invariant, so it must stay executable — the unscoped-query test is the guard, not documentation. If a second database role is ever introduced, this decision is the one to revisit first.
