# Glossary — `@saas/page-renderer`

The phase-one words refined inside this package's boundary. Shared terms keep
the root meaning; renderer-specific terms are defined here.

| Term                | Meaning                                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creator             | A user who publishes a page and its blocks. `user` is the database table; there is no `creator` table.                                                                                                                                    |
| Visitor             | An anonymous person viewing a public creator page.                                                                                                                                                                                        |
| Page                | One creator-owned page with a slug and a set of blocks.                                                                                                                                                                                   |
| Block               | A typed unit of content on a page; one of the eight M1 types from D229.                                                                                                                                                                   |
| Renderable document | The strict v1 draft or v1 publish document from `@saas/api-contract`, as accepted by `PageRenderer`.                                                                                                                                      |
| Renderable block    | A block whose data is publish-complete: drafts missing required values are filtered out by `renderableBlocks` (preview renders validated content only).                                                                                   |
| Visible block       | A renderable block that passes the D237 filter at the chosen instant: not manually hidden, inside its schedule window (start inclusive, end exclusive).                                                                                   |
| Pinned block        | A visible block promoted to the front of the render, up to `limits.pinnedBlocks` of them, stably in saved order (D237).                                                                                                                   |
| Link mode           | `"inert"` renders anchors without `href` (editor preview, no navigation); `"enabled"` renders real anchors (public host).                                                                                                                 |
| Width mode          | The requested rendering viewport: `fluid` (host container), `phone` or `desktop` (fixed frames) — equal data, time and viewport produce equal markup.                                                                                     |
| Renderer labels     | Host-supplied catalog strings (`RendererLabels`): social-network labels, video and music fallback labels, provider-specific embed titles `embedTitles` and the accessible Link new-tab indication `opensInNewTab`; no literals live here. |
| Media presentation  | The host seam (`MediaPresentation`) that turns an image or Link thumbnail `assetId` into a src/srcSet; `undefined` renders the local placeholder.                                                                                         |
| Curated link icon   | One curated Phosphor visual keyed by `@saas/config/link-visuals` and mapped in `@saas/ui/icons` (`curatedLinkIcons`); rendered decorative (`aria-hidden`) beside the visible Link title (D235).                                           |
| Link thumbnail      | A ready uploaded image `thumbnailAssetId` on a Link block, resolved through `MediaPresentation.imageSource` and exclusive with the curated icon (D235).                                                                                   |
| Linked image        | An Image block carrying a shared destination; it renders inside an anchor whose `href` follows `LinkMode` so inert preview cannot navigate (D235).                                                                                        |
| Provider link       | The persistent canonical anchor to the parsed provider share URL rendered beside a video or music placeholder; never an iframe, never activated here, and without `href` in inert mode (D236, T06.07).                                    |

| Template term  | Meaning                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Entry point    | A file at the package root listed in `exports` (`index.ts`, `styles.css`). The only import surface. |
| Implementation | Anything under `lib/`. Private: unreachable through the package name, by design.                    |
