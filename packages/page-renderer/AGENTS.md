# `@saas/page-renderer` — agent instructions

The shared creator-page renderer for the editor preview and the public host
(D230, ADR 0014).

## What this package owns

The pure rendering of one creator page: the `PageRenderer` props entry
(profile `h1` + visible blocks in an `<ol>`), the fixed T06.13 profile region
(`ProfileContent`: media-seam avatar or initials, redundant-alt-free avatar,
escaped plain-text bio and independent ordered profile links, plus the
editor-only opt-in `profileSelection` control), the per-type `BlockContent`
(including the T06.05 Link visual/title, Highlight, web-only new-tab
indication and linked image anchors, the T06.06 Header, Text, Divider,
Image and Social icons output and the T06.07 Video/Music provider-specific
placeholder title with a canonical persistent provider link), the full D237
visibility seam (`renderableBlocks`, `visibleBlocks`, `nextVisibilityTransition`,
`VisibilityDocument`), the `RendererLabels` (including `embedTitles`,
`opensInNewTab` and `selectProfile`) / `MediaPresentation` host seams, and the
scoped `spr-`-prefixed stylesheet plus its entry point. T07.01 adds the host-extensible block renderer registry (`createBlockRendererRegistry`, `defaultBlockRendererRegistry`, `BlockRendererRegistry`, `isBlockTypeName`), the single-column/desktop-split `layout` seam (`stack`/`split`), the T08.01 theme seam (theme resolution with provenance `resolveThemeAppearance`, `defaultPageTheme`, the generated `themeStylesheet` and `themeVariableNames`), the T08.02 scene seam (the declared `data-spr-scene` phase state with its config-owned Day-window attributes, the optional clock-aware `scenePhase` prop and the two appended phase rules), plus the escaping helpers (`escapeHtmlText`, `escapeCssCustomPropertyValue`) used by React server rendering. The renderer never reads the visitor clock itself: the static markup always declares the fallback phase, so cached HTML stays visitor-independent and the host's scene script (public host) or render instant (editor preview) resolves the phase. Zod schemas and inferred document types stay in `@saas/api-contract` (T06.01).

## What it must never do

- No client JavaScript behaviour, no hydration, no fetching, no routing and no
  event emission: markup, layout and scoped styles only (D20, D230). The
  editor's `profileSelection` control is the sole opt-in interactive element;
  public hosts omit it so public markup stays scriptless, and profile links
  follow `LinkMode` without any script.
- **Profile content stays public-only and accessible.** Display name is the
  unique `h1`, bio is escaped plain text (never markup), the avatar image is
  decorative (`alt=""`, `aria-hidden="true"`) with grapheme-safe initials when
  absent or unresolved so it never repeats adjacent names, and profile links
  are independent of block social lists (D234, D235, D238, T06.13).
- No provider iframes or activation controls: video and music render a local
  placeholder and a persistent provider link; activation is the visitor
  host's post-consent concern (D236).
- No user-facing literals: every string arrives through `RendererLabels`,
  including the provider-specific Video/Music titles `embedTitles`, the Link
  new-tab indication `opensInNewTab` and the editor profile selection name
  `selectProfile`, and every media reference (image, Link thumbnail and
  profile avatar) through `MediaPresentation` (D208, D235, D236, D238, T06.13).
- No re-derived link policy: destination validation, destination kind and
  web-only new-tab rules come from `@saas/api-contract`; the curated icon
  palette comes from `@saas/ui/icons` keyed by `@saas/config/link-visuals`.
  Inert mode never emits `href`, `target` or `rel`.
- No imports from `@saas/db`, `@saas/auth`, `@saas/security` or any other
  server-side package: this package ships in the browser bundle.
- No re-declared contract: document shapes and bounds come from
  `@saas/api-contract` and `@saas/config/limits`, never local copies.
- **Visibility and transitions follow D237 only.** Manual hide wins; the window
  is start-inclusive and end-exclusive; pinned blocks promote stably up to
  `limits.pinnedBlocks`. `nextVisibilityTransition` accepts publish-complete
  blocks or published documents only, ignores hidden blocks and boundaries at
  or before `now`, and never treats Spec 8 publication time or draft state as a
  block schedule boundary. Spec 7 consumes it to bound HTML cache lifetime; the
  renderer implements no cache policy and no visitor-local time-zone logic.
- **Theme input stays allowlisted and value-checked.** `themeStyle` accepts only
  the `themeVariableNames` custom properties and drops unsafe values; never add
  preset palettes, arbitrary CSS properties or theme JSON parsing here until
  T08.01 owns the schema. Hosts may register extra block renderers through the
  supplied `BlockRendererRegistry`, but never bypass renderer-level escaping or
  add client behaviour to this package.
- No build step and no `lib/` exports: `exports` points at root files only.
- Finish without `pnpm verify` from the repository root.
