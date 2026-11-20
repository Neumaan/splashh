# Glossary — `@saas/errors`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term               | Meaning here                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **AppError**       | The one error shape the API throws: a closed code, a status derived from it, and a developer-facing message.                                     |
| **ErrorCode**      | The closed union of machine-readable failures. The UI localises by code; the server's English message is not user copy.                          |
| **Error envelope** | `{ error: { code, message, requestId, details? } }`. `requestId` is always present; `details` never carries driver text.                         |
| **Error registry** | The single table in `packages/errors/lib/codes.ts` mapping each code to its HTTP status, meaning and retryability. Add a code by adding one row. |
| **assertFound**    | Throws the 404 variant when a query returns nothing, instead of returning `undefined` upward.                                                    |
| **sqlState**       | A Postgres SQLSTATE mapped to a status; `57P01`, `40001` and `40P01` are retried once.                                                           |
| **Safe fetch**     | The outbound-call wrapper built on `ky`: 8-second timeout, two retries, `GET` only.                                                              |

## Boundaries

- A leaf package: it imports nothing else from the workspace.
- Shared by `apps/api`, `apps/web` and `apps/marketing`, so nothing Node-only leaks in.
- A client never sees a database message, a stack or a provider's raw error. `sanitizeDatabaseError` is the only translation point.
