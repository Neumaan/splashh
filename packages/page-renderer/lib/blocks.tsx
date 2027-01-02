import {
  linkDestinationKind,
  parseProviderShareUrl,
  type BlockPublish,
  type SocialNetwork,
} from "@saas/api-contract";
import {
  ArrowUpRight,
  Envelope,
  FacebookLogo,
  GithubLogo,
  Globe,
  InstagramLogo,
  LinkedinLogo,
  Phone,
  SpotifyLogo,
  ThreadsLogo,
  TiktokLogo,
  UiIcon,
  XLogo,
  YoutubeLogo,
  curatedLinkIcons,
  type Icon,
} from "@saas/ui/icons";
import type { CSSProperties, ReactNode } from "react";
import { TextNodes } from "./text.tsx";
import type {
  BlockContentProps,
  LinkMode,
  MediaPresentation,
  RendererLabels,
} from "./props.ts";
import {
  createBlockRendererRegistry,
  type BlockRenderer,
  type BlockRendererRegistry,
} from "./registry.ts";
import type { ResolvedThemeAppearance } from "./theme.ts";

/**
 * Per-type block rendering (D229/D236). A Video or Music block renders a
 * local stand-in panel with a provider-specific accessible title plus the
 * canonical persistent provider link — never a provider iframe, script or
 * activation, which is the public host's post-consent concern (D20/D236).
 */

type LinkBlockModel = Extract<BlockPublish, { type: "link" }>;
type HeaderBlockModel = Extract<BlockPublish, { type: "header" }>;
type TextBlockModel = Extract<BlockPublish, { type: "text" }>;
type ImageBlockModel = Extract<BlockPublish, { type: "image" }>;
type SocialIconsBlockModel = Extract<BlockPublish, { type: "social-icons" }>;
type EmbedBlockModel = Extract<BlockPublish, { type: "video" | "music" }>;

/** Decorative Link visual (D235): curated Phosphor icon or ready thumbnail. */
function LinkVisual({
  block,
  media,
}: {
  readonly block: LinkBlockModel;
  readonly media: MediaPresentation | undefined;
}) {
  if (block.data.icon !== undefined) {
    const Icon = curatedLinkIcons[block.data.icon];
    return (
      <span className="spr-link-visual" aria-hidden="true">
        <UiIcon icon={Icon} size={20} />
      </span>
    );
  }
  if (block.data.thumbnailAssetId !== undefined) {
    const source = media?.imageSource(block.data.thumbnailAssetId);
    if (source === undefined) {
      return (
        <span
          className="spr-link-visual spr-link-thumb-fallback"
          aria-hidden="true"
        />
      );
    }
    return (
      <span className="spr-link-visual" aria-hidden="true">
        <img
          className="spr-link-thumb"
          src={source.src}
          srcSet={source.srcSet}
          sizes={source.sizes}
          width={source.width}
          height={source.height}
          alt=""
          aria-hidden="true"
        />
      </span>
    );
  }
  return null;
}

export const SOCIAL_ICONS: Record<SocialNetwork, Icon> = {
  instagram: InstagramLogo,
  youtube: YoutubeLogo,
  tiktok: TiktokLogo,
  linkedin: LinkedinLogo,
  x: XLogo,
  facebook: FacebookLogo,
  threads: ThreadsLogo,
  github: GithubLogo,
  spotify: SpotifyLogo,
  website: Globe,
  email: Envelope,
  phone: Phone,
};

const IMAGE_CROP_CLASSES = {
  original: "",
  "1:1": "spr-image-crop-square",
  "4:5": "spr-image-crop-portrait",
  "16:9": "spr-image-crop-landscape",
} as const;

