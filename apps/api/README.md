# `@saas/api`

Fastify REST API on Render. It is the only process in the workspace that holds a Postgres connection.

It owns the Better Auth handler, the oRPC procedure implementations, the Inngest job mount, the Dodo webhook endpoint, and the public short-link redirect `/l/{nanoid}`.

## Status

Scaffold. `src/index.ts` is a placeholder and `render.yaml` describes the service. No routes, plugins, services, schema or contract implementations yet.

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
