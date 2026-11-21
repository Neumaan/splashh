# `@saas/example` — agent instructions

This is a template, not a product package. If you are editing it because you are creating a new package, copy the directory and rename it; do not grow this one.

## What this package owns

Nothing in production. It owns the shape a new package copies: a root `index.ts`, a private `lib/`, private `tests/` and three doc files.

## What it must never do

- Grow product code. A real package is a copy with a new name, not an edit to this one.
- Point an `exports` key at `lib/`; a package exposes root files only (D39, D43).
- Add a build step. No `tsup`, no `dist/`.
- Read configuration. A package that needs config imports `@saas/config` explicitly, which makes the dependency visible in `package.json`.
- Finish without `pnpm verify` from the repository root.
