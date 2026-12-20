# `@saas/page-renderer` — agent instructions

The shared creator-page renderer for the editor preview and the public host
(D230, ADR 0014).

## What this package owns

The pure rendering of one creator page: the `PageRenderer` props entry
(profile `h1` + visible blocks in an `<ol>`), the per-type `BlockContent`
(including the T06.05 Link visual/title, Highlight, web-only new-tab
indication and linked image anchors, and the T06.07 Video/Music
provider-specific placeholder title and canonical persistent provider link),
the D237 visibility seam v1 (`renderableBlocks`, `visibleBlocks`), the
`RendererLabels` (including `embedTitles` and `opensInNewTab`) /
`MediaPresentation` host seams, and the scoped `spr-`-prefixed stylesheet plus
its entry point. Zod schemas and inferred document types stay in
`@saas/api-contract` (T06.01).

## What it must never do

- No client JavaScript behaviour, no hydration, no fetching, no routing and no
  event emission: markup, layout and scoped styles only (D20, D230).
- No provider iframes or activation controls: video and music render a local
  placeholder and a persistent provider link; activation is the visitor
  host's post-consent concern (D236).
- No user-facing literals: every string arrives through `RendererLabels`,
  including the provider-specific Video/Music titles `embedTitles` and the
  Link new-tab indication `opensInNewTab`, and every media reference (image
  and Link thumbnail) through `MediaPresentation` (D208, D235, D236, D238).
- No re-derived link policy: destination validation, destination kind and
  web-only new-tab rules come from `@saas/api-contract`; the curated icon
  palette comes from `@saas/ui/icons` keyed by `@saas/config/link-visuals`.
  Inert mode never emits `href`, `target` or `rel`.
- No imports from `@saas/db`, `@saas/auth`, `@saas/security` or any other
  server-side package: this package ships in the browser bundle.
- No re-declared contract: document shapes and bounds come from
  `@saas/api-contract` and `@saas/config/limits`, never local copies.
- No build step and no `lib/` exports: `exports` points at root files only.
- Finish without `pnpm verify` from the repository root.
