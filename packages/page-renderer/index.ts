export { BlockContent, defaultBlockRendererRegistry } from "./lib/blocks.tsx";
export type { BlockContentProps } from "./lib/props.ts";
export {
  escapeCssCustomPropertyValue,
  escapeHtmlText,
} from "./lib/escaping.ts";
export { PageRenderer, sectionAnchorId } from "./lib/page.tsx";
export type {
  LinkMode,
  MediaImageSource,
  MediaPresentation,
  PageLayout,
  PageRendererProps,
  ProfileSelection,
  RenderablePageDocument,
  RendererLabels,
  WidthMode,
} from "./lib/props.ts";
export { fitSectionColumns, sectionColumnsWidth } from "./lib/layouts.ts";
export { profileInitials } from "./lib/profile.tsx";
export {
  createBlockRendererRegistry,
  isBlockTypeName,
  type BlockRenderer,
  type BlockRendererRegistration,
  type BlockRendererRegistry,
} from "./lib/registry.ts";
export {
  defaultPageTheme,
  resolveThemeAppearance,
  themeStylesheet,
  themeVariableNames,
  type ResolvedThemeAppearance,
  type ThemePropertySource,
  type ThemeStyledBlock,
  type ThemeTarget,
  type ThemeVariant,
} from "./lib/theme.ts";
export {
  nextVisibilityTransition,
  renderableBlocks,
  renderableItems,
  visibleBlocks,
  visibleTopLevelItems,
} from "./lib/visibility.ts";
export type {
  RenderableBlock,
  RenderableItem,
  RenderableItemInput,
  VisibilityDocument,
} from "./lib/visibility.ts";
