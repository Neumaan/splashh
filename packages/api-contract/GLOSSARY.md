# Glossary — `@saas/api-contract`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term         | Meaning here                                                                 |
| ------------ | ---------------------------------------------------------------------------- |
| **Contract** | The single oRPC object that both the API and its clients import.             |
| **Route**    | A contract entry: method, path, request schema, response schemas.            |
| **Schema**   | A Zod schema. It is the runtime check and the source of the TypeScript type. |

## Boundaries

- Imported by `apps/api`, `apps/web` and `apps/marketing`; the only channel types cross the API boundary through.
- No database imports, no server-only code — the SPA bundles this package.
- No build step (D8).
