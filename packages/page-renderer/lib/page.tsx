import type { BlockPublish, BlockType, PageTheme } from "@saas/api-contract";

import { BlockContent } from "./blocks.tsx";
import { ProfileContent } from "./profile.tsx";
import type {
  BlockRendererRegistry,
  LinkMode,
  MediaPresentation,
  PageRendererProps,
  RendererLabels,
} from "./props.ts";
import {
  defaultPageTheme,
  resolveThemeAppearance,
  themeStylesheet,
} from "./theme.ts";
import { renderableBlocks, visibleBlocks } from "./visibility.ts";

/**
 * The shared creator-page renderer (D230, ADR 0014): the profile `h1` and
 * the visible blocks in an `<ol>`, as pure markup scoped by `styles.css`.
 * The same component serves the editor's sandboxed preview and the public
 * host's server render; equal data, time and viewport produce equal markup.
 *
 * The public host passes `layout="split"` for the canvas desktop split;
 * narrow viewports keep the single column. The page theme (T08.01) arrives
 * inside the document: the renderer resolves it, emits the scoped
 * CSS-variable stylesheet and marks each block with its resolved appearance
 * classes, falling back to the default preset when the document carries no
 * theme.
 */

const ALIGNMENTS = {
  left: "spr-align-left",
  center: "spr-align-center",
  right: "spr-align-right",
} as const;

function alignmentClassOf(alignment: "left" | "center" | "right" | undefined) {
  return ALIGNMENTS[alignment ?? "left"];
}

const PAGE_ALIGNMENT_CLASSES = {
  start: "spr-content-start",
  center: "spr-content-center",
  end: "spr-content-end",
} as const;

const SHADOW_CLASSES = {
  none: "",
  soft: "spr-shadow-soft",
  lifted: "spr-shadow-lifted",
} as const;

const ENTRANCE_CLASSES = {
  none: "",
  fade: "spr-entrance-fade",
  rise: "spr-entrance-rise",
} as const;

function blockHasThemeOverride(
  theme: PageTheme | undefined,
  blockType: BlockType,
  blockId: string,
): boolean {
  if (theme === undefined) {
    return false;
  }
  return (
    theme.typeDefaults?.[blockType] !== undefined ||
    theme.overrides?.blocks?.[blockId] !== undefined
  );
}

/**
 * Renders the document at `now`: the public display name as the `h1` (D234),
 * then the renderable, visible blocks. A draft without a display name renders
 * no `h1`: preview renders validated content only.
 */
export function PageRenderer({
  document: pageDocument,
  now,
  width = "fluid",
  links = "inert",
  media,
  labels,
  profileSelection,
  layout = "stack",
  registry,
}: PageRendererProps) {
  const blocks = visibleBlocks(renderableBlocks(pageDocument.blocks), now);
  const theme = pageDocument.theme ?? defaultPageTheme();
  const baseVariant = theme.mode === "fixed-dark" ? "dark" : "light";
  const pageAppearance = resolveThemeAppearance(theme, baseVariant);
  const controls = pageAppearance.values.controls;
  const pageClass = pageClassNames(
    width,
    layout,
    controls,
    pageAppearance.values.surface,
  );
  return (
    <article className={pageClass} data-spr-mode={theme.mode}>
      <style>
        {themeStylesheet({
          theme,
          media,
          blocks: blocks.map((block) => ({ id: block.id, type: block.type })),
        })}
      </style>
      <ProfileContent
        profile={pageDocument.profile}
        links={links}
        media={media}
        labels={labels}
        selection={profileSelection}
      />
      <ol className="spr-blocks">
        {blocks.map((block) => (
          <ThemeAwareBlock
            key={block.id}
            block={block}
            theme={theme}
            baseVariant={baseVariant}
            links={links}
            media={media}
            labels={labels}
            registry={registry}
          />
        ))}
      </ol>
    </article>
  );
}

function pageClassNames(
  width: "fluid" | "phone" | "desktop",
  layout: "stack" | "split",
  controls: ReturnType<typeof resolveThemeAppearance>["values"]["controls"],
  surface: ReturnType<typeof resolveThemeAppearance>["values"]["surface"],
): string {
  return [
    "spr-page",
    `spr-width-${width}`,
    `spr-layout-${layout}`,
    PAGE_ALIGNMENT_CLASSES[controls.alignment],
    SHADOW_CLASSES[controls.shadow],
    ENTRANCE_CLASSES[controls.entrance],
    surface.paper ? "spr-surface-paper" : "",
    surface.tape ? "spr-decoration-tape" : "",
    surface.hardShadow ? "spr-shadow-hard" : "",
  ]
    .filter((part) => part.length > 0)
    .join(" ");
}

/** One visible block with its resolved per-block theme classes and overrides. */
function ThemeAwareBlock({
  block,
  theme,
  baseVariant,
  links,
  media,
  labels,
  registry,
}: {
  readonly block: BlockPublish;
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly links: LinkMode;
  readonly media: MediaPresentation | undefined;
  readonly labels: RendererLabels;
  readonly registry: BlockRendererRegistry | undefined;
}) {
  const appearance = resolveThemeAppearance(theme, baseVariant, {
    blockType: block.type,
    blockId: block.id,
  });
  const blockClass = [
    "spr-block",
    `spr-block-${block.type}`,
    alignmentClassOf(block.placement.alignment),
    SHADOW_CLASSES[appearance.values.controls.shadow],
    ENTRANCE_CLASSES[appearance.values.controls.entrance],
  ]
    .filter((part) => part.length > 0)
    .join(" ");
  return (
    <li
      className={blockClass}
      {...(blockHasThemeOverride(theme, block.type, block.id)
        ? { "data-spr-block-id": block.id }
        : {})}
    >
      <BlockContent
        block={block}
        links={links}
        media={media}
        labels={labels}
        theme={appearance}
        registry={registry}
      />
    </li>
  );
}
