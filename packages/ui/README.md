# `@saas/ui`

Shared design system: Tailwind v4 tokens, self-hosted fonts, WCAG 2.1 contrast helpers, shared platform theme preference utilities, single Phosphor icon entry, and accessible shadcn/Radix UI primitives, exported as source.

## Status

Active (`"stub": false`). `T05.01` (tokens, fonts, contrast, theme preference) and `T05.02` (M0 primitives, shell/header, and `@saas/ui/icons`) are delivered; `T06.05` adds the curated `curatedLinkIcons` map on `@saas/ui/icons` keyed by `@saas/config/link-visuals` for Link blocks. T06.06 adds the social/contact network glyphs (Instagram, YouTube, TikTok, LinkedIn, X, Facebook, Threads, GitHub, Spotify, Website, Email, Phone, plus the shared Link glyph) to the single `@saas/ui/icons` entry for the editor forms and page renderer. Per `D211`, specialized primitives (`Table`/`Pagination`, `TagInput`, `FileDropzone`, `CSSEditor`, `DatePicker`, `Chart`) arrive with their first consuming feature tickets (`T06.02`, `T06.03`, `T06.11`, `T08.07`, `T12.08`, `T14.06`). `package.json` declares `"sideEffects": false`, so route-level code splitting can drop primitives a route never imports and keep the cold dashboard bundle inside `D223`.

## Boundary

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- No data fetching, no router imports, no session access, no hardcoded user-facing English strings.
- Source-only export, no build step (D8).
- Single icon entry: all icons come from `@saas/ui/icons` (`@phosphor-icons/react`), never direct consumer imports from `@phosphor-icons/react`. The exhaustive `curatedLinkIcons` map gives every `LinkIconKey` from `@saas/config/link-visuals` one Phosphor component, shared by the renderer and editor.
- Reads theme policy from `@saas/config/site` (`site.theme`) and toast duration from `@saas/config/defaults` (`defaults.ui.toastDurationMs`).

## Entry points

| Export path           | File          |
| --------------------- | ------------- |
| `@saas/ui`            | `index.ts`    |
| `@saas/ui/icons`      | `icons.ts`    |
| `@saas/ui/theme`      | `theme.ts`    |
| `@saas/ui/contrast`   | `contrast.ts` |
| `@saas/ui/tokens.css` | `tokens.css`  |
| `@saas/ui/fonts.css`  | `fonts.css`   |

## Config keys

Reads `@saas/config/site` (`site.theme`: `modes`, `defaultMode`, `cookieName`, `cookieDomain`, `cookieMaxAgeDays`) and `@saas/config/defaults` (`defaults.ui.toastDurationMs`). Reads no `process.env` or `import.meta.env` variables.

## Light and dark palette notes

- **Light mode** adopts the warm notebook palette from `docs/canvas/design-system.md` (§§2, 8) and resolves the documented control-border contrast gap by setting `--color-control-border` to `#8A867C` (`>= 3.25:1` across `bg`, `card-quiet`, `surface`, and `card`, replacing the historical `#D9D4C9` `1.4:1` border).
- **Dark mode** (`:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark)` fallback when `:root:not([data-theme="light"])`) uses an intentionally designed warm charcoal/olive-slate notebook scale (`bg` `#141512`, `surface` `#1B1C18`, `card` `#232520`, `ink` `#F4F2EE`, `forest` `#56C288` with `on-forest` `#0E1A14`, `control-border` `#8F8D82`) verified at `>= 4.5:1` for text pairs and `>= 3.0:1` for control/warning borders.
- `subscribeThemeSync` in `@saas/ui/theme` listens to `prefers-color-scheme`, `visibilitychange`, `focus`, `popstate`, `pageshow`, and `cookieStore` `change` events (when supported) so sibling-tab cookie updates synchronize immediately as well as on focus/navigation.
- **Print tokens** (`--color-print-bg: #FFFFFF`, `--color-print-ink: #000000`) are fixed black-on-white values shared by print surfaces in both themes; they stay outside the light/dark palette gates by design.
- **Open delivery blockers:** `O-S5-01` (owner visual review of dark tokens and derived states) and `O-S5-04` (Spec 15 storage inventory/disclosure classification for the shared theme preference cookie) remain open until inspected and signed off before release.
