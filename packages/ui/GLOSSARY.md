# Glossary — `@saas/ui`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                 | Meaning here                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Primitive**        | A shadcn/ui component copied into this package and themed locally.                                                                                |
| **Component**        | A composed piece exported to consumers; no app-specific data inside.                                                                              |
| **Token**            | A Tailwind v4 `@theme` CSS variable in `tokens.css`. Colour, spacing, radius, shadow, z-index, and duration come from here, not from literals.    |
| **Theme preference** | The user's explicit `"system"`, `"light"`, or `"dark"` choice stored in the parent-domain non-auth cookie (`site.theme.cookieName`, ADR 0013).     |
| **Resolved mode**    | The concrete `"light"` or `"dark"` color mode applied to `document.documentElement` via `data-theme` and `color-scheme` before first paint.       |
| **Control border**   | `--color-control-border`, the WCAG `>= 3.0:1` border token for inputs, pills, and secondary buttons (`#8A867C` light, `#8F8D82` dark).            |
| **Dark notebook**    | The intentional warm charcoal/olive-slate dark token palette (`#141512` canvas, `#1B1C18` surface, `#232520` card), pending `O-S5-01` sign-off.   |

## Boundaries

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- Source-only export, no build step (D8).
- No data fetching, no router, no session access.
- Platform theme preference never overrides creator public page themes (D206, D218).
