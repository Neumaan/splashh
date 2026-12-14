# Working in `@saas/i18n`

## What this package owns

Shared ICU JSON message formatting (`intl-messageformat`), safe fallback resolution, catalog/placeholder validation, typed key helpers, thin React adapter (`@saas/i18n/react`), and `Intl` / `date-fns` formatting helpers.

## What it must never do

- **No surface copy ownership.** Dashboard, marketing, and email catalogs belong to their respective surfaces (`D208`).
- **No React in core.** `@saas/i18n` (`index.ts`) must never import React so Astro and email templates never pull React unnecessarily.
- **No global mutable request locale.** All formatting and message resolution takes explicit locale/timezone inputs (`ADR 0012`).
- **No raw HTML sinks.** Rich-text ICU slots receive caller-rendered elements only (`D210`).
- **No build step.** Consumers import TypeScript source directly via package-root entry points.
