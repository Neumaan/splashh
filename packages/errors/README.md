# `@saas/errors`

The error vocabulary shared by the API and both clients: `AppError`, `assertFound`, `safeTry`, `safeFetch`, and SQLSTATE → HTTP mapping.

## Status

Implemented (`lib/`), with example, property and type-level tests in `tests/`. The shape matches `error-handling.md`; no second error class exists.

## Public surface

- `AppError`, `BadRequestError`, `NotFoundError`, `ConflictError`, `UpstreamError`
- `assertFound(value, message?)`
- `safeTry(promise)`
- `safeFetch` — one configured ky instance; 8 s timeout, retries `GET` only
- `pgCode(error)` — walks the `cause` chain for a SQLSTATE
- `sanitizeDatabaseError(error)` — `{ status, message }`, never SQL text

## Boundary

- Leaf package: imports nothing else from the workspace.
- Imported by all three apps, so nothing Node-only may leak into the export surface.
- `safeFetch` is built on `ky`; it is the outbound-call wrapper for trusted services. User-supplied URLs go through `fetchUserUrl` in `@saas/security` instead.

## Entry points

| Export path    | File       |
| -------------- | ---------- |
| `@saas/errors` | `index.ts` |
