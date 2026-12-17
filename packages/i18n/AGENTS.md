# Working in `@saas/i18n`

## What this package owns

Shared ICU JSON message formatting (`intl-messageformat`), safe fallback resolution, metadata-only defect reporting, catalog/argument parity validation (`validateCatalog`, `extractPlaceholders`, `checkCatalogParity`), typed key helpers (`MessageKey<Catalog>`), framework-agnostic rich-text slot segmentation (`formatRichText`), thin React adapter (`@saas/i18n/react`), `Intl` / `date-fns` formatting helpers (`createFormatters`), config-backed language policy and explicit-locale IANA timezone validation (`getLanguagePolicy`, `isSupportedLocale`, `resolveLocaleFallbackChain`, `isValidTimeZone`, `normalizeTimeZone`), dev/test-only pseudo-locale transforms (`toPseudoLocale`, `createPseudoCatalog`), and literal-copy source scanning (`scanSourceForLiteralCopy`).

## What it must never do

- **No surface copy ownership.** Dashboard, marketing, and email catalogs belong to their respective surfaces (`D208`).
- **No React in core.** `@saas/i18n` (`index.ts` and `lib/*.ts`) must never import React so Astro and email templates never pull React unnecessarily.
- **No global mutable request locale or host-default `Intl` locale.** All formatting, validation and message resolution takes explicit locale/timezone inputs from config or the caller (`ADR 0012`). Server and client formatting must agree for the same explicit locale and IANA timezone.
- **No unsupported language promise.** Runtime `site.languages` stays English-only (`en`/`en-US`/`ltr`); never add a language switcher, multilingual/RTL UI, localized route prefix or alternate `hreflang` URLs, and keep pseudo-locales and second-language catalogs in test/dev fixtures only (`D207`).
- **No raw HTML sinks.** Rich-text ICU slots receive caller-rendered elements only (`D210`).
- **No PII in defect logs.** Runtime formatting errors log metadata (`code`, `key`, `locale`, optional `argName`) and never log interpolation values.
- **No build step.** Consumers import TypeScript source directly via package-root entry points.
