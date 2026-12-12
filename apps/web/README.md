# `@saas/web`

Authenticated creator dashboard: a Vite + React single-page app, shipped as static assets on Cloudflare Workers.

Routing is React Router's data router; server state is TanStack Query; every request goes through `@saas/api-contract` and `ky`. Multi-step flows use XState once the first real flow lands; it is not installed ahead of a machine because an unused dependency is dead weight.

## Status

Scaffold. `vite.config.ts` and `wrangler.jsonc` exist; `src/` holds only `vite-env.d.ts`. No routes, components or auth wiring yet, and no `index.html` — so `vite build` fails with `UNRESOLVED_ENTRY` until the first entry lands.

## Run

```bash
pnpm --filter @saas/web dev
pnpm --filter @saas/web build
```

## Boundaries

- Browser code only. Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- No database credential ever reaches this bundle.
- Every route is `noindex`; this app is not a crawl target.

## Auth on preview hosts

`*.workers.dev` is a separate public suffix, so a `.example.com` cookie cannot reach it. Preview builds use the API's bearer mode with the token in `sessionStorage` and `credentials: false`.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/web` | `src/main.tsx` |

## Config keys

`VITE_API_URL`, `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE` - validated in `src/env.ts` before the app boots. Only VITE_ variables reach the browser bundle. Sentry refuses to start in production without a DSN (D153).
