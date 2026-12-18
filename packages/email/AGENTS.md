# Working in `@saas/email`

## What this package owns

The Resend client, pure React Email templates, email-owned message catalogs and the test-only localization seam (`tests/i18n.test.tsx`) for those future templates. The package remains a scaffold (`stub: true`) until real behavior lands.

## What it must never do

- **Root API and surface-owned copy.** Consume `@saas/i18n`'s package-root `createTranslator`/`createFormatters` with an email-owned catalog; never put email copy in `@saas/i18n`. Keep `tests/i18n.test.tsx` and `tests/fixtures/en.json` as test-only proof, never production templates or exports, and keep `@saas/email` a scaffold.
- **Templates are pure.** Props in, HTML out; no queries, no environment reads inside a template.
- **No hardcoded sender or URL.** Both come from `@saas/config`.
- **Templates for both kinds.** Render transactional and marketing templates; the Messaging service owns kind, consent, suppression and quiet hours. Newsletter content belongs to Spec 10.
- **Fail loudly.** A send error is an `AppError`, never a swallowed promise.
