# Glossary — `@saas/ui`

Terms as they are used inside this package. The root `GLOSSARY-MAP.md` explains why each context keeps its own.

## Terms

| Term                  | Meaning here                                                                                                                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Primitive**         | An accessible Radix/Tailwind UI building block in `packages/ui/lib/*` exported at package root (`@saas/ui`).                                                                                                     |
| **Component**         | A composed piece (`SidebarShell`, `PageHeader`, `FormField`, `ThemeSelector`) exported to consumers; purely prop-driven with zero app state.                                                                     |
| **Icon entry**        | `@saas/ui/icons` (`icons.ts`), the single curated Phosphor re-export and `UiIcon` wrapper used by all apps and UI internals, including the twelve social/contact glyphs shared by T06.06 forms and the renderer. |
| **Curated link icon** | `curatedLinkIcons`, the exhaustive `Record<LinkIconKey, Icon>` on the icon entry mapping the config-owned Link visual keys to Phosphor components (D235, T06.05).                                                |
| **Token**             | A Tailwind v4 `@theme` CSS variable in `tokens.css`. Colour, spacing, radius, shadow, z-index, and duration come from here, not from literals.                                                                   |
| **Theme preference**  | The user's explicit `"system"`, `"light"`, or `"dark"` choice stored in the parent-domain non-auth cookie (`site.theme.cookieName`, ADR 0013).                                                                   |
| **Resolved mode**     | The concrete `"light"` or `"dark"` color mode applied to `document.documentElement` via `data-theme` and `color-scheme` before first paint.                                                                      |
| **Control border**    | `--color-control-border`, the WCAG `>= 3.0:1` border token for inputs, pills, and secondary buttons (`#8A867C` light, `#8F8D82` dark).                                                                           |
| **Dark notebook**     | The intentional warm charcoal/olive-slate dark token palette (`#141512` canvas, `#1B1C18` surface, `#232520` card), pending `O-S5-01` sign-off.                                                                  |
| **Print tokens**      | Fixed `--color-print-bg` (`#FFFFFF`) and `--color-print-ink` (`#000000`) tokens for black-on-white printed output in both themes.                                                                                |

## Boundaries

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- Source-only export, no build step (D8).
- No data fetching, no router, no session access, no hardcoded UI strings.
- Platform theme preference never overrides creator public page themes (D206, D218).
