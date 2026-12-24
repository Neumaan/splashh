# `@saas/db`

Neon Postgres schema, Drizzle models and query helpers. Imported by `apps/api` and by nothing else.

## Status

M0 platform (`job_runs`, `settings`, `webhook_events`) and Spec 4 account/auth/slug lifecycle (`user`, `session`, `account`, `verification`, `two_factor`, `pages`, `slug_claims`, `data_exports`, `reauth_challenges`) are implemented with generated SQL migrations in `drizzle/` (`0000_platform.sql`, `0001_auth_accounts.sql`). Spec 6 adds page lifecycle metadata in `0002_page_lifecycle.sql` (`pages.title`, `pages.status` with the `page_lifecycle_status` enum and the live ⇒ `published_at` check) plus the owner-scoped `findOwnedPageById` and `updateOwnedPageTitle` helpers in `lib/pages.ts` (T06.01, D234). T06.02 (D234) completes the owner-scoped pages-management helpers in `lib/pages.ts`: `listOwnedPages` (title/slug search before pagination, keyset cursor with the `updated_at desc, id desc` tie-breaker, `limits.pages.batchSize` batches), `createOwnedPage` and `duplicateOwnedPage` (atomic title+slug claim through `lib/slugs.ts`, which now also returns titles on the initial claim and applies the release cooldown on permanent deletion) and `deleteOwnedPagePermanently` (unpublish + slug cooldown in one transaction). Spec 6 T06.11 (D228, D234, D238, D239) adds image media in generated migrations `0003_brainy_shiver_man.sql` (`media_assets`, `media_asset_variants`, `media_placements`, `media_holds`, their enums/checks/indexes/foreign keys), `0004_wild_major_mapleleaf.sql` (`avatar` kind) and `0005_narrow_bucky.sql` (`media_holds.page_id` with its page foreign key and index). `lib/media.ts` supplies the owner-scoped helpers: `reserveOwnedMediaUpload` (locks the owner row, enforces the 1,000-asset ceiling and 500 MiB budget before upload, then derives the staging key from the Postgres-assigned id), `confirmOwnedMediaAsset`/`failOwnedMediaAsset`, `listOwnedMediaAssets` (search, filters, keyset cursor), `getOwnedMediaAssetDetail`, `upsertDraftMediaPlacement`, `replaceOwnedMediaPlacements`, `promotePageMediaPlacements` (live-sync handoff), `acquireOwnedMediaHold`/`releaseOwnedMediaHold`/`releasePageMediaHolds` (holds carry their page id; discarded release requires the exact asset filename), `claimOwnedMediaDeletion`/`finalizeOwnedMediaDeletion`/`releaseOwnedMediaDeletionClaim`, `hasLiveMediaReference`/`findLiveMediaAsset`/`clearPageLiveMediaPlacements`, `cleanupExpiredUnconfirmedMedia` (re-claims stale crashed claims), and storage-key and live-reference listing helpers. `releasePageSlugToCooldown` releases page-associated holds inside the page-deletion transaction. Spec 7 T07.01 adds generated migration `0007_messy_whistler.sql` (`published_page_snapshots` keyed by `page_id`, cascading from `pages`, with JSONB `document`, `published_at`, `updated_at` and a published-at index; the live slug stays authoritative in `pages.slug`) and `lib/public-pages.ts` `findPublishedPageBySlug`: the intentional live-only public projection `{ slug, publishedAt, document }` with no owner, title, status or draft fields. Publication writes, `published_version_id` and purge orchestration remain T07.02. `pnpm test:db` requires `TEST_DATABASE_URL` and never skips. `pingDb` is the ownerless readiness probe the API passes through its injected port.

## Facts

- **IDs are UUIDv7** from the Postgres 18 column default `uuidv7()`. Application code never generates them.
- **`user` → 1:N `page`.** There is no `creator` table.
- **`pages` carries management metadata only.** Title, slug, status and `published_at` describe the page; working drafts live outside Postgres in R2 (D231) and the latest published content lives in `published_page_snapshots` keyed by `page_id` (T07.01). The public read is live-only and projects only `{ slug, publishedAt, document }`; publication writes and purge orchestration arrive with T07.02.
- **Auth tables are private.** The auth schema module is imported by `@saas/db` helpers, not by route code. `session` records Clerk step-up freshness via `clerk:<sessionId>` tokens.
- **Docker Postgres 18 locally**, not a Neon branch (D34).
- **Constraints live in the schema.** Use `check()` for row invariants and a partial unique index for "unique among live rows"; a validation-only guard in `apps/api` is not sufficient.

## Schema invariants

Drizzle 0.45 takes the table extras as an array. The database refuses the write even if the handler forgets:

```ts
export const records = pgTable(
  "records",
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    slug: text().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check("records_slug_not_blank", sql`length(btrim(${table.slug})) > 0`),
    uniqueIndex("records_live_slug_unique")
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
  ],
);
```

The names are examples of the pattern, not a table definition — the columns arrive with the PRD.

## Entry points

| Export path            | File             |
| ---------------------- | ---------------- |
| `@saas/db`             | `index.ts`       |
| `@saas/db/auth-schema` | `auth-schema.ts` |

## Config keys

`DATABASE_URL`, `DIRECT_URL`, `NODE_ENV`.

The runtime pool is handed its pooled URL by `apps/api`; `drizzle.config.ts` and
`seed.ts` are CLI tools and read these three names directly (the ast-grep raw-env
rule ignores exactly those two files). `DIRECT_URL` is for DDL only (D128).
