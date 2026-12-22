# Glossary â€” `@saas/api`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                         | Meaning here                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Route**                    | An oRPC procedure implementation mounted as a Fastify handler.                                                                                                                                         |
| **Handler**                  | The request-scoped function that receives a validated input and a session.                                                                                                                             |
| **Webhook**                  | An inbound call from Dodo or Resend, verified over the raw body before parsing.                                                                                                                        |
| **Webhook event**            | One stored inbound event, unique per `(provider, provider_event_id)` and retained 30 days (D125).                                                                                                      |
| **Replay window**            | The five-minute signature tolerance; a stale timestamp is rejected before any insert (D141).                                                                                                           |
| **Handler registry**         | The typed `registerWebhookHandler(provider, eventType, handler)` map; an unknown type is acknowledged and logged.                                                                                      |
| **Job**                      | An Inngest function mounted at `/api/inngest`: `maintenance` (incl. `purge-deleted-accounts`), `processWebhookEvent`, and `exportAccountData`.                                                         |
| **Fresh session**            | Live Postgres check (`disableCookieCache: true`) confirming `lastVerifiedAt` is within 10 minutes (`D202c`).                                                                                           |
| **Security notice**          | Plain Resend REST email sent on password change/reset, email change (old address), and 2FA changes (`D198`, `D202c`).                                                                                  |
| **Job run**                  | The `job_runs` ledger row keyed by the unique Inngest run id; the daily maintenance row is the heartbeat (D123).                                                                                       |
| **Readiness**                | `checkReadiness({ db, redis })`, a function used by provisioning and database tests; there is no route (D154).                                                                                         |
| **Error envelope**           | `{ error: { code, message, requestId, details? } }` for plain routes; oRPC carries the same code (D132).                                                                                               |
| **Purge**                    | A Cloudflare cache invalidation by URL, issued after publish.                                                                                                                                          |
| **Account timezone**         | The trimmed valid IANA zone returned by `@saas/auth` `assertValidTimezone` and persisted by sign-up consent recording, `completeConsent`, and `updateProfile`.                                         |
| **Env**                      | The validated environment object built once in `src/env.ts`; a missing required key names only itself.                                                                                                 |
| **Draft backup**             | The private-R2 object `drafts/{owner}/{page}.json` holding one page's validated working draft; written conditionally against the last confirmed etag (D231).                                           |
| **Conditional write**        | A `putObjectConditional` guarded by `If-None-Match: "*"` (first save) or `If-Match: <etag>` (later saves); a refused precondition is a revision conflict.                                              |
| **Read-back verification**   | The exact-bytes `getObjectConditional` after an ambiguous transport result; matching bytes confirm the revision, anything else stays `ambiguous` (D231).                                               |
| **Page lifecycle event**     | A PostHog capture after a successful pages-management operation — `page_created`, `page_duplicated`, `page_renamed`, `page_deleted` — with ids and approved categories only (D240).                    |
| **Media asset**              | One owner-scoped upload row in `media_assets` (`kind` `image` or `avatar`) that counts once toward the 1,000-asset ceiling while its original plus variants count toward the 500 MiB allowance (D238). |
| **Upload reservation**       | The `media.initUpload` transaction that reserves bytes and asset count before issuing short-lived signed PUT access for `media/{owner}/{asset}/upload`.                                                |
| **Variant**                  | A metadata-free WebP derivative of a private original at a configured width: `320/640/960/1440/1920` for images, `96/192/384` for avatars/thumbnails, capped at source resolution.                     |
| **Media placement**          | A durable `(page, block, kind)` reference from a draft or live page block to an asset; any placement blocks asset deletion until replaced or removed.                                                  |
| **Media hold**               | A durable working-copy or page hold that blocks deletion until released with an explicit `reconciled` or `discarded` mode; acquisition is serialized with deletion claims (D239).                      |
| **Deletion claim**           | The `deletion_claimed_at` marker taken under a row lock before removing an asset's objects; attachment, confirmation and hold acquisition fail while it is set.                                        |
| **Preview access**           | A short-lived owner-only signed URL for a ready variant from `media.previewAccess`; never issued for private originals or anonymous visitors.                                                          |
| **Live media authorization** | The API seam (`src/media/access.ts`) that checks ownership and a live media reference before cached bytes are served, fails closed and returns 404 when no live reference remains.                     |
| **Publish media readiness**  | The `src/media/publish.ts` validation seam requiring every referenced image asset to be owned and `ready` before publish; Spec 7/8 callers apply it at Publish.                                        |
| **Unconfirmed cleanup**      | The maintenance step that lists and deletes objects for unconfirmed assets older than `limits.media.unconfirmedCleanupHours` (24 hours), releasing claims for retry on object failure.                 |
| **Media cache purge**        | Cloudflare invalidation of `mediaCacheKey(assetId)` plus affected page URLs when the last live reference is lost; browser responses revalidate against live authorization before cached bytes.         |
| **Asset lifecycle event**    | A PostHog capture after a successful upload or deletion — `asset_uploaded`, `asset_deleted` — carrying `assetId` and `category: "image"` only (D240).                                                  |

## Boundaries

- The only process with a Postgres connection (D3a). Nothing else in the workspace may open one.
- Long-lived Node process on Render: pool per process, never per request.
- Every query scopes by `userId` in the `where` clause; no RLS.
