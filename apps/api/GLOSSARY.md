# Glossary â€” `@saas/api`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                       | Meaning here                                                                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Route**                  | An oRPC procedure implementation mounted as a Fastify handler.                                                                                                                                                                   |
| **Handler**                | The request-scoped function that receives a validated input and a session.                                                                                                                                                       |
| **Webhook**                | An inbound call from Dodo or Resend, verified over the raw body before parsing.                                                                                                                                                  |
| **Webhook event**          | One stored inbound event, unique per `(provider, provider_event_id)` and retained 30 days (D125).                                                                                                                                |
| **Replay window**          | The five-minute signature tolerance; a stale timestamp is rejected before any insert (D141).                                                                                                                                     |
| **Handler registry**       | The typed `registerWebhookHandler(provider, eventType, handler)` map; an unknown type is acknowledged and logged.                                                                                                                |
| **Job**                    | An Inngest function mounted at `/api/inngest`: `maintenance` (incl. `purge-deleted-accounts`), `processWebhookEvent`, and `exportAccountData`.                                                                                   |
| **Fresh session**          | Live Postgres check (`disableCookieCache: true`) confirming `lastVerifiedAt` is within 10 minutes (`D202c`).                                                                                                                     |
| **Security notice**        | Plain Resend REST email sent on password change/reset, email change (old address), and 2FA changes (`D198`, `D202c`).                                                                                                            |
| **Job run**                | The `job_runs` ledger row keyed by the unique Inngest run id; the daily maintenance row is the heartbeat (D123).                                                                                                                 |
| **Readiness**              | `checkReadiness({ db, redis })`, a function used by provisioning and database tests; there is no route (D154).                                                                                                                   |
| **Error envelope**         | `{ error: { code, message, requestId, details? } }` for plain routes; oRPC carries the same code (D132).                                                                                                                         |
| **Purge**                  | A Cloudflare cache invalidation by URL, issued after publish.                                                                                                                                                                    |
| **Account timezone**       | The trimmed valid IANA zone returned by `@saas/auth` `assertValidTimezone` and persisted by sign-up consent recording, `completeConsent`, and `updateProfile`.                                                                   |
| **Env**                    | The validated environment object built once in `src/env.ts`; a missing required key names only itself.                                                                                                                           |
| **Draft backup**           | The private-R2 object `drafts/{owner}/{page}.json` holding one page's validated working draft; written conditionally against the last confirmed etag (D231).                                                                     |
| **Conditional write**      | A `putObjectConditional` guarded by `If-None-Match: "*"` (first save) or `If-Match: <etag>` (later saves); a refused precondition is a revision conflict.                                                                        |
| **Read-back verification** | The exact-bytes `getObjectConditional` after an ambiguous transport result; matching bytes confirm the revision, anything else stays `ambiguous` (D231).                                                                         |
| **Page lifecycle event**   | A PostHog capture after a successful pages-management operation â€” `page_created`, `page_duplicated`, `page_renamed`, `page_deleted` â€” with ids and approved categories only (D240).                                          |
| **Draft backup RPC**       | The owner-scoped `pages.getDraft` and `pages.saveDraft` procedures carrying validated draft JSON and the last confirmed etag; outcomes are `present`/`absent`/`unavailable` and `saved`/`conflict`/`unavailable` (D231, T06.03). |
| **Draft cache**            | The asynchronous Upstash `draft-cache:v1:{owner}:{page}` entry refreshed after a confirmed R2 save with a 60-minute TTL; never authoritative and never establishes a revision (D231).                                            |
| **Draft saved event**      | The `page_draft_saved` PostHog capture emitted with owner/page ids only after a successfully confirmed backup (D240).                                                                                                            |

## Boundaries

- The only process with a Postgres connection (D3a). Nothing else in the workspace may open one.
- Long-lived Node process on Render: pool per process, never per request.
- Every query scopes by `userId` in the `where` clause; no RLS.
