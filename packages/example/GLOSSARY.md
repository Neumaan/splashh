# Glossary — `@saas/example`

| Term           | Meaning                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------ |
| Entry point    | A file at the package root listed in `exports`. The only way another workspace may import. |
| Implementation | Anything under `lib/`. Private: unreachable through the package name, by design.           |
| Template       | This package. Copied when a new package is added; never shipped as product code.           |
