# `@saas/config`

The single source of truth for anything a product decision can change: site metadata, plans, routes, and limits.

## Status

Scaffold. `index.ts` is an empty placeholder; the field list arrives with the PRD. Nothing is invented here ahead of it.

## Contents (planned)

- `site.ts` — name, branding, domain URLs, social links
- `plans.ts` — tiers, Dodo product ids, quotas
- `routes.ts` — one set of path builders for marketing, web and API
- `limits.ts` — rate-limit quotas per route and role

## Boundary

- Leaf package: imports nothing else from the workspace.
- Read by every app and package, including the Workers build, so no Node-only API.
- Exported as source. No build step (D8).
