# Working in `@saas/db`

## What this package owns

The Drizzle schema, migrations and owner-scoped query helpers.

## What it must never do

- **Only `apps/api` may import this package.** A frontend import is a boundary violation, not a style issue.
- **Query helpers scope by `userId`.** The `where` clause is the authorization check; there is no RLS.
- **The database is the last line.** Every invariant Postgres can express is a `check()` or a partial unique index in `packages/db`, not only a Zod refinement or a route `if`. A buggy handler must still hit a refusal.
- **Scope uniqueness with a partial index.** A live-row rule uses a `where` predicate; never emulate it with select-then-insert.
- **Never generate ids in TypeScript.** Let the column default produce the UUIDv7.
- **Never import the auth schema from application code.** It belongs to `@saas/db` and Clerk user mapping (`clerk_user_id`).
- **Migrations are generated, not hand-edited**, and reviewed like code.
- **No polling and no short cron.** Every wake-up costs CU-hours on Neon Free.

## Migration rules

Forward-only: `pnpm db:generate` writes SQL into `drizzle/`; `pnpm db:migrate`
applies committed migrations with `DIRECT_URL`. Never hand-edit generated
statements and never run `drizzle-kit push` outside a throwaway database. One
concern per migration, nullable → backfill → constrain, and a purpose/rollback/
deploy-order header comment on every file. A drift check fails when the Drizzle
schema and the committed SQL disagree.

## Pool and retry rules

The pool is lazy, capped at five, and owns an `error` listener. `withDbRetry`
retries `57P01` and `ECONNRESET` exactly once and refuses an open transaction.
`ownedBy` is the only sanctioned owner filter; an ast-grep rule bans raw Drizzle
calls under `apps/**`, including `sql.raw` passed to a port. `pingDb` owns the
readiness statement so the API never writes SQL.
