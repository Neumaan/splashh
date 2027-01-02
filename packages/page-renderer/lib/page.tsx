import { defaultSectionLayout } from "@saas/config/sections";
import type {
  BlockPublish,
  BlockType,
  PageScene,
  PageTheme,
  SectionPublish,
} from "@saas/api-contract";
import {
  sceneDayEndHourExclusive,
  sceneDayStartHour,
} from "@saas/config/themes";

import type { ReactElement } from "react";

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
 * theme. A scene (T08.02) overrides only the backdrop: the markup declares
 * the static phase — the locked phase, or the Day fallback for
 * visitor-local scenes until the first-party scene script resolves the
 * visitor clock — so cached HTML never depends on visitor time or
 * preferences.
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
          <ThemeAwareBlock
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
    <ThemeAwareBlock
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

function PageItems({
  items,
  ...props
}: {
  readonly items: readonly RenderableItem[];
} & Omit<Parameters<typeof ItemContent>[0], "item">) {
  const sections = items.filter(
    (item): item is SectionPublish =>
      item.type === "section" && item.navigation !== undefined,
  );
  return (
    <>
      <SectionNavigation sections={sections} links={props.links} />
      <ol className="spr-blocks">
        {items.map((item) => (
          <ItemContent key={item.id} item={item} {...props} />
        ))}
      </ol>
    </>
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
  scenePhase,
}: PageRendererProps) {
  const items = visibleTopLevelItems(renderableItems(pageDocument.blocks), now);
  const blocks = items.flatMap((item) =>
    item.type === "section" ? item.blocks : [item],
  );
  const theme = pageDocument.theme ?? defaultPageTheme();
  const scene = pageDocument.scene;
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
    <article
      className={pageClass}
      data-spr-mode={theme.mode}
      {...sceneAttributes(scene, scenePhase)}
    >
      <PageThemeStyle
        theme={theme}
        media={media}
        scene={scene}
        blocks={blocks}
      />
      <ProfileContent
        profile={pageDocument.profile}
        links={links}
        media={media}
        labels={labels}
        selection={profileSelection}
      />
      <PageItems
        items={items}
        theme={theme}
        baseVariant={baseVariant}
        links={links}
        media={media}
        labels={labels}
        registry={registry}
      />
    </article>
  );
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
/** The generated scoped stylesheet for the rendered theme and scene. */
function PageThemeStyle({
  theme,
  media,
  scene,
  blocks,
}: {
  readonly theme: PageTheme;
  readonly media: MediaPresentation | undefined;
  readonly scene: PageScene | undefined;
  readonly blocks: readonly BlockPublish[];
}): ReactElement {
  return (
    <style>
      {themeStylesheet({
        theme,
        media,
        blocks: blocks.map((block) => ({ id: block.id, type: block.type })),
        scene,
      })}
    </style>
  );
}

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
