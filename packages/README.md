# Packages

Each package here is a **deep module**: a lot of behaviour behind a small interface. The public surface is its **entry points** — the files at the package root — and everything in its subfolders is private.

```
packages/<name>/
  index.ts        ← entry point (public). Import `@saas/<name>` and land here.
  client.ts       ← another entry point. A package may expose several.
  lib/            ← implementation: hidden from outside, free to import each other.
  tests/          ← co-located tests and fixtures (a subfolder, so private).
  package.json
  tsconfig.json
```

`packages/example` is the permanent copy-me template: copy the whole directory when adding a package. It is not deleted once real packages exist — the template test copies it to prove that a rename produces a working package and that a deep import still fails.

## Two layers, not one

`package.json` `exports` is the first layer. Every package exposes only its root entry points, so `import "@saas/db/lib/schema/auth"` fails in Node (`ERR_PACKAGE_PATH_NOT_EXPORTED`) and TypeScript (`TS2307`) before any linter runs. Export targets must stay root files; never point `exports` at `lib/`.

`.dependency-cruiser.cjs` is the second layer. It still catches relative paths such as `../../packages/db/lib/schema/auth`, which cannot be blocked by a package `exports` map.

## The four rules

`.dependency-cruiser.cjs` enforces all four at `error`:

1. **Entry-point boundary** — code outside a package may import only that package's entry points (its root files), never anything in its subfolders. That includes app code and other packages.
2. **Intra-package freedom** — a package's own files import each other freely, at any depth.
3. **Tests through the entry points** — `tests/` may import any package's entry points and its own `tests/` fixtures, but never any package's internals, not even its own.
4. **No cycles** — no dependency cycles anywhere.

## Entry points, not barrels

The public surface is _every root file_, so expose several small entry points (`index.ts`, `client.ts`, `server.ts`) instead of funnelling everything through one giant `index.ts`. A barrel that re-exports a whole subtree is discouraged: it hides which parts are actually public and defeats the point of the boundary.

Adding an entry point is just adding a root file. Adding implementation is just adding a file under `lib/`. Neither needs a config change — the rules are decided by depth, not by folder names.

## Run the check

```bash
pnpm lint:boundaries      # depcruise --validate .dependency-cruiser.cjs apps packages
```

It also runs inside `pnpm verify` and in the pre-commit hook.
