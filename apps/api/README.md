# `@saas/api`

Fastify REST API on Render. It is the only process in the workspace that holds a Postgres connection.

It owns the Better Auth handler, the oRPC procedure implementations, the Inngest job mount, the Dodo and Resend webhook endpoints, and the public short-link redirect `/l/{nanoid}`.

## Status

Fastify with Better Auth (`/api/auth/*`), oRPC (`/api/rpc/*` with `system`, `auth`, `account`, `slug`, `onboarding`), `/health` (no database), `/api/inngest` (daily maintenance + webhook + account export functions) and the two signed webhook routes.
The built-in pino logger redacts headers and secrets; Sentry captures 5xx only.
`src/env.ts` validates the whole environment at boot with key names only.
`checkReadiness({ db, redis })` is a function called by the provisioning check
and the database tests, not a mounted route (D154). `buildApp(deps).readiness()`
runs it on the app's injected ports.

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

`DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `NODE_ENV`, `PORT`, `LOG_LEVEL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEY_ID`, `SENSITIVE_DATA_KEYS`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_DEV`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_BASE_URL`, `RESEND_API_BASE_URL`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `NEON_API_BASE_URL`, `OPS_ALERT_EMAIL`, `CORS_DEV_ORIGINS`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SENTRY_DSN`, `POSTHOG_API_KEY`, `POSTHOG_HOST`, `GIT_COMMIT_SHA`, `RENDER_GIT_COMMIT`.

All are read only through `src/env.ts` and documented in `docs/secrets.md`. Required keys stop boot; provider keys are optional and turn their feature off.