function LinkBlock({
  block,
  links,
  media,
  labels,
  theme,
}: {
  block: LinkBlockModel;
  links: LinkMode;
  media: MediaPresentation | undefined;
  labels: RendererLabels;
  theme: ResolvedThemeAppearance | undefined;
}) {
  const {
    title,
    destination,
    highlight,
    openInNewTab,
    icon,
    thumbnailAssetId,
  } = block.data;
  // D235: new-tab behavior exists only for valid web destinations; the
  // publish contract already rejects other combinations, and the renderer
  // never emits `target` in inert preview mode.
  const newTab = openInNewTab && linkDestinationKind(destination) === "web";
  const navigates = links === "enabled";
  const hasVisual = icon !== undefined || thumbnailAssetId !== undefined;
  // T08.01: the resolved link treatment; filled is the stylesheet default,
  // outline is the class-driven alternative.
  const outline =
    theme !== undefined && theme.values.controls.linkStyle === "outline";
  const className = [
    "spr-link",
    highlight ? "spr-link-highlight" : "",
    hasVisual ? "spr-link-has-visual" : "",
    outline ? "spr-link-outline" : "",
  ]
    .filter((part) => part.length > 0)
    .join(" ");
  return (
    <a
      className={className}
      href={navigates ? destination : undefined}
      tabIndex={navigates ? 0 : undefined}
      target={navigates && newTab ? "_blank" : undefined}
      rel={navigates && newTab ? "noopener noreferrer" : undefined}
    >
      <LinkVisual block={block} media={media} />
      <span className="spr-link-title">{title}</span>
      {newTab ? (
        <span className="spr-link-new-tab">
          <UiIcon icon={ArrowUpRight} size={14} aria-hidden="true" />
          <span className="spr-visually-hidden">{labels.opensInNewTab}</span>
        </span>
      ) : null}
    </a>
  );
}

function HeaderBlock({ block }: { block: HeaderBlockModel }) {
  return <h2 className="spr-header">{block.data.text}</h2>;
}

function TextBlock({
  block,
  links,
}: {
  block: TextBlockModel;
  links: LinkMode;
}) {
  return <TextNodes nodes={block.data.nodes} links={links} />;
}

function DividerBlock() {
  return <hr className="spr-divider" />;
}

const PERCENT_MAX = 100;

function imageCropClassOf(block: ImageBlockModel): string {
  const ratio = block.data.crop?.ratio;
  return ratio === undefined ? "" : IMAGE_CROP_CLASSES[ratio];
}

function imageFocalStyle(block: ImageBlockModel): CSSProperties | undefined {
  const focal = block.data.crop?.focalPoint;
  if (focal === undefined) {
    return undefined;
  }
  return {
    objectPosition: `${Math.round(focal.x * PERCENT_MAX)}% ${Math.round(focal.y * PERCENT_MAX)}%`,
  };
}

function ImageMedia({
  block,
  source,
}: {
  block: ImageBlockModel;
  source: ReturnType<MediaPresentation["imageSource"]> | undefined;
}) {
  const decorative = block.data.role === "decorative";
  const alt = decorative ? "" : block.data.alt;
  const cropClass = imageCropClassOf(block);
  const focalStyle = imageFocalStyle(block);
  if (source === undefined) {
    // Decorative fallback stays hidden; meaningful fallback announces alt.
    return (
      <p
        className={`spr-image-fallback ${cropClass}`.trim()}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : alt}
        aria-hidden={decorative ? true : undefined}
        style={focalStyle}
      >
        {decorative ? null : alt}
      </p>
    );
  }
  return (
    <img
      className={`spr-image-img ${cropClass}`.trim()}
      src={source.src}
      srcSet={source.srcSet}
      sizes={source.sizes}
      width={source.width}
      height={source.height}
      alt={alt}
      style={focalStyle}
    />
  );
}

function ImageBlock({
  block,
  links,
  media,
}: {
  block: ImageBlockModel;
  links: LinkMode;
  media: MediaPresentation | undefined;
}) {
  const source = media?.imageSource(block.data.assetId);
  const decorative = block.data.role === "decorative";
  const destination = block.data.destination;
  const mediaNode = <ImageMedia block={block} source={source} />;
  return (
    <figure className="spr-image">
      {destination === undefined ? (
        mediaNode
      ) : (
        <a
          className="spr-image-link"
          href={links === "inert" ? undefined : destination}
          tabIndex={links === "enabled" ? 0 : undefined}
          aria-label={decorative ? destination : undefined}
        >
          {mediaNode}
        </a>
      )}
      {block.data.caption === undefined ? null : (
        <figcaption className="spr-image-caption">
          {block.data.caption}
        </figcaption>
      )}
    </figure>
  );
}

