# `@saas/config`

The single source of truth for anything a product decision can change: site metadata, plans, routes, and limits.

## Status

Scaffold. The Spec 2 decisions are recorded as D74–D94 in `.scratch/stack-reconciliation/decisions.md`; the implementation is pending. Nothing is invented ahead of those decisions.

## Contents (planned)

Five public entry points at the package root, with implementation in `lib/` and subpath exports (`@saas/config/site`, `/plans`, `/routes`, `/limits`, `/defaults`). No aggregate barrel (D39, D43).

- `site.ts` — product name, registered domain, subdomain URLs, support address, social links
- `plans.ts` — one plan, two billing intervals, Dodo product ids, quotas, `entitlementsFor`
- `routes.ts` — one set of path builders for marketing, web, API and public pages, plus reserved slugs
- `limits.ts` — rate limits per route and identity, plus the Upstash command budget
- `defaults.ts` — product defaults such as double opt-in and the booking reminder time

## Boundary

- Leaf package: imports nothing else from the workspace.
- Read by every app and package, including the Workers build, so no Node-only API.
- Exported as source. No build step (D8).

## Entry points

| Export path    | File       |
| -------------- | ---------- |
| `@saas/config` | `index.ts` |
