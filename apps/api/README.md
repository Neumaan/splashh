# `@saas/api`

Fastify REST API on Render. It is the only process in the workspace that holds a Postgres connection.

It owns Clerk JWT verification, the oRPC procedure implementations, the Inngest job mount, the Dodo and Resend webhook endpoints, and the public short-link redirect `/l/{nanoid}`.

## Status

Fastify with oRPC (`/api/rpc/*` with `system`, `auth`, `account`, `slug`, `onboarding`, `pages`, `media`, `moderation`, `themes` (private named theme snapshots, T08.01) and related procedures) backed by Clerk JWT verification (`@clerk/backend`), `/health` (no database), `/api/inngest` (daily maintenance + webhook + account export + publication async side-effect + delayed publication advancement + six-hour click-count flush functions) and the two signed webhook routes. Legacy `/api/auth/*` routes are removed.
The built-in pino logger redacts headers and secrets; Sentry captures 5xx only.
`src/env.ts` validates the whole environment at boot with key names only.
`checkReadiness({ db, redis })` is a function called by the provisioning check
and the database tests, not a mounted route (D154). `buildApp(deps).readiness()`
runs it on the app's injected ports.

Spec 6 T06.02 (D234) mounts the pages management RPC in `src/rpc/pages-handlers.ts`:
the owner-scoped `pages.list` (search + keyset cursor), atomic title+slug claims
for `pages.create` / `pages.duplicate` (the duplicate copies the source's current
working draft through the draft backup seam and rolls the copy back if the claim
refuses), the dashboard-only `pages.renameTitle`, and `pages.delete` after the
typed current-slug confirmation, which also removes the page's draft backup and
purges its public URL. The PostHog port emits `page_created`, `page_duplicated`,
`page_renamed` and `page_deleted` after successful operations (D240).

Private R2 storage lives in `src/storage/`: `r2-exports.ts` (the Spec 4 export
ZIP adapter) and the T06.04 draft seams — `r2-client.ts` (the shared
conditional-write port) and `r2-drafts.ts` (`createDraftBackupStorage`,
`draftBackupStorageFromEnv`: first save `If-None-Match: "*"`, subsequent
`If-Match` on the base etag, HTTP 412 → conflict, ambiguous transport →
exact-bytes read-back verification, explicit not-configured results; D231).
The editor's T06.03 wiring and the T08.09 publish flow call these seams.

Spec 6 T06.03 (D231, D232, D240) adds the owner-scoped draft backup RPC in
`src/rpc/pages-handlers.ts`: `pages.getDraft` reads the private-R2 backup and
returns `present` with its etag, `absent`, or `unavailable` (`not-configured`,
`read-failed`, `unreadable`) — never an empty-looking draft; `pages.saveDraft`
validates draft JSON only, performs the conditional R2 write against `baseEtag`,
maps a refused precondition to `conflict`, keeps failed or ambiguous writes
unconfirmed, and returns the verified etag on success. After a confirmed save
the PostHog port emits `page_draft_saved` with owner/page ids only and
`src/cache/drafts.ts` refreshes the Upstash `draft-cache:v1:{owner}:{page}` entry
asynchronously with a 60-minute TTL; cache failures are logged and never fail the
confirmed R2 write. Upstash is only a fallback cache and never establishes a
revision.

Spec 6 T06.11 (D228, D234, D238–D240) adds private image media:

