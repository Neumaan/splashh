# `@saas/i18n`

Shared ICU message formatting, catalog validation, fallback resolution, and `Intl` + `date-fns` formatting helpers, exported as TypeScript source.

## Entry points

| Export path         | File        |
| ------------------- | ----------- |
| `@saas/i18n`        | `index.ts`  |
| `@saas/i18n/react`  | `react.tsx` |

## Config keys

Reads `@saas/config/site` (`site.languages`, `site.name`) and `@saas/config/limits` where needed. No environment variables.

## Boundary

- No build step (`exports` points at TypeScript source).
- Core `@saas/i18n` entry point never imports React so Astro and `@saas/email` can consume it without a React runtime dependency.
- No global mutable request locale.
- Surface-owned catalogs stay with each consumer (`apps/web`, `apps/marketing`, `@saas/email`).
