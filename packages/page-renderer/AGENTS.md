# `@saas/page-renderer` — agent instructions

The shared creator-page renderer for the editor preview and the public host
(D230, ADR 0014).

## What this package owns

The pure rendering of one creator page: the `PageRenderer` props entry
(profile `h1` + visible blocks in an `<ol>`), the per-type `BlockContent`
including the T06.06 Header, Text, Divider, Image and Social icons output,
the D237 visibility seam v1 (`renderableBlocks`, `visibleBlocks`), the
`RendererLabels` / `MediaPresentation` host seams, and the scoped
`spr-`-prefixed stylesheet plus its entry point. Zod schemas and inferred
document types stay in `@saas/api-contract` (T06.01).

## What it must never do

- No client JavaScript behaviour, no hydration, no fetching, no routing and no
  event emission: markup, layout and scoped styles only (D20, D230).
- No provider iframes or activation controls: video and music render a local
  placeholder and a persistent provider link; activation is the visitor
  host's post-consent concern (D236).
- No user-facing literals: every string arrives through `RendererLabels`, and
  every media reference through `MediaPresentation` (D208, D238).
- No imports from `@saas/db`, `@saas/auth`, `@saas/security` or any other
  server-side package: this package ships in the browser bundle.
- No re-declared contract: document shapes and bounds come from
  `@saas/api-contract` and `@saas/config/limits`, never local copies.
- No build step and no `lib/` exports: `exports` points at root files only.
- Finish without `pnpm verify` from the repository root.