- `src/rpc/media-handlers.ts` mounts owner-scoped `media.list` (filename search, `images`/`unused` filters, `limits.media.listBatchSize` cursor batches, quota and usage counts), `media.initUpload` (reserves bytes and asset count before issuing a short-lived scoped signed PUT; optional `kind` is `image` or `avatar`; the reserved asset id and derived upload key are returned), `media.confirmUpload` (verifies exact key/size/type, inspects bytes before full decode, rejects unsupported/animated files, applies EXIF orientation, strips metadata, writes the private original and WebP variants, and marks failures `failed`), `media.get`, `media.previewAccess` (owner-only short-lived signed variant URL; never the original), `media.replacePlacements` (replaces explicitly selected draft placements by rewriting the draft backup and draft placement rows with a new immutable asset), `media.delete` (claim serialized with holds and attachments; blocked while draft/live placements or active holds exist), and `media.holds.acquire`/`media.holds.release` (durable holds associated with their page; working-copy acquisition requires the page; owner release is explicit `discarded` with the asset filename as `confirmFilename`).
- `src/media/image.ts` owns magic-byte detection for still JPEG/PNG/WebP/AVIF, rejection of GIF, SVG, HEIC/HEIF, APNG and animated WebP/AVIF, byte caps (`5 MiB` image, `2 MiB` avatar), dimension/pixel caps before full decode with Sharp's pixel limit, WebP widths `96/192/320/384/640/960/1440/1920` (image, combining thumbnails and image widths) and `96/192/384` (avatar) bounded to source resolution with transparency preserved, and suggested alt text.
- `src/media/access.ts` is the live-media authorization seam: fail-closed owner/live-reference checks before any cached bytes, `404` with no live reference, and revocation before cache reuse. `src/media/publish.ts` is the publish-readiness seam requiring every referenced asset to be `ready` and owned; `src/media/asset-readiness.ts` wires it into `pages.reviewPublish` through the `AssetReadinessResolver` port. `src/media/placements.ts` shares the structural image-placement walker; `src/media/cleanup.ts` removes unconfirmed objects after `limits.media.unconfirmedCleanupHours` (24 hours), supports owner/account cleanup and page-delete hold release, and re-claims stale crashed cleanup claims.
- `src/storage/r2-media.ts` keeps originals and variants in the private `R2_MEDIA_BUCKET` under `media/{owner}/{asset}/upload`, `.../original` and `.../w-{width}.webp`; empty bucket configuration returns explicit `not-configured` results rather than silently succeeding. Real R2 provisioning remains O-S6-01.
- The daily maintenance job runs `purge-unconfirmed-media`; account cleanup purges an owner's media objects before hard deletion; permanent page deletion releases page holds inside the deletion transaction, removes page placements, and purges affected media and page cache URLs once the last live reference is lost (`cache/purge.ts`: `purgeUrls`, `mediaCacheKey`). The PostHog port emits `asset_uploaded` and `asset_deleted` after successful operations with IDs and the approved `image` category only (D240). T06.11 supplies authorization and publish-readiness seams; Spec 7 owns the public media route and deployed cache evidence.

Spec 6 T06.12 (D231–D233, D237–D238, D241) adds the strict server-side
publish review in `src/rpc/publish-review-handlers.ts`, mounted as
`pages.reviewPublish`: it validates the submitted current working state — the
valid last local edit before its next backup, so publishing full state needs
no prior sync (D231) — through the shared contract collectors
(`collectPublishReviewIssues`), and revalidates every referenced asset
(`collectAssetReferences`: profile avatar `profile.avatarAssetId`, Image `data.assetId`, Link `data.thumbnailAssetId`)
through the owner-scoped `AssetReadinessResolver` port
(`src/pages/asset-readiness.ts`), wired to the T06.11 media resolver
(`createMediaAssetReadinessResolver`), which returns `ready` only for owned
ready assets and treats unknown/unowned ids as unowned so they fail closed as
D228/D238 require. The review is
read-only — a refused review performs no writes, preserves the draft backup
and working copy intact, and emits no events (D240). The owner-scoped page
lookup the draft and review procedures share lives in `src/rpc/owned-page.ts`.
Public link safety stays with Spec 7, the entitlement gate with T13.01's
evaluator, and the explicit Publish/Unpublish workflow with T08.09, which
calls this contract before committing a publication.

