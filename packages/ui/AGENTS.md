# Working in `@saas/ui`

## What this package owns

The shared Tailwind v4 design tokens (including fixed black-on-white print tokens), self-hosted variable font entry (`Bricolage Grotesque` and `DM Sans`), WCAG 2.1 contrast helpers, platform theme preference cookie/prepaint/sync utilities (D206, ADR 0013), the single `@saas/ui/icons` Phosphor icon entry with the `curatedLinkIcons` visual map keyed by `@saas/config/link-visuals` (D235, T06.05), and accessible shadcn/Radix UI primitives exported as source.

## What it must never do

- **Components take props, not data.** No fetching, no route params, no router dependencies, no hooks into app state.
- **No hardcoded user-facing copy.** All labels, button text, aria-labels, close labels, empty/copied text, and theme option labels come from caller props.
- **Tokens, not literals.** Colour, spacing, radius, shadow, and duration come from the Tailwind theme (`tokens.css`); a hex code in a component TSX file is a defect. Print output uses the fixed `--color-print-bg` and `--color-print-ink` tokens.
- **Policy from config, not literals.** Theme cookie name, parent domain, lifetime, modes, and toast durations come from `@saas/config/site` and `@saas/config/defaults`, never hardcoded strings or numbers.
- **Accessibility is not optional.** Every interactive primitive keeps its focus states (`focus-visible:outline-focus-ring`), 44px minimum targets (`min-h-target`), labels, contrast (`>= 4.5:1` text, `>= 3.0:1` UI borders), reduced motion, forced colors, and keyboard behaviour.
- **One icon family through one entry.** Phosphor only, imported via `@saas/ui/icons` (`../icons` inside `lib/*`). Never import `@phosphor-icons/react` directly from consumers or component internals. `curatedLinkIcons` in `icons.ts` maps every `LinkIconKey` from `@saas/config/link-visuals` exhaustively; adding a key without a mapped icon is a type error.
- **No build step.** Consumers import source; keep it tree-shakeable and side-effect free (aside from explicit CSS imports).
