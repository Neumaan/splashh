import {
  defaultSectionLayout,
  sectionColumnCounts,
} from "@saas/config/sections";
import {
  sceneDayEndHourExclusive,
  sceneDayStartHour,
} from "@saas/config/themes";
import type {
  BlockPublish,
  BlockType,
  PageScene,
  PageTheme,
  SectionPublish,
} from "@saas/api-contract";

import { BlockContent } from "./blocks.tsx";
import { ProfileContent } from "./profile.tsx";
import type { PageRendererProps } from "./props.ts";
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

/**
 * T08.04: the column count a grid/cards section renders with. An absent slot
 * means the configured default; the fit itself happens in the stylesheet's
 * container queries, and the emitted attribute is the requested value the
 * CSS clamps to what the actual container holds.
 */
function sectionColumnCount(section: SectionPublish): number | undefined {
  if (section.layout !== "grid" && section.layout !== "cards") {
    return undefined;
  }
  const bounds = sectionColumnCounts[section.layout];
  return section.columns ?? bounds.default;
}

/**
 * T08.04 carousel position information ("Item 2 of 4"): the host template's
 * `{position}` and `{count}` tokens are replaced with the slide's 1-based
 * position and the total, so the copy lives in the catalog and no number
 * renders as a renderer literal.
 */
function carouselPositionLabel(
  template: string,
  position: number,
  count: number,
): string {
  return template
    .replaceAll("{position}", String(position))
    .replaceAll("{count}", String(count));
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

/**
 * One block rendered inside a non-list layout (T08.04): the carousel slide
 * is the list item, so the block itself must not be a second `<li>`.
 */
function InlineBlockItem({
  block,
  ...context
}: {
  readonly block: RenderableItem;
} & SectionRenderContext) {
  if (block.type === "section") {
    return null;
  }
  const appearance = resolveThemeAppearance(
    context.theme,
    context.baseVariant,
    {
      blockType: block.type,
      blockId: block.id,
    },
  );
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
    <div
      className={blockClass}
      {...(blockHasThemeOverride(context.theme, block.type, block.id)
        ? { "data-spr-block-id": block.id }
        : {})}
    >
      <BlockContent
        block={block}
        links={context.links}
        media={context.media}
        labels={context.labels}
        theme={appearance}
        registry={context.registry}
      />
    </div>
  );
}

/** The render context every section child renders within (T08.04). */
interface SectionRenderContext {
  readonly links: NonNullable<PageRendererProps["links"]>;
  readonly media: PageRendererProps["media"];
  readonly labels: PageRendererProps["labels"];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly registry: PageRendererProps["registry"];
}

function SectionItem({
  section,
  labels,
  ...context
}: {
  readonly section: SectionPublish;
  readonly labels: NonNullable<PageRendererProps["labels"]>;
} & SectionRenderContext) {
  const layout = section.layout ?? defaultSectionLayout;
  const columns = sectionColumnCount(section);
  const sectionAttributes = {
    "data-spr-layout": layout,
    ...(columns === undefined ? {} : { "data-spr-columns": columns }),
  };
  const children = section.blocks.map((child) => (
    <BlockItem key={child.id} block={child} labels={labels} {...context} />
  ));
  return (
    <li
      className="spr-section"
      id={sectionAnchorId(section.id)}
      {...sectionAttributes}
    >
      {layout === "carousel" ? (
        <CarouselViewport section={section} labels={labels} {...context} />
      ) : (
        <ol className="spr-section-blocks">{children}</ol>
      )}
    </li>
  );
}

/**
 * The T08.04 carousel: a named CSS scroll-snap region whose slides stay in
 * the saved reading order, with visible, keyboard-operable Previous/Next
 * controls and per-slide position information. No JavaScript is required to
 * operate it — the controls are plain anchors to slide ids, so the pager and
 * the keyboard both scroll the same track — and there is no autoplay, no
 * focus trap and no required dragging: every slide is reachable through the
 * document's normal tab order.
 */
function CarouselViewport({
  section,
  labels,
  ...context
}: {
  readonly section: SectionPublish;
  readonly labels: NonNullable<PageRendererProps["labels"]>;
} & SectionRenderContext) {
  const count = section.blocks.length;
  const slideId = (index: number): string =>
    `spr-slide-${section.id}-${String(index + 1)}`;
  return (
    <div
      className="spr-carousel"
      role="group"
      aria-label={labels.carouselGroup}
    >
      <CarouselSlides section={section} labels={labels} {...context} />
      <CarouselControls
        previous={{
          label: labels.carouselPrevious,
          href: `#${slideId(0)}`,
        }}
        next={{
          label: labels.carouselNext,
          href: `#${slideId(count - 1)}`,
        }}
        links={context.links}
      />
    </div>
  );
}

/** The scroll-snap track: every slide in the saved order (T08.04). */
function CarouselSlides({
  section,
  labels,
  ...context
}: {
  readonly section: SectionPublish;
  readonly labels: NonNullable<PageRendererProps["labels"]>;
} & SectionRenderContext) {
  const count = section.blocks.length;
  const slideId = (index: number): string =>
    `spr-slide-${section.id}-${String(index + 1)}`;
  return (
    <ol
      className="spr-carousel-track"
      aria-label={labels.carouselGroup}
      tabIndex={0}
    >
      {section.blocks.map((child, index) => (
        <CarouselSlide
          key={child.id}
          block={child}
          slideId={slideId(index)}
          positionLabel={carouselPositionLabel(
            labels.carouselPosition,
            index + 1,
            count,
          )}
          labels={labels}
          {...context}
        />
      ))}
    </ol>
  );
}