Spec 7 T07.02 adds the revision-atomic publish pipeline in `src/publish/` and
`src/rpc/publish-handlers.ts`, mounted as owner-scoped `pages.publish`,
`pages.publication`, `pages.retryPublish` and `pages.unpublish`. Publish binds
the shared T06.12 document/asset readiness check (`src/pages/publish-readiness.ts`),
the entitlement port and every enabled external web destination check before
writing an immutable revision and publication operation. Every attempt rechecks
destination evidence before side effects; required steps run in
order (`short_links`, `origin_activation`, `cache_purge`) with a
`limits.publish.automaticBudgetSeconds` (60s) automatic attempt budget.
Incomplete required steps retry automatically through delayed Inngest
`publication/advance.requested` events whose data carries only
`{ userId, pageId }` and whose `ts` is the due time (no DB polling, D13/D119);
slices divide the approved budget by `limits.ops.jobs.retries + 1` and never
pass the attempt deadline. Operation reads inside the budget also retry an
incomplete required step (pending or failed); completed steps are preserved
across same-revision retries, queued revisions start after the active revision
finishes or exhausts its budget (including from the scheduled follow-up), and
once a newer revision takes control older retries are fenced as `stale`.
`publication/side-effect.requested` remains separate for asynchronous metadata.
Activation atomically promotes the immutable revision's image media placements and
sets the page live snapshot fields (`status`, `published_version_id`,
`published_at`); lost-live-media purge failures block activation so a retry can
repeat the purge before the live placement disappears. Confirmed publication is
required before `page_published` is emitted. Share-image and sitemap work is
enqueued after confirmation and runs through the Inngest
`publication/side-effect.requested` function with idempotent step tracking,
retries and terminal-failure alerts; enqueue failures retry and send the same
operational alert path. Async failures never block required publish steps. Unpublish fences queued/publishing/failed work, clears the live snapshot
and uses the same result-aware purge path (`sent`/`disabled`/`failed`) as page
and account deletion. Production wiring deliberately omits the T13.01
entitlement evaluator, T07.05 destination checker,
T07.09 share-image executor and T07.10 sitemap updater so those dependencies
fail closed until their owning tickets ship.

Spec 7 T07.03 adds the public `GET /l/{code}` redirect on Fastify (`src/short-links/`): an 8-character base36 nanoid code is looked up through a short identity-only Redis cache (`short-link-lookup:v1:{code}` -> link id) and then always re-read against the current `short_link` row, page state, published timestamp, owner ban and exact-destination safety evidence before responding. Eligible GETs receive `302` with `Location` and `Cache-Control: no-store`; non-public, disabled, deleted, banned or blocked codes receive one generic `404`/no-store; missing, mismatched or expired required safety evidence and unavailable access policy return generic `503`/no-store without `Location` or a click. HEAD is not exposed, `trustProxy` trusts exactly one Render hop for client IP, and an in-memory per-IP redirect limiter (`limits.rate.redirect`, salted key) fails open. `src/short-links/service.ts` classifies the click source from configured signal policy, drops configured bots from counting only, and records only issued eligible redirects through the non-throwing instance-memory click buffer (`click-buffer.ts`, flushed every 60 s to Upstash via one MULTI `HINCRBY` per aggregate in `upstash-click-store.ts`). The six-hour `splashh-flush-click-counts` Inngest function atomically drains Upstash (`HGETALL`+`DEL`) into additive Postgres `click_count` totals filtered to existing links. T07.02 publication activation calls the real `ShortLinkProvisioner` (`src/short-links/provisioner.ts`) so a successful Publish switches the stable code to the new link target on the next click, including with a warmed lookup identity cache; drafts never touch short links. The T07.05 safety provider/appeal workflow, T15 suspension, T08.09 billing lock and T14.01-T14.04 analytics contracts are not yet implemented, so those seams are explicit ports with recorded open dependencies.

