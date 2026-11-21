# `@saas/email`

Resend client and React Email templates, imported by `apps/api` only.

## Status

Scaffold. `index.ts` is an empty placeholder; no templates or client yet.

## Boundary

- Network access lives here; templates receive plain data and read nothing themselves.
- No database imports: the caller loads the data and passes it in.
- Sender identity comes from `@saas/config`, never a literal.

## Entry points

| Export path   | File       |
| ------------- | ---------- |
| `@saas/email` | `index.ts` |
