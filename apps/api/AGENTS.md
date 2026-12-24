# Working in `@saas/api`

The only server. Fastify on Render, a long-lived process with a bounded pool.

## What this package owns

The Fastify server, its routes and plugins, and the only Postgres connection in the workspace.

## What it must never do

- **This is the only place a Postgres connection exists.** Never add one to a Worker or a frontend package.
- **Scope every query by `userId`.** No RLS, no fallback: an omitted `where` is an IDOR. Add a per-resource test that proves the scope. The sole intentional public exception is `findPublishedPageBySlug` behind the read-only `GET /api/public/pages`: it is unscoped by owner but live-only (`pages.status = 'live'`), requires a published snapshot and projects only `{ slug, publishedAt, document }`; never widen it to owner/title/draft fields or another table (T07.01).
- **Public profile reads and the beacon seam stay strict and fail closed (T07.01).** `src/public/routes.ts` reads only `findPublishedPageBySlug` through the injected `PublicPagesPort`, validates query/body with the strict contract schemas, returns `no-store` on every success and `AppError` envelope (`NOT_FOUND` for missing/non-live/malformed snapshots, `VALIDATION_FAILED` for extra/bad input, `UPSTREAM_UNAVAILABLE` when the port is unwired), and never exposes owner, dashboard title or draft fields. `POST /api/public/page-views` accepts only the strict `{ slug, source }` beacon envelope (including the beacon's `text/plain` JSON body) and acknowledges `{ accepted: true }`; collection, deduplication, visitor keys and timezone buckets are explicitly T14.05's seam and must not be invented here. Public URL invalidation goes through `src/cache/purge.ts` (`purgePublicPageLifecycle` covers publish, unpublish, suspension, lock and deletion; T07.02 wires the lifecycle calls and surfaced failures). The API normalizes `GIT_COMMIT_SHA`/`RENDER_GIT_COMMIT` through `normalizeDeployId` so its short deploy id matches the marketing Worker's `PUBLIC_DEPLOY_ID` in purge URLs and cache keys. The published snapshot intentionally keeps hidden/scheduled blocks for the renderer's D237 visibility and transition evaluation; draft-only and owner/private fields are never accepted by the strict public schema. Public media delivery remains an open Spec 7/8 handoff after T06.11 (O-S6-01).
- **Validate at the boundary.** Env vars, request input, webhook payloads and outbound responses all pass through Zod. `src/env.ts` validates the whole environment at boot; a missing required key exits with its name only, never its value. No source file reads a bare `process.env.KEY`. Account timezone writes validate through `assertValidTimezone` and persist its returned trimmed IANA zone on every path (raw `/api/auth/*` sign-up consent recording, `completeConsent`, `updateProfile`).
- **Webhooks read the raw body.** Register `fastify-raw-body` on the route and compare HMACs with `timingSafeEqual`; never parse first.
- **Errors flow through `@saas/errors`.** Throw `AppError`; map SQLSTATE rather than leaking driver text.
- **No polling.** No keep-warm database ping, no cron shorter than 30 minutes.
- **`/health` must not query.** It answers from memory so the 3-minute external check is nearly free.
- **Outbound calls go through the SSRF guard** in `@saas/security`. Never call a user-supplied URL directly.
- **Versioning:** internal routes are unversioned; a breaking change is expand-then-contract over at least one deploy. No `/v1`.
- **Webhooks:** verify the raw bytes before parsing, store once by `(provider, provider_event_id)`, enqueue only a `received` row, never sweep. `webhook event`, `replay window` and `handler registry` are the package vocabulary.
- **Jobs:** no in-memory state, safe to run twice, cron in `@saas/config`, step output is ISO strings only. Spec 4 runs three functions (`maintenance`, `processWebhookEvent`, `exportAccountData`); maintenance includes `purge-unconfirmed-media` for 24-hour unconfirmed media cleanup (D239).
- **Image media is private and content-verified.** Originals and variants stay in `R2_MEDIA_BUCKET`; uploads reserve quota before signed access, `confirmUpload` checks exact object identity and bytes (still JPEG/PNG/WebP/AVIF only, never SVG/GIF/animated/HEIC), strips EXIF/GPS metadata, applies orientation, and produces config-width WebP variants. Preview access is owner-only and variant-only; publish validation requires ready owned assets; deletion is blocked while draft/live placements or active holds exist and is serialized with hold acquisition. Use `src/media/access.ts` for live authorization and `src/media/publish.ts` for publish readiness; never serve cached media without a live-reference check (D228, D238, D239).
- **Media cleanup and purge.** Unconfirmed objects are removed after 24 hours (stale cleanup claims from a crashed purge are re-claimed); permanent page deletion releases page-associated holds and cascades placements; media/page cache URLs are purged when the last live reference is lost; account hard deletion purges owner media objects first. Hold abandonment requires echoing the asset filename. Analytics emits `asset_uploaded`/`asset_deleted` only after success with IDs and no file contents (D240).
- **Observability:** 5xx only in Sentry, scrubbed, with `requestId`; the log list is shared with the scrubber in `@saas/security`.
- **Readiness is a method.** `buildApp(deps).readiness()` runs `checkReadiness` on the injected ports; there is no `/health/ready` route (D154).
- **Settings are read once per job request.** The Zod map in `src/settings/schemas.ts` validates `ops.alerts.neon`; the daily job reads it once and never caches across requests (D145).
- **Failures are visible.** The purge logs `{ event: "job.purge", deleted }` and an unconfigured alert channel logs `ops.alert.unconfigured` (D155).
- **Draft backups are conditional and explicit.** `src/storage/r2-drafts.ts` writes one `drafts/{owner}/{page}.json` object with `If-None-Match: "*"` on the first save and `If-Match` afterwards; HTTP 412 is a conflict, an ambiguous transport result is verified by an exact-bytes read-back, and unconfigured R2 is a `not-configured` result — never a silent success and never an empty-looking draft (D231). No working-draft JSON ever reaches Postgres.
- **Draft RPCs are owner-scoped and validated.** `pages.getDraft` / `pages.saveDraft` look up the page for the active session owner, accept validated draft JSON only (never pending unfinished input), return explicit `absent`/`unavailable`/`conflict` outcomes, and emit `page_draft_saved` plus the asynchronous Upstash cache refresh only after a confirmed conditional write. The cache never overrides R2's etag or revision (D231, D232, D240).
- **Publish review is read-only and fails closed (T06.12).** `pages.reviewPublish` validates the submitted current working state through the shared contract collector — never the last backup, so full-state publishing can use the valid last local edit before its next backup (D231) — and revalidates referenced assets through the owner-scoped `AssetReadinessResolver` port, including the page-profile avatar (`profile.avatarAssetId`, T06.13). With no resolver configured every referenced asset is reported as an asset issue (D228/D238); a refused review performs no writes, preserves the draft, and emits no events. Public link safety stays with Spec 7 and the entitlement gate with T13.01/T08.09.

## Before finishing

```bash
pnpm --filter @saas/api build
pnpm typecheck
pnpm lint
pnpm boundaries
pnpm test
```
