# `@saas/i18n`

Shared ICU message formatting, catalog validation, fallback resolution, and `Intl` + `date-fns` formatting helpers, exported as TypeScript source.

## Entry points

| Export path         | File        |
| ------------------- | ----------- |
| `@saas/i18n`        | `index.ts`  |
| `@saas/i18n/react`  | `react.tsx` |

### `@saas/i18n`

- `createTranslator(options)`: stateless ICU translator with typed keys (`MessageKey<Catalog>`), safe fallback (`requested -> fallback -> en`), metadata-only defect logging (never logs interpolated values/PII), `formatStrict`, and `rich`.
- `formatRichText(catalog, key, values, renderers, options?)`: renders named ICU `<slot>...</slot>` segments via caller callbacks without raw HTML sinks.
- `createFormatters({ locale, timeZone })`: explicit-locale/timezone helpers (`formatNumber`, `formatCurrency`, `formatDate`, `formatTime`, `formatDateTime`, `formatRelativeTime` via `date-fns` + `Intl.RelativeTimeFormat`, `formatList`, `formatPluralCategory`, `formatRegionName`, `formatLanguageName`).
- `validateCatalog`, `assertValidCatalog`, `checkCatalogParity`, `extractPlaceholders`: ICU syntax, completeness, and cross-locale argument/tag parity checks.
- `getLanguagePolicy`, `isSupportedLocale`, `resolveLocaleFallbackChain`, `isValidTimeZone`, `normalizeTimeZone`: config-backed policy and IANA timezone helpers.
- `toPseudoLocale`, `createPseudoCatalog`: dev/test-only expanded accented pseudo-locale transforms preserving ICU arguments and tags.
- `scanSourceForLiteralCopy`: JSX/Astro literal-copy guardrail scanner.

### `@saas/i18n/react`

- `createSurfaceI18n<Catalog>()`: returns isolated `{ Provider, useI18n, RichText }` typed to a surface's catalog.
- `I18nProvider`, `useI18n`, `RichText`: generic React context provider (accepting optional `locale`, `formattingLocale`, `direction`, and `timeZone` overrides for tests/future expansion), hook, and slot renderer without global mutable state.

## Config keys

Reads `@saas/config/site` (`site.languages`). No environment variables.

## Boundary

- No build step (`exports` points at TypeScript source).
- Core `@saas/i18n` entry point never imports React so Astro and `@saas/email` can consume it without a React runtime dependency.
- No global mutable request locale.
- Surface-owned catalogs stay with each consumer (`apps/web`, `apps/marketing`, `@saas/email`).
