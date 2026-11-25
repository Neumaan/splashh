# Working in `@saas/marketing`

Astro site on Cloudflare Workers: landing, blog, and the public creator profile.

## What this package owns

The public Astro site: landing page, blog, and the server-rendered creator profile.

## What it must never do

- **Zero JS on profile pages.** No client islands on `/{slug}`. Clicks are counted by the API.
- **No server-only imports.** `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security` are forbidden here and the boundary check enforces it.
- **No Node builtins.** `fs`, `net`, `pg` do not exist in the Workers runtime.
- **One server-rendered route.** Only the profile sets `prerender = false`; everything else is static.
- **No URLs from string literals.** Site and route values come from `@saas/config`; `PUBLIC_*` variables are validated in `src/env.ts`. `astro.config.mjs` reads the same config, not an `example.com` placeholder.
- **Sentry is required in production.** The browser config refuses a missing `PUBLIC_SENTRY_DSN` when the production build is served from the configured host; a localhost preview of that build is not a deployment. The Worker config also runs during prerender, so its DSN is enforced by `provision-check`. The Worker keeps the shared scrub rules locally because `@saas/security` is forbidden here (D153, O-S3-07).
- **No `.astro` extension in a URL**, and no way to request a source file over HTTP.
- Blog content lives in `src/content/blog/` as MDX (D33), not in the database.

## Before finishing

```bash
pnpm --filter @saas/marketing build
pnpm typecheck
pnpm lint
pnpm boundaries
```