Spec 7 T07.01 adds the read-only public profile API and first-party beacon seam (`src/public/routes.ts`, wired in `src/server.ts`): `GET /api/public/pages?slug=...` reads only `findPublishedPageBySlug` (the live-only minimal projection over T07.02's immutable `page_revisions` referenced by `pages.published_version_id`) and returns the strict `publicPageSnapshotSchema` with `no-store`, mapping missing, non-live and malformed snapshots to one 404; `POST /api/public/page-views` validates and acknowledges `{ accepted: true }` while collection/dedup/timezone buckets remain T14.05. `src/cache/purge.ts` adds `purgePublicPageLifecycle` and `PUBLIC_PAGE_INVALIDATION_EVENTS` for immediate deploy-versioned normalized URL purges on publish, unpublish, suspension, lock and deletion; the API normalizes `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT` through `normalizeDeployId` for purge keys while keeping the raw commit as the Sentry release.

Spec 7 T07.04 adds the optional link-preview slice in `src/links/` and
`src/rpc/links-handlers.ts`, mounted as authenticated, owner-scoped
`links.preview`. The service (`src/links/service.ts`) validates the destination,
fetches only through a `@saas/security` guarded session, and shares one 8-second
deadline, cumulative 2 MiB response budget, 3-hop limit and per-hop robots policy
across robots, page, image and redirect work. Robots permission is checked before every page request and
redirect hop for the named fetcher; 404/410 means absent, while exclusion,
denial, throttling, timeout or server error without fresh permission skips the
optional preview. Robots permission is cached for at most one hour, honoring
shorter HTTP freshness and existing `Age`; only successful revalidation renews
it. `src/links/parse.ts` (cheerio) extracts Open Graph title then `<title>` and
Open Graph image then favicon, bounded by `limits.text.linkTitle`; fetched HTML
is never returned to the dashboard. Preview images go through the shared T06.11
pipeline (`src/media/ingest-fetched.ts`: ownership, quota reservation, byte
verification, magic-byte format checks, resize/strip, WebP variants, ready
status) or are omitted on
failure without affecting editing. Successful metadata is cached for
`limits.linkPreview.metadataCacheSeconds` (one hour) per owner and destination
in Upstash (`src/links/store.ts`); cache hits and coalesced in-flight requests
consume no outbound-job allowance. Manual refresh bypasses metadata cache under
`1/min/creator/destination` and `30/creator/rolling hour`; automatic work has a
separate `60/creator/rolling hour` ceiling. Dispatched failures count against
the allowance, and limits return `RateLimitedError` with retry timing while the
creator's draft remains editable. Real Upstash and R2 provisioning remains
environment-dependent release evidence.

Spec 7 T07.05 implements link safety verification and appeals in `src/safety/` (`providers.ts`, `url-hash.ts`, `webrisk-update.ts`, `supplemental.ts`, `service.ts`) and `src/rpc/safety-handlers.ts`: `WebRiskUpdateProvider` (`PrimarySafetyProvider` via `threatLists:computeDiff` local 4-byte SHA-256 hash-prefix storage and prefix-only `hashes:search`, tracking primary freshness and failing closed when unconfigured/unqualified or expired), `SupplementalBlocklistProvider` (hourly refresh updating `lastVerifiedAt` on updates and verified `304` responses, degraded + single `sendOpsAlert` after 24h while keeping known blocks active and supplying no allow evidence when stale), and `LinkSafetyService` wired as `destinationSafety` in `publicationService` and `buildApp`, checking draft destinations on `pages.saveDraft`, enforcing HTTPS/443 publish eligibility and full redirect-hop inspection via `inspectUserUrlChain` (incomplete chains never extend allow), emitting ID-only `link_safety_blocked` PostHog events, running the 6-hourly short-link recheck (`splashh-recheck-link-safety`) and hourly feed refresh (`splashh-refresh-supplemental-safety-feed`), notifying creators by plain email via `sendPlainEmail`, and gating admin moderation (`listAppeals`/`reviewAppeal`) on role + 2FA + recent auth (`requireRole` + `requireFreshAuth`) with a live passing check and `flagId`/`destination` fencing before clearance. Commercial provider qualification remains open under `O-S7-02-03` (`SAFETY_PRIMARY_QUALIFIED`).

Spec 7 T07.07 adds owner-authenticated QR exports in `src/rpc/qr-handlers.ts`, mounted as `qr.profile` (`POST /qr/profile`) and `qr.link` (`POST /qr/link`). `src/qr/generator.ts` uses `qrcode` at the configured M error-correction level and renders black-on-white SVG or PNG with whole-pixel modules, at least four quiet-zone modules and white padding to the exact configured PNG preset (256, 512 default, 1024); output is bounded by `limits.qr`. `src/qr/service.ts` builds attributed payloads (`https://splashh.me/@slug?src=qr` for profiles, `https://splashh.me/l/{code}?src=qr` for stable short links), applies config defaults and caches rendered output with a bounded LRU/TTL (`src/qr/cache.ts`). Profile QR requires an owned page; link QR requires an owned page and an owner/page/block-scoped `active` short-link row (`findOwnedShortLinkForBlock`), returning `NOT_FOUND` until publish sync creates it rather than fabricating a code. Link QR applies only to tracked web links; email/phone destinations stay direct and offer no link QR. `src/cache/purge.ts` `cacheKey` delegates to `@saas/config/public-cache` so `src=qr` and other normalized attribution parameters stay out of deploy-versioned HTML cache keys/purge URLs while the visitor URL retains attribution. Deployed public-route/cache-hit evidence remains open under O-S7-02-04/T07.01.

Spec 7 T07.06 implements anonymous visitor report intake and minimum operator moderation in `src/public/reports.ts`, `src/public/report-rate-limit.ts` and `src/rpc/moderation-handlers.ts`. `GET /api/public/reports/token?slug=...` mints the strict public form challenge (submission token, signed timing token, honeypot field, configured categories, 2,000-character details bound and 24-hour follow-up window) only for a live published page. `POST /api/public/reports` serves both strict JSON callers and native `application/x-www-form-urlencoded` HTML forms: it enforces the honeypot, timing token, optional Turnstile verification, a five-attempts-per-trusted-IP rolling-hour limiter (`429` with `retry-after`), optional email validation, server-side page/block/link target ownership and published-revision validation (accepting verified older published revisions; unverifiable reports fall back to a whole-page `revisionStatus: "unknown"` report), preserves any reported destination separately, returns the same acknowledgement for an idempotent submission-token retry, and groups valid follow-up references only into the same unresolved case/target within 24 hours of its first submission. Moderation procedures `POST /api/rpc/moderation/{list,review,reopen,merge,erase,purgeExpired}` run through `requireActiveSession` + `requireRole` (`abuseReport` read/review/erase), requiring an admin with enrolled 2FA; decisions record actor/time/decision/reason without copied evidence, enforcement disables reported short links or inserts an effective page suspension that public reads and redirects treat as missing, merges preserve every submission/deadline, and erase/purge scrub identifying data and D192 copies. Full admin queue/experience remains T15.04 and reporting surfaces remain T14.01-T14.04 (see the ticket's open items).

## Run

```bash
cp .env.example .env              # set INNGEST_DEV=1 for the local dev server
pnpm db:up                        # Docker Postgres 18, not a Neon branch
docker compose up -d inngest      # local Inngest dev server on :8288
pnpm --filter @saas/api dev
```

`build` bundles with esbuild to `dist/index.js`; Render runs that file.
`pnpm test:integration` needs the dev server, `TEST_DATABASE_URL` and
`INNGEST_DEV=1`; it is not part of `pnpm verify`.

## Boundaries

- Only this app touches Neon (D3a). The Workers never hold a database credential.
- Every query scopes by `userId` in the `where` clause; there is no RLS.
- Webhooks verify HMAC over the raw body before parsing (`fastify-raw-body` per route).
- Account timezone writes validate through `@saas/auth` `assertValidTimezone` and persist the returned trimmed IANA zone: `completeConsent` and `updateProfile` store the normalized zone.
- `/health` answers without a database query, so the keep-warm ping costs almost nothing.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/api` | `src/index.ts` |

## Config keys

`DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `NODE_ENV`, `PORT`, `LOG_LEVEL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEY_ID`, `SENSITIVE_DATA_KEYS`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_DEV`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_DRAFTS_BUCKET`, `R2_MEDIA_BUCKET`, `R2_ENDPOINT`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_BASE_URL`, `RESEND_API_BASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`, `OPS_ALERT_EMAIL`, `CORS_DEV_ORIGINS`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SENTRY_DSN`, `POSTHOG_API_KEY`, `POSTHOG_HOST`, `GIT_COMMIT_SHA`, `RENDER_GIT_COMMIT`, `WEB_RISK_API_KEY`, `WEB_RISK_API_BASE_URL`, `SAFETY_PRIMARY_QUALIFIED`, `SAFETY_SUPPLEMENTAL_FEED_URL`, `SAFETY_SUPPLEMENTAL_FEED_TOKEN`.

All are read only through `src/env.ts` and documented in `docs/secrets.md`. Required keys stop boot; provider keys are optional and turn their feature off.
