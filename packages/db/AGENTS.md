# Working in `@saas/db`

## What this package owns

The Drizzle schema, migrations and owner-scoped query helpers.

## What it must never do

- **Only `apps/api` may import this package.** A frontend import is a boundary violation, not a style issue.
- **Query helpers scope by `userId`.** The `where` clause is the authorization check; there is no RLS.
- **The database is the last line.** Every invariant Postgres can express is a `check()` or a partial unique index in `packages/db`, not only a Zod refinement or a route `if`. A buggy handler must still hit a refusal.
- **Scope uniqueness with a partial index.** A live-row rule uses a `where` predicate; never emulate it with select-then-insert.
- **Never generate ids in TypeScript.** Let the column default produce the UUIDv7.
- **Never import the auth schema from application code.** It belongs to Better Auth.
- **Migrations are generated, not hand-edited**, and reviewed like code.
- **No polling and no short cron.** Every wake-up costs CU-hours on Neon Free.
