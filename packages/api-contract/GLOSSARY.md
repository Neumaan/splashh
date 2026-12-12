# Glossary — `@saas/api-contract`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term               | Meaning here                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| **Contract**       | The single typed route surface; `@orpc/contract` procedures with strict Zod input and output.                     |
| **AppClient**      | The structural client shape the browser imports; no transport dependency in this package.                         |
| **Error code**     | One closed union shared with `@saas/errors`; each transport carries the same code (D132).                         |
| **Error envelope** | The declared failure shape `{ error: { code, message, requestId, details? } }` carried by both transports (D132). |
| **Route**          | A contract entry: method, path, request schema, response schemas.                                                 |
| **Schema**         | A Zod schema. It is the runtime check and the source of the TypeScript type.                                      |

## Boundaries

- Imported by `apps/api`, `apps/web` and `apps/marketing`; the only channel types cross the API boundary through.
- No database imports, no server-only code — the SPA bundles this package.
- No build step (D8).
