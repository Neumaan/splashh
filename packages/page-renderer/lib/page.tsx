import { defaultSectionLayout } from "@saas/config/sections";
import type {
  BlockPublish,
  BlockType,
  PageTheme,
  SectionPublish,
} from "@saas/api-contract";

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
import {
  renderableItems,
  visibleTopLevelItems,
  type RenderableItem,
} from "./visibility.ts";

/**
 * The shared creator-page renderer (D230, ADR 0014): the profile `h1` and the
 * visible items in an `<ol>`, as pure markup scoped by `styles.css`. The same
 * component serves the editor's sandboxed preview and the public host's
 * server render; equal data, time and viewport produce equal markup.
 *
 * T08.06 adds the section containers: each visible section renders as one
 * `<li>` wrapping its visible children in a nested list, carrying the
 * id-based anchor (`spr-section-{id}`, stable across rename and reorder) and
 * the per-section layout slot defaulting to the confirmed `list`. An optional
 * in-flow navigation lists only creator-selected currently-visible sections
 * and never mutates the saved order.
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

/** The stable in-page anchor of one section, derived from its id (T08.06). */
export function sectionAnchorId(sectionId: string): string {
  return `spr-section-${sectionId}`;
}

function BlockItem({
  block,
  links,
  media,
  labels,
  theme,
  baseVariant,
  registry,
}: {
  readonly block: RenderableItem;
  readonly links: NonNullable<PageRendererProps["links"]>;
  readonly media: PageRendererProps["media"];
  readonly labels: PageRendererProps["labels"];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly registry: PageRendererProps["registry"];
}) {
  if (block.type === "section") {
    return null;
  }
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
    .filter((part) => (part as string).length > 0)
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

function SectionItem({
  section,
  links,
  media,
  labels,
  theme,
  baseVariant,
  registry,
}: {
  readonly section: SectionPublish;
  readonly links: NonNullable<PageRendererProps["links"]>;
  readonly media: PageRendererProps["media"];
  readonly labels: PageRendererProps["labels"];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly registry: PageRendererProps["registry"];
}) {
  return (
    <li
      className="spr-section"
      id={sectionAnchorId(section.id)}
      data-spr-layout={section.layout ?? defaultSectionLayout}
    >
      <ol className="spr-section-blocks">
        {section.blocks.map((child) => (
          <BlockItem
            key={child.id}
            block={child}
            links={links}
            media={media}
            labels={labels}
            theme={theme}
            baseVariant={baseVariant}
            registry={registry}
          />
        ))}
      </ol>
    </li>
  );
}

/** Renders one top-level item: a section container or a plain block. */
function ItemContent({
  item,
  links,
  media,
  labels,
  theme,
  baseVariant,
  registry,
}: {
  readonly item: RenderableItem;
  readonly links: NonNullable<PageRendererProps["links"]>;
  readonly media: PageRendererProps["media"];
  readonly labels: PageRendererProps["labels"];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly registry: PageRendererProps["registry"];
}) {
  if (item.type === "section") {
    return (
      <SectionItem
        section={item}
        links={links}
        media={media}
        labels={labels}
        theme={theme}
        baseVariant={baseVariant}
        registry={registry}
      />
    );
  }
  return (
    <BlockItem
      block={item}
      links={links}
      media={media}
      labels={labels}
      theme={theme}
      baseVariant={baseVariant}
      registry={registry}
    />
  );
}

function SectionNavigation({
  sections,
  links,
}: {
  readonly sections: readonly SectionPublish[];
  readonly links: NonNullable<PageRendererProps["links"]>;
}) {
  if (sections.length === 0) {
    return null;
  }
  return (
    <nav className="spr-section-nav">
      <ul>
        {sections.map((section) => (
          <li key={section.id}>
            <a
              className="spr-section-nav-link"
              {...(links === "enabled"
                ? { href: `#${sectionAnchorId(section.id)}` }
                : {})}
            >
              {section.navigation?.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Renders the document at `now`: the public display name as the `h1` (D234),
 * then the renderable, visible items — ungrouped blocks and section
 * containers (T08.06). A draft without a display name renders no `h1`:
 * preview renders validated content only.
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
  const items = visibleTopLevelItems(renderableItems(pageDocument.blocks), now);
  const blocks = items.filter(
    (item): item is BlockPublish => item.type !== "section",
  );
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
  const navSections = items.filter(
    (item): item is SectionPublish =>
      item.type === "section" && item.navigation !== undefined,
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
      <SectionNavigation sections={navSections} links={links} />
      <ol className="spr-blocks">
        {items.map((item) => (
          <ItemContent
            key={item.id}
            item={item}
            links={links}
            media={media}
            labels={labels}
            theme={theme}
            baseVariant={baseVariant}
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

