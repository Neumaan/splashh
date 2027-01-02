# `@saas/page-renderer`

The shared creator-page renderer (D230, ADR 0014): one source-only React
package renders both the authenticated editor's sandboxed preview and the
public host's server render, so equal data, time and viewport produce equal
markup.

## Status

Implemented for T06.04, the T06.05 Link slice, the T06.06 content/social
slice, the T06.07 Video/Music presentation slice, the T06.10 D237
visibility rules, the T06.13 fixed profile region, the T07.01 public-host
layout/registry/escaping seams and the T08.01 theme seam (`stub: false`): the
`PageRenderer` props entry (including `layout="stack"|"split"`, the
document-carried theme and a host `registry`), the T08.01 theme resolution
(`resolveThemeAppearance` with per-property provenance through theme → type
defaults → section → block, `defaultPageTheme`, the validated-value
`themeStylesheet` with visitor-system dark media queries and per-block override
rules), the T08.02 scene seam (the page-level `data-spr-scene` phase state with
the declared Day window data attributes, the `scenePhase` render option a
clock-aware host like the editor preview may pass, and the two phase rules
`themeStylesheet` appends after every other rule so the Day/Night backdrop
overrides only the backdrop, never the palette), the fixed
`ProfileContent` (display name `h1`,
media-seam avatar or initials, escaped plain-text bio and independent ordered
profile links), the per-type `BlockContent` (Link blocks with a curated
Phosphor icon or ready thumbnail, Highlight, accessible web-only Open in new
tab, linked images and inline links; Header with placement alignment;
structured Text with nested lists; Divider; Image crop/focal point, caption,
optional link and meaningful/decorative alt; Social icons with network glyphs
and accessible labels), the visibility and next-transition handoff with its T08.06 section extensions (joint ancestor-and-child visibility, the shared top-level pin budget, section-aware transitions), the section container markup with stable id anchors, the optional in-flow navigation and the T08.04 layout kinds (grid/cards column tracks fitted to the actual container through config-derived `minmax` minimums, the single-child banner, and the script-free CSS scroll-snap carousel with named keyboard-operable Previous/Next and position information)
(`renderableBlocks`, `visibleBlocks`, `nextVisibilityTransition`) and the
scoped stylesheet.

## Entry points

| Export path                      | File         |
| -------------------------------- | ------------ |
| `@saas/page-renderer`            | `index.ts`   |
| `@saas/page-renderer/styles.css` | `styles.css` |

## Config keys

None from the environment. The renderer reads product limits from
`@saas/config/limits` (`limits.pinnedBlocks` caps the visible pinned blocks
that lead the render, D237) and reads no `process.env` or
`import.meta.env` variables.

## Boundary

- Source-only, no build step (D8). Hosts import `@saas/page-renderer` (typed
  props entry) and `@saas/page-renderer/styles.css` (scoped stylesheet), and
  load `@saas/ui/tokens.css` first — every style value reads a shared token
  variable, and the `spr-` class prefix scopes the page inside any host.
- Pure markup: no fetching, routing, events or hydration (D230). React is a
  peer dependency only.
- Types and Zod schemas come from `@saas/api-contract`; this package never
  re-declares the document contract.
- Hosts supply every user-facing string through `RendererLabels` (D208); the
  package carries no English literals, and hosts supply media resolution
  through `MediaPresentation` (D238) — the renderer never resolves asset ids
  itself.

## Renderer rules

- The profile display name is the `h1` and a Header block is an `h2` (D234);
  a draft without a display name renders no `h1` because preview renders
  validated content only. Header alignment comes from `placement.alignment`
  (`spr-align-left|center|right`).
- The fixed profile renders `ProfileContent` before the block list: an
  optional avatar resolved through `MediaPresentation.imageSource` (or
  grapheme-safe uppercase initials when absent or unresolved) marked
  `aria-hidden="true"` with `alt=""` so it never repeats the adjacent display
  name (D238); the bio as an escaped plain-text `<p>` with no markup; and the
  independent ordered profile link list with network glyphs, host labels and
  the same inert/enabled `LinkMode` as every other link. A profile-only
  document renders zero blocks as an empty `<ol class="spr-blocks">`.
- Editor-only profile selection is opt-in through
  `PageRendererProps.profileSelection` (`{ label, onSelect }`) and
  `RendererLabels.selectProfile`: an overlaid `<button>` with that accessible
  name and `min-height` target for pointer or keyboard selection. Public hosts
  omit both, so public markup stays scriptless and non-interactive.
- Structured Text renders bold/italic runs, inline links and lists up to the
  contract's three levels; Divider renders a base `<hr class="spr-divider">`.
- `links="inert"` renders anchors without `href` (the editor preview);
  `links="enabled"` renders real anchors (the public host, Spec 7).
