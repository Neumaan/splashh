# `@saas/web`

Authenticated creator dashboard: a Vite + React single-page app, shipped as static assets on Cloudflare Workers.

Routing is React Router's data router; server state is TanStack Query; every request goes through `@saas/api-contract` and `ky`. Multi-step flows use XState once the first real flow lands; it is not installed ahead of a machine because an unused dependency is dead weight.

## Status

Spec 4 auth, legal consent (`/consent`), soft-deletion reactivation (`/reactivate`), five-step XState onboarding (`/onboarding`), and account settings (`/settings`) routes and gates are implemented, alongside T05.03 shared feedback, form, error-localization, query-key, JSON i18n (`src/messages/en.json`), and dirty-work patterns (`stub: true` remains until Spec 5 completes the full dashboard shell).

## Run

```bash
pnpm --filter @saas/web dev
pnpm --filter @saas/web build
```

## Boundaries

- Browser code only. Never imports `@saas/db`, `@saas/auth` (except pure `@saas/auth/roles` if needed), `@saas/email`, `@saas/security`.
- No database credential ever reaches this bundle.
- Every route is `noindex`; this app is not a crawl target.

## Auth sessions

Cookie-only Better Auth sessions in every supported environment (`D133`, `D185`); previews are disabled in `wrangler.jsonc` and bearer token mode is removed.

## Entry points

| Export path | File           |
| ----------- | -------------- |
| `@saas/web` | `src/main.tsx` |

## Config keys

`VITE_API_URL`, `VITE_SENTRY_DSN`, `VITE_SENTRY_RELEASE`, `VITE_TURNSTILE_SITE_KEY` - validated in `src/env.ts` before the app boots. Only VITE_ variables reach the browser bundle. Sentry refuses to start in production without a DSN (D153).
