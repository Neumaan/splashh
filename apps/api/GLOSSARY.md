# Glossary — `@saas/api`

Terms as they are used inside this app. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term        | Meaning here                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| **Route**   | A oRPC procedure implementation mounted as a Fastify handler.                                           |
| **Handler** | The request-scoped function that receives a validated input and a session.                              |
| **Webhook** | An inbound call from Dodo, verified with HMAC over the raw body before parsing.                         |
| **Job**     | An Inngest function mounted at `/api/inngest`. Analytics flush every 6 hours; no cron under 30 minutes. |
| **Purge**   | A Cloudflare cache invalidation by URL, issued after publish.                                           |
| **Env**     | The validated environment object built once in `src/env.ts`; a missing required key names only itself.  |

## Boundaries

- The only process with a Postgres connection (D3a). Nothing else in the workspace may open one.
- Long-lived Node process on Render: pool per process, never per request.
- Every query scopes by `userId` in the `where` clause; no RLS.
