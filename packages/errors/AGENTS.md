# Working in `@saas/errors`

## Rules

- **One error shape.** Route code throws `AppError`; it never invents a second error class.
- **No leaked internals.** A client sees a stable code, a status and a developer-facing message; the UI localizes by code. Driver text stays in the log.
- **`assertFound` instead of `undefined`.** A missing row is a 404, not a silent continue.
- **`57P01` is retried exactly once.** Neon's idle suspend closes connections; a second retry hides a real outage.
- **Stay a leaf** and keep the surface browser-safe.
