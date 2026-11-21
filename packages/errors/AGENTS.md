# Working in `@saas/errors`

## What this package owns

The shared error vocabulary, `AppError`, safe outcomes and SQLSTATE mapping.

## What it must never do

- **One error shape.** Route code throws `AppError`; it never invents a second error class.
- **No leaked internals.** A client sees a stable code, a status and a developer-facing message; the UI localizes by code. Driver text stays in the log.
- **`assertFound` instead of `undefined`.** A missing row is a 404, not a silent continue.
- **`57P01` is retried exactly once.** Neon's idle suspend closes connections; a second retry hides a real outage.
- **One registry, one source.** `lib/codes.ts` is the only place a code's status, meaning and retryability are written; no second status switch.
- **Details are curated.** The four `details` shapes never carry driver text, SQL or raw values; `errorEnvelope` always includes a request id.
- **Stay a leaf** and keep the surface browser-safe.
