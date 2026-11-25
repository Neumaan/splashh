# Working in `@saas/web`

Authenticated React SPA for creators. Vite build, static assets on Cloudflare Workers.

## What this package owns

The authenticated React dashboard: routing, server-state wiring and the oRPC client.

## What it must never do

- **The contract is the only API surface.** Import routes and types from `@saas/api-contract`; never hand-write a fetch path.
- **`ky` is the client.** Do not replace it with `fetch`.
- **TanStack Query owns server state.** No ad-hoc caching layer, no duplicated loading flags.
- **No server packages.** `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` are forbidden here.
- **No secrets in the bundle.** Only `VITE_*` variables are exposed; nothing sensitive goes in them. `src/env.ts` validates them; tests inject the source instead of mutating `import.meta.env`.
- **Drafts are local first.** Editor state goes to `localStorage`, mirrors to Upstash, and reaches Postgres only on publish.
- **Multi-step flows are XState machines.** Onboarding, editor/publish and checkout get an explicit `xstate` machine; do not encode them as a pile of `isLoading`/`step` booleans. Install `xstate` + `@xstate/react` with the first real flow — do not add an unused dependency.
- **`noindex` everywhere.** This app must never appear in a search result.
- **Sentry is required in production.** `src/observability/sentry.ts` refuses a missing `VITE_SENTRY_DSN` when `import.meta.env.PROD`; the browser keeps the shared scrub rules locally because `@saas/security` is forbidden here (D153, O-S3-07).

## Before finishing

```bash
pnpm --filter @saas/web build
pnpm typecheck
pnpm lint
pnpm boundaries
```
