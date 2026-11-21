# `@saas/api`

Fastify REST API on Render. It is the only process in the workspace that holds a Postgres connection.

It owns the Better Auth handler, the oRPC procedure implementations, the Inngest job mount, the Dodo webhook endpoint, and the public short-link redirect `/l/{nanoid}`.

## Status

Scaffold plus boot-time environment validation. `src/env.ts` validates the whole environment on startup and exits with key names only on a missing required value. No routes, plugins, services, schema or contract implementations yet.

## Run

```bash
cp .env.example .env
pnpm db:up                        # Docker Postgres 18, not a Neon branch
pnpm --filter @saas/api build
node apps/api/dist/index.js
```

`build` bundles with esbuild to `dist/index.js`; Render runs that file.

## Boundaries

- Only this app touches Neon (D3a). The Workers never hold a database credential.
- Every query scopes by `userId` in the `where` clause; there is no RLS.
- Webhooks verify HMAC over the raw body before parsing (`fastify-raw-body` per route).
- `/health` answers without a database query, so the keep-warm ping costs almost nothing.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/api` | `src/index.ts` |

## Config keys

`DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `NODE_ENV`, `PORT`, `LOG_LEVEL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT`, `SENSITIVE_DATA_KEY_ID`, `SENSITIVE_DATA_KEYS`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_PRO_MONTHLY`, `DODO_PRODUCT_ID_PRO_YEARLY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SENTRY_DSN`.

All are read only through `src/env.ts` and documented in `docs/secrets.md`. Required keys stop boot; provider keys are optional and turn their feature off.