- A Link block renders its decorative visual `aria-hidden` — either the curated
  Phosphor icon mapped by `@saas/ui/icons` or a ready thumbnail resolved
  through `MediaPresentation.imageSource` (with a local fallback when
  unresolved) — beside the visible link title. Highlight adds
  `spr-link-highlight`; Open in new tab adds `target="_blank"` and
  `rel="noopener noreferrer"` only when enabled and the destination is a web
  URL, and appends the visually hidden `RendererLabels.opensInNewTab` text
  (D235). Inert mode omits `href`, `target` and `rel`.
- An Image block with a destination wraps the image in a linked anchor using
  the same `LinkMode` rule, so preview cannot navigate; inline text links
  follow the same inert/enabled switch. Image placements resolve their asset
  through `MediaPresentation`, apply the per-placement crop class and
  focal-point `object-position`, and render decorative images with `alt=""`
  (D238).
- Social icons render each network's `@saas/ui/icons` glyph with the
  host-supplied label as both accessible name and visible label; email and
  phone entries are ordinary public links (D235).
- Video and music parse their share URL through `parseProviderShareUrl` and
  render a group with an accessible provider-specific title from
  `RendererLabels.embedTitles` (falling back to the kind label), a local
  placeholder and the canonical persistent provider link (without `href` in
  inert mode); never a provider iframe, script or activation (D20, D236).
- `renderableBlocks` keeps publish-complete blocks only for preview, and
  `visibleBlocks` applies D237 at the chosen instant: manual hide wins, the
  window is start-inclusive and end-exclusive, expired blocks remain in the
  document for editing but do not render, then the first `limits.pinnedBlocks`
  visible pinned blocks are promoted stably to the front and the tail keeps its
  saved order.
- `nextVisibilityTransition` is the D237 Spec 7 cache handoff: given published
  blocks or a published document (`VisibilityDocument`) and `now`, it returns
  the earliest strictly future `startsAt`/`endsAt` boundary as a canonical UTC
  ISO instant, or `null` when none remains. Manually hidden blocks and
  boundaries at or before `now` are ignored; Spec 8 publication time and draft
  edits are never block schedule boundaries. Spec 7 bounds public HTML cache
  lifetime by this transition; the deployed Cloudflare route measurement stays
  with Spec 7.
- `layout` defaults to `stack` (single column); the public host requests
  `layout="split"` for the canvas-guided desktop split that collapses back to
  one column below the stylesheet breakpoint. Equal data, time, viewport and
  props produce equal markup.
- `registry` is the block-renderer registry extension point (T07.01): the
  default registry maps the eight M1 types; hosts can clone/extend it with
  `createBlockRendererRegistry` and `BlockRendererRegistry.register`, so Specs
  8/10/11/12 register new block renderers without changing the page shell.
  Unknown types fail closed (no markup) rather than crashing.
- The T08.04 layout kinds key on the `data-spr-layout` attribute T08.06 emits
  (plus `data-spr-columns` for grid/cards). Grid and cards render
  `repeat(auto-fill, minmax(minimum, 1fr))` tracks from
  `@saas/config/sections` (`sectionColumnMinimumPx`, `sectionColumnGapPx`), so
  the columns fit the actual container: three minimum tracks at the default
  gap need 624 px, a 560 px container fits two, and narrower containers shrink
  to one. The pure `fitSectionColumns`/`sectionColumnsWidth` helpers export
  the same arithmetic for hosts and tests. The banner renders its single
  child full-width. The carousel is CSS scroll-snap only — a named region,
  keyboard-focusable scroll track, visible named Previous/Next anchors and
  per-slide position information from `RendererLabels` — with no JavaScript,
  no autoplay, no focus trap and no required dragging.
- `theme` is an allowlisted CSS-variable seam only (`themeVariableNames` passed
  through `themeStyle`); T08.01 owns the theme JSON schema/presets. Existing
  `@saas/ui` tokens remain the fallback and dangerous values are dropped.
- `escapeHtmlText` and `escapeCssCustomPropertyValue` are the shared escaping
  helpers behind React text/style sinks; never render creator text as raw HTML
  or interpolate unvalidated CSS values.

## T08.05 block styling and flat look

The tape decoration paints behind block content (`z-index: -1`) so decorations never obscure content or controls; the flat look is the three decoration opt-ins off; per-block override rules carry the per-target styling controls through `data-spr-block-id`; entrance classes respect `prefers-reduced-motion` and content never depends on them executing.

Section containers share the current theme, scene and uploaded-font renderer. Visible child blocks participate in stylesheet generation so per-block appearance rules apply inside sections.

Enabled Link/Image anchors and carousel controls explicitly use zero tabindex to preserve native DOM-order keyboard access on Windows WebKit; inert preview anchors remain outside navigation.