function SocialIconsBlock({
  block,
  links,
  labels,
}: {
  block: SocialIconsBlockModel;
  links: LinkMode;
  labels: RendererLabels;
}) {
  return (
    <ul className="spr-socials">
      {block.data.items.map((item, index) => {
        const label = labels.socialNetworks[item.network];
        return (
          <li key={index} className="spr-social">
            <a
              className="spr-social-link"
              href={links === "inert" ? undefined : item.url}
              aria-label={label}
            >
              <UiIcon
                icon={SOCIAL_ICONS[item.network]}
                size={18}
                aria-hidden="true"
              />
              <span className="spr-social-label">{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function EmbedBlock({
  block,
  links,
  labels,
  kind,
}: {
  block: EmbedBlockModel;
  links: LinkMode;
  labels: RendererLabels;
  kind: "video" | "music";
}) {
  const parsed = parseProviderShareUrl(block.data.url, kind);
  const canonicalUrl = parsed?.canonicalUrl ?? block.data.url;
  const title =
    parsed === undefined ? labels[kind] : labels.embedTitles[parsed.provider];
  return (
    <div
      className={`spr-embed spr-embed-${kind}`}
      role="group"
      aria-label={title}
      data-provider={parsed?.provider}
    >
      <p className="spr-embed-placeholder">{title}</p>
      <a
        className="spr-embed-link"
        href={links === "inert" ? undefined : canonicalUrl}
      >
        {canonicalUrl}
      </a>
    </div>
  );
}

function renderLinkBlock(props: BlockContentProps): ReactNode {
  const block = props.block;
  if (block.type !== "link") {
    return null;
  }
  return (
    <LinkBlock
      block={block}
      links={props.links}
      media={props.media}
      labels={props.labels}
      theme={props.theme}
    />
  );
}

/**
 * Default registry for the eight M1 block types (D229). Specs 8, 10, 11 and 12
 * add their own entries on a host registry through `register`/`create`;
 * `PageRenderer` accepts that registry, so this map stays the single default.
 */
export const defaultBlockRendererRegistry: BlockRendererRegistry =
  createBlockRendererRegistry([
    { blockType: "link", renderer: renderLinkBlock },
    {
      blockType: "header",
      renderer: (props) =>
        props.block.type === "header" ? (
          <HeaderBlock block={props.block} />
        ) : null,
    },
    {
      blockType: "text",
      renderer: (props) =>
        props.block.type === "text" ? (
          <TextBlock block={props.block} links={props.links} />
        ) : null,
    },
    { blockType: "divider", renderer: () => <DividerBlock /> },
    {
      blockType: "image",
      renderer: (props) =>
        props.block.type === "image" ? (
          <ImageBlock
            block={props.block}
            links={props.links}
            media={props.media}
          />
        ) : null,
    },
    {
      blockType: "social-icons",
      renderer: (props) =>
        props.block.type === "social-icons" ? (
          <SocialIconsBlock
            block={props.block}
            links={props.links}
            labels={props.labels}
          />
        ) : null,
    },
    {
      blockType: "video",
      renderer: (props) =>
        props.block.type === "video" ? (
          <EmbedBlock
            block={props.block}
            links={props.links}
            labels={props.labels}
            kind="video"
          />
        ) : null,
    },
    {
      blockType: "music",
      renderer: (props) =>
        props.block.type === "music" ? (
          <EmbedBlock
            block={props.block}
            links={props.links}
            labels={props.labels}
            kind="music"
          />
        ) : null,
    },
  ]);

/** Renders one publish-complete block through the registry (Spec 7). */
export function BlockContent({
  block,
  links,
  media,
  labels,
  theme,
  registry = defaultBlockRendererRegistry,
}: BlockContentProps & {
  readonly registry?: BlockRendererRegistry | undefined;
}) {
  const renderer: BlockRenderer | undefined = registry.get(block.type);
  if (renderer === undefined) {
    // Unknown/future block types fail closed: no markup is invented.
    return null;
  }
  return renderer({ block, links, media, labels, theme });
}
