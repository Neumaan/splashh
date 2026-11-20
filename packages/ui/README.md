# `@saas/ui`

Shared design system: shadcn/ui primitives and Tailwind v4 tokens, exported as TypeScript source.

## Status

Scaffold. `index.ts` is an empty placeholder; no components or theme yet.

## Boundary

- Consumed by `apps/web` and `apps/marketing`; imports nothing app-specific.
- No data fetching, no router, no session access.
- Source-only export, no build step (D8).
- Icons come from Phosphor (`@phosphor-icons/react`), not a second icon set.

## Entry points

| Export path | File       |
| ----------- | ---------- |
| `@saas/ui`  | `index.ts` |
