# `@saas/email`

Resend client and React Email templates, imported by `apps/api` only.

## Status

Scaffold (`stub: true`). `index.ts` is an empty placeholder; no templates or client yet.

## Localization seam

The future React Email templates consume the same surface-owned catalog and package-root `@saas/i18n` API (`createTranslator`, `createFormatters`) as the web and marketing surfaces; the core entry point stays Node-safe without React. `tests/i18n.test.tsx` renders a test-only catalog in `tests/fixtures/en.json` through `@react-email/components` (`Html`, `Text`, `Link`, `render`) to prove ICU interpolation/plurals, rich-text slots, escaped values and `en-US` formatting without adding a production template, export, Resend client or endpoint.

## Boundary

- Network access lives here; templates receive plain data and read nothing themselves.
- No database imports: the caller loads the data and passes it in.
- Sender identity comes from `@saas/config`, never a literal.
- Email copy lives in an email-owned catalog; `@saas/i18n` never owns email copy.

## Entry points

| Export path   | File       |
| ------------- | ---------- |
| `@saas/email` | `index.ts` |
