# `@saas/example` — agent instructions

This is a template, not a product package. If you are editing it because you are creating a new package, copy the directory and rename it; do not grow this one.

- Keep the public surface at `index.ts`. Implementation goes in `lib/`, tests in `tests/`.
- Never point an `exports` key at `lib/`; a package exposes root files only (D39, D43).
- No build step. No `tsup`, no `dist/`.
- Run `pnpm verify` from the repository root before finishing.
