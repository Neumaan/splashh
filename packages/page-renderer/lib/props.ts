import type {
  BlockPublish,
  PageDocumentV1Draft,
  PageDocumentV1Publish,
  ProviderEmbedProviderId,
  SocialNetwork,
} from "@saas/api-contract";
import type { ReactNode } from "react";

import type { ResolvedThemeAppearance } from "./theme.ts";

/**
 * Renderer prop types (D230, ADR 0014). The renderer is a pure function of
 * these props: no fetching, no routing, no scripts, no hydration.
 */

/**
 * Any document the renderer accepts: the strict v1 draft (the editor's local
 * working copy) or the strict v1 publish snapshot (the public host's data).
 */
export type RenderablePageDocument =
  PageDocumentV1Draft | PageDocumentV1Publish;

/**
 * `"inert"` renders anchors without `href` (preview: no navigation, D230);
 * `"enabled"` renders real anchors (public host).
 */
export type LinkMode = "enabled" | "inert";

/** The rendering viewport the host asks for (D230: compare layout by viewport). */
export type WidthMode = "fluid" | "phone" | "desktop";

/**
 * Host-supplied catalog labels (D208): the renderer carries no user-facing
 * literals. `socialNetworks` must carry a label for every network the
 * contract knows, `video` and `music` label the local embed stand-ins.
 */
export interface RendererLabels {
  readonly socialNetworks: Record<SocialNetwork, string>;
  /** Local fallback labels for Video and Music blocks. */
  readonly video: string;
  readonly music: string;
  /** Accessible, provider-specific titles for Video and Music embeds. */
  readonly embedTitles: Record<ProviderEmbedProviderId, string>;
  /** Accessible indication that a Link opens in a new tab (D235). */
  readonly opensInNewTab: string;
  /** Accessible name of the preview-only profile selection control (T06.13). */
  readonly selectProfile: string;
  /**
   * T08.04 carousel labels: the region's accessible name, the visible
   * keyboard-operable Previous/Next control text, and the position
   * information template whose `{position}` and `{count}` tokens the
   * renderer replaces with the slide's 1-based position and the total
   * (the numbers come from the document; the copy stays in the catalog).
   */
  readonly carouselGroup: string;
  readonly carouselPrevious: string;
  readonly carouselNext: string;
  readonly carouselPosition: string;
}

/** Preview-only selection hook for the fixed profile region (D230, T06.13). */
export interface ProfileSelection {
  readonly label: string;
  readonly onSelect: () => void;
}

/** One resolvable image source produced by the host's media presentation. */
export interface MediaImageSource {
  readonly src: string;
  readonly srcSet?: string | undefined;
  readonly sizes?: string | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

/**
 * The host's media seam (D230, D238): the renderer never resolves asset ids
 * itself. `imageSource` returning `undefined` renders the local fallback.
 */
export interface MediaPresentation {
  imageSource(assetId: string): MediaImageSource | undefined;
  /**
   * Uploaded-font delivery (T08.03): a host that can load a sanitized font
   * resolves its URL here; the theme stylesheet then emits that font's
   * @font-face. The public host resolves nothing while public font delivery
   * stays the open O-S6-01 handoff, so its pages render the curated
   * fallback stack and publish review blocks such themes.
   */
  fontSource?(assetId: string): { readonly src: string } | undefined;
}

export type PageLayout = "stack" | "split";

export interface BlockContentProps {
  readonly block: BlockPublish;
  readonly links: LinkMode;
  readonly media: MediaPresentation | undefined;
  readonly labels: RendererLabels;
  /**
   * The block's resolved theme appearance (T08.01): page values merged with
   * the block's type defaults and overrides, with per-property provenance.
   */
  readonly theme?: ResolvedThemeAppearance | undefined;
}

export type BlockRenderer = (props: BlockContentProps) => ReactNode;

export interface BlockRendererRegistry {
  register(blockType: string, renderer: BlockRenderer): () => void;
  get(blockType: string): BlockRenderer | undefined;
  blockTypes(): readonly string[];
}

export interface PageRendererProps {
  readonly document: RenderablePageDocument;
  readonly now: Date | string;
  readonly width?: WidthMode | undefined;
  readonly links?: LinkMode | undefined;
  readonly media?: MediaPresentation | undefined;
  readonly labels: RendererLabels;
  /** Set only by the editor preview to make the profile selectable. */
  readonly profileSelection?: ProfileSelection | undefined;
  /** Canvas-guided public layout: single-column stack or desktop split. */
  readonly layout?: PageLayout | undefined;
  /** Host-supplied block registry extending the eight M1 renderers. */
  readonly registry?: BlockRendererRegistry | undefined;
  /**
   * The visitor-local scene phase to render (T08.02). Only a host that knows
   * the visitor clock may pass it (the editor preview passes the phase at its
   * render instant); the public host omits it so the declared static Day
   * fallback reaches the cache and the scene script corrects it client-side.
   */
  readonly scenePhase?: "day" | "night" | undefined;
}
