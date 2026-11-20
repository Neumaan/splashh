# `@saas/example`

The committed template for a new package. Copy it, rename it, keep the shape: `index.ts` is the only public surface, `lib/` is private implementation, `tests/` is private tests. It exists so "add a package" has one right answer and `pnpm verify` has something to enforce.

## Entry points

| Export path     | File       |
| --------------- | ---------- |
| `@saas/example` | `index.ts` |

## Config keys

None. The template must not read configuration — a package that needs config imports `@saas/config` explicitly, which makes the dependency visible in `package.json`.

## Boundary

No build step. `exports` points at TypeScript source and the Vite-based apps compile it directly (D8). A subpath such as `@saas/example/lib/impl` fails in Node and TypeScript before a linter runs (D43), which is the point.
