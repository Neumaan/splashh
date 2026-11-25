# Working in `@saas/email`

## What this package owns

The Resend client and pure React Email templates.

## What it must never do

- **Templates are pure.** Props in, HTML out; no queries, no environment reads inside a template.
- **No hardcoded sender or URL.** Both come from `@saas/config`.
- **Templates for both kinds.** Render transactional and marketing templates; the Messaging service owns kind, consent, suppression and quiet hours. Newsletter content belongs to Spec 10.
- **Fail loudly.** A send error is an `AppError`, never a swallowed promise.
