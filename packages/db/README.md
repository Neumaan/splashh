# `@saas/db`

Neon Postgres schema, Drizzle models and query helpers. Imported by `apps/api` and by nothing else.

## Status

M0 platform (`job_runs`, `settings`, `webhook_events`) and Spec 4 account/auth/slug lifecycle (`user`, `session`, `account`, `verification`, `two_factor`, `pages`, `slug_claims`, `data_exports`, `reauth_challenges`) are implemented with generated SQL migrations in `drizzle/` (`0000_platform.sql`, `0001_auth_accounts.sql`). Spec 6 adds page lifecycle metadata in `0002_page_lifecycle.sql` (`pages.title`, `pages.status` with the `page_lifecycle_status` enum and the live ⇒ `published_at` check) plus the owner-scoped `findOwnedPageById` and `updateOwnedPageTitle` helpers in `lib/pages.ts` (T06.01, D234). T06.02 (D234) completes the owner-scoped pages-management helpers in `lib/pages.ts`: `listOwnedPages` (title/slug search before pagination, keyset cursor with the `updated_at desc, id desc` tie-breaker, `limits.pages.batchSize` batches), `createOwnedPage` and `duplicateOwnedPage` (atomic title+slug claim through `lib/slugs.ts`, which now also returns titles on the initial claim and applies the release cooldown on permanent deletion) and `deleteOwnedPagePermanently` (unpublish + slug cooldown in one transaction). Spec 6 T06.11 (D228, D234, D238, D239) adds image media in generated migrations `0003_brainy_shiver_man.sql` (`media_assets`, `media_asset_variants`, `media_placements`, `media_holds`, their enums/checks/indexes/foreign keys), `0004_wild_major_mapleleaf.sql` (`avatar` kind) and `0005_narrow_bucky.sql` (`media_holds.page_id` with its page foreign key and index). `lib/media.ts` supplies the owner-scoped helpers: `reserveOwnedMediaUpload` (locks the owner row, enforces the 1,000-asset ceiling and 500 MiB budget before upload, then derives the staging key from the Postgres-assigned id), `confirmOwnedMediaAsset`/`failOwnedMediaAsset`, `listOwnedMediaAssets` (search, filters, keyset cursor), `getOwnedMediaAssetDetail`, `upsertDraftMediaPlacement`, `replaceOwnedMediaPlacements`, `promotePageMediaPlacements` (live-sync handoff), `acquireOwnedMediaHold`/`releaseOwnedMediaHold`/`releasePageMediaHolds` (holds carry their page id; discarded release requires the exact asset filename), `claimOwnedMediaDeletion`/`finalizeOwnedMediaDeletion`/`releaseOwnedMediaDeletionClaim`, `hasLiveMediaReference`/`findLiveMediaAsset`/`clearPageLiveMediaPlacements`, `cleanupExpiredUnconfirmedMedia` (re-claims stale crashed claims), and storage-key and live-reference listing helpers. `releasePageSlugToCooldown` releases page-associated holds inside the page-deletion transaction. Spec 7 T07.02 adds generated migration `0007_big_the_order.sql`: immutable `page_revisions` snapshots (`revision_number`, validated publish `document`, `content_hash`), `page_publications` operations (`queued`/`publishing`/`published`/`failed`/`superseded`, attempt window, recoverable `failure_reason`, one `publishing` per page partial unique index), idempotent `page_publication_steps` (`short_links`, `origin_activation`, `cache_purge` required; `share_image`, `sitemap` async), bounded `failure_reason`/`last_error` checks, and `pages.published_version_id` with the live-page snapshot check. `lib/publishing.ts` owns the owner-scoped submission, queue advancement, retry fencing, step state, atomic revision activation (including media placement promotion), finalization, async step tracking, unpublish and published-document fallback helpers; `lib/lifecycle.ts` clears/supersedes publication state on account deletion and returns released live media ids. T07.02 also extends `lib/media.ts` with publication/unpublish media placement and lost-live-reference handling. Spec 7 T07.03 adds generated migration `0008_married_microbe.sql`: `short_link` (id, owner, page, block, unique code, live target URL, active/disabled status, created time and exact-destination safety evidence), `click_count` (additive `(link_id, UTC hour period, normalized source)` totals) and `short_code_reservations` (a permanent `code` primary key with `reserved_at` and no creator, link or destination columns). `lib/short-links.ts` supplies `findShortLinkForRedirectByCode`/`findShortLinkForRedirectById` (current row plus page state and owner ban), `syncPublishedShortLinks` (publish-time target sync that keeps stable codes, disables absent/removed links, resets safety evidence on target change and retries unique-namespace code collisions), `recordShortLinkSafetyVerdict` and `addClickCounts` (system-scoped operational writes filtered to existing links). Spec 7 T07.01 adds `lib/public-pages.ts` `findPublishedPageBySlug`: the intentional live-only public projection `{ slug, publishedAt, document }` over T07.02's immutable `page_revisions`, with no owner, title, status or draft fields and no extra snapshot table or migration. Spec 7 T07.05 adds generated migration `0009_wealthy_lionheart.sql`: `destination_safety_verdicts` (exact `(page_id, target_url)` allow/blocked/unknown verdict, active `flag_id`, `observed_urls`, attempt metadata), `link_safety_appeals` (owner-scoped false-positive queue items with one pending appeal partial unique index per `verdict_id`), `safety_feed_state` and `safety_feed_entries` (primary Web Risk Update hash prefixes and supplemental blocklist feed state/entries). `lib/safety.ts` supplies owner-scoped verdicts, appeal submission/cursor listing/atomic resolution guarded by `expectedFlagId` + `expectedTargetUrl`, feed diff/replace helpers, and `listShortLinksDueForSafetyRecheck`; `syncPublishedShortLinks` adopts valid unexpired `allow` verdicts automatically at publish sync. Spec 7 T07.06 adds generated migration `0010_bouncy_korath.sql` and the T08.01 private theme snapshot tables in `0011_wealthy_zodiak.sql` (`theme_snapshots`, `theme_asset_references`): `abuse_cases` (grouped page/block/link case with status `open`/`resolved`/`merged`, operator outcome, resolution actor/reason, merged-into link, erased/scrubbed markers), `abuse_reports` (one anonymous submission per row: page/owner/revision/target/category/details/contact, hashed submission token and follow-up reference, follow-up link, separately stored reported destination, receipt/resolution/expiry/scrub times), `abuse_report_decisions` (minimal actor/time/decision/reason audit rows with nullable case id for D192 erasure), non-identifying daily `abuse_report_totals` (day/category/target kind/submission kind counts) and `page_suspensions` (effective suspension with one active-unlifted row per page partial unique index). `lib/abuse-reports.ts` supplies the live-only `findReportablePageBySlug`/`findPublishedRevisionForReport` public lookups (via shared `lib/live-pages.ts`), idempotent `submitAbuseReport` with advisory-lock submission-token retry, same-page/target 24-hour follow-up grouping and earliest-deadline retention, transactional `resolveAbuseCase` (link disable or page suspension enforcement), `disableShortLinkForPageBlock`, `listAbuseCasesForOperator`, `reopenAbuseCase`, `mergeAbuseCases`, `eraseAbuseCase`, `scrubExpiredAbuseReports`/`purgeExpiredAbuseReports` and `eraseAbuseReportsForOwner`/`InTransaction` wired into creator deletion. `page_suspensions` (shared through `lib/live-pages.ts`) also makes suspended pages and redirects indistinguishable from missing. `pnpm test:db` requires `TEST_DATABASE_URL` and never skips. `pingDb` is the ownerless readiness probe the API passes through its injected port.

## Facts

- **IDs are UUIDv7** from the Postgres 18 column default `uuidv7()`. Application code never generates them.
- **`user` → 1:N `page`.** There is no `creator` table.
- **`pages` carries lifecycle metadata and the live snapshot pointer.** Title, slug, status, `published_at` and `published_version_id` describe the page; the working draft lives in R2 (D231), while validated publish-complete snapshots live in immutable `page_revisions` rows referenced by `pages.published_version_id` (T07.02).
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
