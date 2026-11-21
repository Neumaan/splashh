# `@saas/errors`

The error vocabulary shared by the API and both clients: `AppError`, `assertFound`, `safeTry`, `safeFetch`, and SQLSTATE → HTTP mapping.

## Status

Implemented (`lib/`), with example, property and type-level tests in `tests/`. The shape matches `error-handling.md`; no second error class exists.

## Public surface

- `ERROR_CODES` / `ErrorCode` — the one closed registry: code → status → meaning → retryability (D103)
- `AppError` and one subclass per code, including `PayloadTooLargeError` (413) and `UnsupportedMediaTypeError` (415)
- Typed `details`: validation, quota, rate limit and upstream shapes — no driver text or raw values
- `errorEnvelope(error, requestId)` and `REQUEST_ID_HEADER` — the shared wire shape; transport mapping stays in `apps/api` (D132, D147)
- `assertFound(value, message?)`
- `safeTry(promise)`
- `safeFetch` — one configured ky instance; 8 s timeout, retries `GET` only
- `pgCode(error)` — walks the `cause` chain for a SQLSTATE
- `sqlstatePolicy(sqlstate)` — corrected status/code/retry policy; `57P01` is retried exactly once
- `sanitizeDatabaseError(error)` — `{ status, message }`, never SQL text

## Boundary

- Leaf package: imports nothing else from the workspace.
- Imported by all three apps, so nothing Node-only may leak into the export surface.
- `safeFetch` is built on `ky`; it is the outbound-call wrapper for trusted services. User-supplied URLs go through `fetchUserUrl` in `@saas/security` instead.

## Entry points

| Export path    | File       |
| -------------- | ---------- |
| `@saas/errors` | `index.ts` |
