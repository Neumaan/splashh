# Working in `@saas/db`

## What this package owns

The Drizzle schema, migrations and owner-scoped query helpers.

## What it must never do

- **Only `apps/api` may import this package.** A frontend import is a boundary violation, not a style issue.
- **Query helpers scope by `userId`.** The `where` clause is the authorization check; there is no RLS. The single intentional exception is `findPublishedPageBySlug` in `lib/public-pages.ts` (T07.01): an anonymous public read that joins T07.02's immutable `page_revisions` to `pages` through `pages.published_version_id` with `pages.status = 'live'` and selects only the live page slug, publication instant and snapshot document. Never add another ownerless read, and never include owner/account/title/draft fields in that projection (D231).
- **The database is the last line.** Every invariant Postgres can express is a `check()` or a partial unique index in `packages/db`, not only a Zod refinement or a route `if`. A buggy handler must still hit a refusal.
- **Media quota and deletion races are transactional.** `reserveOwnedMediaUpload` locks the owner row and checks the asset ceiling (1,000) and storage budget (500 MiB counting originals plus distinct variants) before inserting a `processing` row; confirmation locks the same owner row and rechecks bytes before writing variants. `claimOwnedMediaDeletion` locks the asset row and refuses while placements or active holds exist; `acquireOwnedMediaHold` and `upsertDraftMediaPlacement` take the same asset lock and refuse a claimed asset. `media_placements.asset_id` is `ON DELETE RESTRICT` and cascades from `pages` on page deletion; variants, holds and assets cascade from `user` on account deletion (D238, D239).
- **Media holds are durable and explicit.** `media_holds` allows one active `(asset_id, scope_kind, scope_id)` row through a partial unique index, associates each hold with its page through `page_id` (released on permanent page deletion inside the deletion transaction before the page row goes), and its check constraint requires `released_at` and `release_mode` to be set together. Release modes are `reconciled` or `discarded`; discarded release requires the exact asset filename, and there is no inactivity timeout. `cleanupExpiredUnconfirmedMedia` selects unconfirmed rows older than 24 hours with `FOR UPDATE SKIP LOCKED`, claims them before the API deletes objects, and re-claims stale claims left by a crashed purge while skipping fresh in-flight claims.
- **Publication state is serialized and immutable (T07.02).** `page_revisions` rows are immutable snapshots unique per `(page_id, revision_number)`; `page_publications` rows are unique per revision and per `(page_id, revision_number)` with a partial unique index allowing one `publishing` operation per page. Attempts carry a consistent `[attempt_started_at, attempt_deadline_at]` window; `failure_reason` and step `last_error` are bounded by `limits.ops.errorMaxChars` checks; steps are unique per `(publication_id, kind)` and their `required` flag must match the three required kinds (`short_links`, `origin_activation`, `cache_purge`). Activation updates `pages.published_version_id`, `status`, `published_at` and promotes the immutable revision's image media placements in one transaction under the page lock; a live page always has a non-null `published_version_id` (check constraint). Helpers in `lib/publishing.ts` must keep every query owner-scoped.
- **Short-link codes are reserved permanently and updated only through the publish seam.** `short_code_reservations` keeps every issued 8-character code with no identifying columns so hard deletion leaves only that non-identifying reservation, and `syncPublishedShortLinks` retries collisions against both live links and retired reservations inside one transaction; a root call reports `allocation_exhausted`, while exhaustion inside a caller transaction throws `CONFLICT` so the whole publication rolls back atomically. `short_link` keeps one stable row/code per `(page_id, block_id)`, resets safety evidence when the live target changes, and disables rather than deletes absent links so an eligible restored link revives its original code (T07.03).
- **Redirect lookups and click writes are narrow system operations.** `findShortLinkForRedirectByCode`/`ById` join the current page and owner state so the API can check visibility and bans without a second query; `recordShortLinkSafetyVerdict` and `addClickCounts` are system-level writes keyed by link id (the latter filtered to existing link ids) because no signed-in `userId` exists on an anonymous redirect or safety check.
- **Link safety verdicts and appeals enforce exact-target and flag-version fencing (T07.05).** `destination_safety_verdicts` and `link_safety_appeals` cascade on user/page deletion (D192 erasure); `recordOwnedDestinationSafetyAllow` never clears a `blocked` row unless `clearBlock: true` with an exact `expectedFlagId` (`resolveLinkSafetyAppeal`), failed attempts never extend `expires_at`, and `blocked` verdicts have `flag_id` + `reason_code` and never expire on clock ticks.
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
