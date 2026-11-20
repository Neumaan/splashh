# Glossary — template

The phase-one words every new context starts from. Copy them, then refine each
term inside the boundary that owns it. Do not invent a definition ahead of the
PRD.

| Term        | Meaning                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| Creator     | A user who publishes a page and its blocks. `user` is the database table; there is no `creator` table. |
| Visitor     | An anonymous person viewing a public creator page.                                                     |
| Subscriber  | A visitor who has given an address and confirmed it under the creator's double-opt-in flow.            |
| Page        | One creator-owned page with a slug and a set of blocks.                                                |
| Block       | A typed unit of content on a page. A block is not a page.                                              |
| Slug        | The stable, human-readable segment of a public page address. Reserved words live in config.            |
| Short link  | An `/l/{nanoid}` address that redirects to a destination and records a click.                          |
| Event type  | A named analytics action emitted from the shared catalog.                                              |
| Entitlement | What a plan allows a creator to do; a quota, not an abuse throttle.                                    |

| Template term  | Meaning                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------ |
| Entry point    | A file at the package root listed in `exports`. The only way another workspace may import. |
| Implementation | Anything under `lib/`. Private: unreachable through the package name, by design.           |
| Template       | This package. Copied when a new package is added; never shipped as product code.           |
