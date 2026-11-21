# Working in `@saas/ui`

## What this package owns

The shared shadcn/ui primitives and Tailwind design tokens, exported as source.

## What it must never do

- **Components take props, not data.** No fetching, no route params, no hooks into app state.
- **Tokens, not literals.** Colour, spacing and radius come from the Tailwind theme; a hex code in a component is a defect.
- **Accessibility is not optional.** Every interactive primitive keeps its focus states, labels and keyboard behaviour.
- **One icon family.** Phosphor only.
- **No build step.** Consumers import source; keep it tree-shakeable and side-effect free.
