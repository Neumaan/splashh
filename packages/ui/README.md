# `@saas/ui`

Shared design system: Tailwind v4 tokens, self-hosted fonts, WCAG 2.1 contrast helpers, shared platform theme preference utilities, and shadcn/ui primitives, exported as source.

## Status

Partial (`T05.01` delivered: design tokens, fonts, theme cookie/prepaint/sync utilities, contrast gate). `"stub": true` remains until `T05.02` delivers the component primitives and `@saas/ui` root exports.

## Boundary

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- No data fetching, no router, no session access.
- Source-only export, no build step (D8).
- Icons come from Phosphor (`@phosphor-icons/react`), not a second icon set.
- Reads theme policy from `@saas/config/site` (`site.theme`), never hardcodes cookie names, domains, or lifetimes.

## Entry points

| Export path           | File         |
| --------------------- | ------------ |
| `@saas/ui`            | `index.ts`   |
| `@saas/ui/theme`      | `theme.ts`   |
| `@saas/ui/contrast`   | `contrast.ts`|
| `@saas/ui/tokens.css` | `tokens.css` |
| `@saas/ui/fonts.css`  | `fonts.css`  |

## Config keys

Reads `@saas/config/site` (`site.theme`: `modes`, `defaultMode`, `cookieName`, `cookieDomain`, `cookieMaxAgeDays`). Reads no `process.env` or `import.meta.env` variables.

## Light and dark palette notes

- **Light mode** adopts the warm notebook palette from `docs/canvas/design-system.md` (§§2, 8) and resolves the documented control-border contrast gap by setting `--color-control-border` to `#8A867C` (`>= 3.25:1` across `bg`, `card-quiet`, `surface`, and `card`, replacing the historical `#D9D4C9` `1.4:1` border).
- **Dark mode** (`:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark)` fallback when `:root:not([data-theme="light"])`) uses an intentionally designed warm charcoal/olive-slate notebook scale (`bg` `#141512`, `surface` `#1B1C18`, `card` `#232520`, `ink` `#F4F2EE`, `forest` `#56C288` with `on-forest` `#0E1A14`, `control-border` `#8F8D82`) verified at `>= 4.5:1` for text pairs and `>= 3.0:1` for control/warning borders.
- **Open delivery blockers:** `O-S5-01` (owner visual review of dark tokens and derived states) and `O-S5-04` (Spec 15 storage inventory/disclosure classification for the shared theme preference cookie) remain open until inspected and signed off before release.
