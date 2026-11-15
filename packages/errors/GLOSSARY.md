# Glossary — `@saas/errors`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term            | Meaning here                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------- |
| **AppError**    | The one error shape the API throws: code, HTTP status, safe message, optional cause.          |
| **assertFound** | Throws the 404 variant when a query returns nothing, instead of returning `undefined` upward. |
| **sqlState**    | A Postgres SQLSTATE mapped to an HTTP status; `57P01` is retried once.                        |
| **Safe fetch**  | The outbound-call wrapper built on `ky` with timeout, size cap and no retries by default.     |

## Boundaries

- A leaf package: it imports nothing else from the workspace.
- Shared by `apps/api`, `apps/web` and `apps/marketing`, so nothing Node-only leaks in.
