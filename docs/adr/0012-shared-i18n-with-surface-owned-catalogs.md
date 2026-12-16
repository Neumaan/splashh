# Shared i18n API with surface-owned catalogs

**Status:** accepted (from D207–D210, 2026-12-14)

## Context

React dashboard, Astro pages and email templates need consistent formatting and message behavior without sharing audience-specific copy or importing a frontend framework into every runtime. Native Intl formats values but does not supply the complete ICU message contract. Separate parsers/catalog conventions would make later language additions require code changes on every surface.

## Decision

Spec 5 adds a source-only `@saas/i18n` deep module with package-root TypeScript APIs. Use FormatJS `intl-messageformat` for ICU JSON messages, with typed keys and thin runtime integrations. The package owns formatting, interpolation, plurals and fallback; each surface owns its catalogs. Config owns language and regional policy: English only, formatting locale `en-US`, separate saved account IANA timezone. Runtime-dependency intake remains mandatory before installation.

## Consequences

No internal package build step or global mutable request locale. Core must work without React; browser and Worker imports must not pull server-only modules. Invalid/missing English messages or required arguments fail validation; production fallback never exposes raw keys or interpolation data. Rich text uses named caller-rendered slots, not arbitrary HTML. Future language additions are config/catalog changes, with pseudo-locales confined to tests/dev today.

Implementation must add meaningful message/type/format/consumer tests and pass `pnpm verify`. This ADR records the approved architecture; no i18n package or dependency is installed by the documentation change.
