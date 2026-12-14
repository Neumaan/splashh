# Working in `@saas/ui`

## What this package owns

The shared Tailwind v4 design tokens, self-hosted variable font entry (`Bricolage Grotesque` and `DM Sans`), WCAG 2.1 contrast helpers, platform theme preference cookie/prepaint/sync utilities (D206, ADR 0013), and shadcn/ui primitives, exported as source.

## What it must never do

- **Components take props, not data.** No fetching, no route params, no hooks into app state.
- **Tokens, not literals.** Colour, spacing and radius come from the Tailwind theme (`tokens.css`); a hex code in a component is a defect.
- **Policy from config, not literals.** Theme cookie name, parent domain, lifetime, and modes come from `@saas/config/site`, never hardcoded strings.
- **Accessibility is not optional.** Every interactive primitive keeps its focus states, labels, contrast (`>= 4.5:1` text, `>= 3.0:1` UI borders), reduced motion, forced colors, and keyboard behaviour.
- **One icon family.** Phosphor only.
- **No build step.** Consumers import source; keep it tree-shakeable and side-effect free (aside from explicit CSS imports).
