# `@saas/marketing`

Public Astro site, deployed to Cloudflare Workers.

It serves the landing page, blog, feature pages, and the creator profile at `/{slug}`. The profile is the only route with `prerender = false`; everything else is static and cached at the edge.

## Status

Scaffold. `astro.config.mjs` and `wrangler.jsonc` exist; `src/` holds only `env.d.ts`. No pages, layouts, content collections or styles yet — those arrive with the PRD. `pnpm --filter @saas/marketing build` succeeds with zero pages today.

## Run

```bash
pnpm --filter @saas/marketing dev
pnpm --filter @saas/marketing build
```

## Boundaries

- Workers runtime: no TCP sockets, no `pg`, no Node `fs`/`net`.
- Never imports `@saas/db`, `@saas/auth`, `@saas/email`, `@saas/security`.
- Zero JavaScript on profile pages. A click is counted by the API on `/l/{nanoid}`, not by a beacon.

## Deploy

`wrangler.jsonc` declares the Worker, the `ASSETS` binding and the custom domain. The domain is `example.com` until the real one is known.

## Entry points

| Export path       | File                    |
| ----------------- | ----------------------- |
| `@saas/marketing` | `src/pages/index.astro` |

## Config keys

None read from the environment in source. Site and route values come from `@saas/config`; `astro.config.mjs` still holds the stand-in domain until Spec 2 lands `site.ts`.
