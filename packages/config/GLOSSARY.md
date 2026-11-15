# Glossary — `@saas/config`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term      | Meaning here                                                              |
| --------- | ------------------------------------------------------------------------- |
| **Site**  | Name, branding, domain and social links. One object, imported everywhere. |
| **Plan**  | A subscription tier with its Dodo product id and quotas.                  |
| **Route** | A path or URL builder shared by marketing, web and the API.               |
| **Limit** | A rate-limit quota per route and role.                                    |

## Status

`index.ts` is an empty placeholder. The field list arrives with the PRD — nothing is invented here in advance.

## Boundaries

- A leaf package: it imports nothing else from the workspace.
- No Node-only APIs. The Workers build reads it too.
- No build step (D8); consumers import the source.