/** One slide: a list item carrying the position information (T08.04). */
function CarouselSlide({
  block,
  slideId,
  positionLabel,
  ...context
}: {
  readonly block: RenderableItem;
  readonly slideId: string;
  readonly positionLabel: string;
} & SectionRenderContext) {
  return (
    <li id={slideId} className="spr-carousel-slide" aria-label={positionLabel}>
      <InlineBlockItem block={block} {...context} />
    </li>
  );
}

/** The visible, keyboard-operable Previous/Next anchors (T08.04). */
function CarouselControls({
  previous,
  next,
  links,
}: {
  readonly previous: { readonly label: string; readonly href: string };
  readonly next: { readonly label: string; readonly href: string };
  readonly links: NonNullable<PageRendererProps["links"]>;
}) {
  const inert = links === "enabled" ? {} : { tabIndex: -1 };
  return (
    <div className="spr-carousel-controls">
      <a className="spr-carousel-control" href={previous.href} {...inert}>
        {previous.label}
      </a>
      <a className="spr-carousel-control" href={next.href} {...inert}>
        {next.label}
      </a>
    </div>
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
  scenePhase,
}: PageRendererProps) {
  const { items, navSections, theme, baseVariant, pageClass, style } =
    pageRenderState(pageDocument, now, width, layout, media);
  return (
    <article
      className={pageClass}
      data-spr-mode={theme.mode}
      {...sceneAttributes(pageDocument.scene, scenePhase)}
    >
      <style>{style}</style>
      <ProfileContent
        profile={pageDocument.profile}
        links={links}
        media={media}
        labels={labels}
        selection={profileSelection}
      />
      <SectionNavigation sections={navSections} links={links} />
      <ItemsList
        items={items}
        links={links}
        media={media}
        labels={labels}
        theme={theme}
        baseVariant={baseVariant}
        registry={registry}
      />
    </article>
  );
}

/**
 * The renderer's derived state (T08.01/T08.02/T08.06): visible top-level
 * items, the stylesheet's block list including section children, the
 * navigation sections, the theme/base variant, the page classes and the
 * generated stylesheet.
 */
function pageRenderState(
  document: PageRendererProps["document"],
  now: Date | string,
  width: "fluid" | "phone" | "desktop",
  layout: "stack" | "split",
  media: PageRendererProps["media"],
): {
  readonly items: readonly RenderableItem[];
  readonly navSections: readonly SectionPublish[];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly pageClass: string;
  readonly style: string;
} {
  const items = visibleTopLevelItems(renderableItems(document.blocks), now);
  // Every visible block including section children: the stylesheet's
  // per-block override rules must cover a section child exactly like an
  // ungrouped block (T08.06).
  const blocks = items.flatMap((item): readonly BlockPublish[] =>
    item.type === "section" ? item.blocks : [item],
  );
  const theme = document.theme ?? defaultPageTheme();
  const baseVariant = theme.mode === "fixed-dark" ? "dark" : "light";
  const pageAppearance = resolveThemeAppearance(theme, baseVariant);
  const pageClass = pageClassNames(
    width,
    layout,
    pageAppearance.values.controls,
    pageAppearance.values.surface,
  );
  const navSections = items.filter(
    (item): item is SectionPublish =>
      item.type === "section" && item.navigation !== undefined,
  );
  const style = themeStylesheet({
    theme,
    media,
    blocks: blocks.map((block) => ({ id: block.id, type: block.type })),
    scene: document.scene,
  });
  return { items, navSections, theme, baseVariant, pageClass, style };
}

/** The visible top-level items in their saved order (T08.06). */
function ItemsList({
  items,
  links,
  media,
  labels,
  theme,
  baseVariant,
  registry,
}: {
  readonly items: readonly RenderableItem[];
  readonly links: NonNullable<PageRendererProps["links"]>;
  readonly media: PageRendererProps["media"];
  readonly labels: PageRendererProps["labels"];
  readonly theme: PageTheme;
  readonly baseVariant: "light" | "dark";
  readonly registry: PageRendererProps["registry"];
}) {
  return (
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

/**
 * The declared static scene state (T08.02): a locked scene carries its
 * creator-selected phase; a visitor-local scene declares the Day fallback
 * that the scene script corrects from the visitor clock. A host may render
 * the current visitor-local phase (the editor preview passes the phase at
 * its render instant); the public host never does, so cached HTML stays
 * visitor-independent. The Day window hours ride the markup in config-owned
 * data attributes, the only inputs the dependency-free script may read.
 */
function sceneAttributes(
  scene: PageScene | undefined,
  scenePhase: "day" | "night" | undefined,
): Record<string, string> {
  if (scene === undefined) {
    return {};
  }
  const attributes: Record<string, string> = {
    "data-spr-scene":
      scene.timing === "locked"
        ? (scene.phase ?? "day")
        : (scenePhase ?? "day"),
    "data-spr-scene-timing": scene.timing,
  };
  if (scene.timing === "visitor-local") {
    attributes["data-spr-scene-day-start"] = String(sceneDayStartHour);
    attributes["data-spr-scene-day-end"] = String(sceneDayEndHourExclusive);
  }
  return attributes;
}
