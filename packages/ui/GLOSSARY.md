# Glossary — `@saas/ui`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term          | Meaning here                                                                             |
| ------------- | ---------------------------------------------------------------------------------------- |
| **Primitive** | A shadcn/ui component copied into this package and themed locally.                       |
| **Component** | A composed piece exported to consumers; no app-specific data inside.                     |
| **Token**     | A Tailwind theme variable. Colour, spacing and radius come from here, not from literals. |

## Boundaries

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- Source-only export, no build step (D8).
- No data fetching, no router, no session access.
