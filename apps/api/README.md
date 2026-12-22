# `@saas/api`

Fastify REST API on Render. It is the only process in the workspace that holds a Postgres connection.

It owns the Better Auth handler, the oRPC procedure implementations, the Inngest job mount, the Dodo and Resend webhook endpoints, and the public short-link redirect `/l/{nanoid}`.

## Status

Fastify with Better Auth (`/api/auth/*`), oRPC (`/api/rpc/*` with `system`, `auth`, `account`, `slug`, `onboarding`, `pages`), `/health` (no database), `/api/inngest` (daily maintenance + webhook + account export functions) and the two signed webhook routes.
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

Spec 6 T06.12 (D231–D233, D237–D238, D241) adds the strict server-side
publish review in `src/rpc/publish-review-handlers.ts`, mounted as
`pages.reviewPublish`: it validates the submitted current working state — the
valid last local edit before its next backup, so publishing full state needs
no prior sync (D231) — through the shared contract collectors
(`collectPublishReviewIssues`), and revalidates every referenced asset
(`collectAssetReferences`: profile avatar `profile.avatarAssetId`, Image `data.assetId`, Link `data.thumbnailAssetId`)
through the owner-scoped `AssetReadinessResolver` port
(`src/pages/asset-readiness.ts`). With no T06.11 media pipeline the resolver
is unconfigured, so every referenced asset fails closed exactly as D228/D238
require; the seam is ready for T06.11 to wire a real resolver. The review is
read-only — a refused review performs no writes, preserves the draft backup
and working copy intact, and emits no events (D240). The owner-scoped page
lookup the draft and review procedures share lives in `src/rpc/owned-page.ts`.
Public link safety stays with Spec 7, the entitlement gate with T13.01's
evaluator, and the explicit Publish/Unpublish workflow with T08.09, which
calls this contract before committing a publication.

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
- Account timezone writes validate through `@saas/auth` `assertValidTimezone` and persist the returned trimmed IANA zone: raw `/api/auth/sign-up/email` consent recording, `completeConsent`, and `updateProfile` all store the normalized zone.
- `/health` answers without a database query, so the keep-warm ping costs almost nothing.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/api` | `src/index.ts` |

## Config keys

`DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `NODE_ENV`, `PORT`, `LOG_LEVEL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEY_ID`, `SENSITIVE_DATA_KEYS`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_DEV`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_DRAFTS_BUCKET`, `R2_ENDPOINT`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_BASE_URL`, `RESEND_API_BASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`, `OPS_ALERT_EMAIL`, `CORS_DEV_ORIGINS`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SENTRY_DSN`, `POSTHOG_API_KEY`, `POSTHOG_HOST`, `GIT_COMMIT_SHA`, `RENDER_GIT_COMMIT`.

All are read only through `src/env.ts` and documented in `docs/secrets.md`. Required keys stop boot; provider keys are optional and turn their feature off.
