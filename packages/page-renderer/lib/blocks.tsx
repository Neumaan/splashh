import {
  linkDestinationKind,
  parseProviderShareUrl,
  type BlockPublish,
} from "@saas/api-contract";
import { ArrowUpRight, UiIcon, curatedLinkIcons } from "@saas/ui/icons";
import { TextNodes } from "./text.tsx";
import type { LinkMode, MediaPresentation, RendererLabels } from "./props.ts";

/**
 * Per-type block rendering (D229/D236). A Video or Music block renders a
 * local stand-in panel with a provider-specific accessible title plus the
 * canonical persistent provider link — never a provider iframe, script or
 * activation, which is the public host's post-consent concern (D20/D236).
 */

export interface BlockContentProps {
  readonly block: BlockPublish;
  readonly links: LinkMode;
  readonly media: MediaPresentation | undefined;
  readonly labels: RendererLabels;
}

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

function LinkBlock({
  block,
  links,
  media,
  labels,
}: {
  block: LinkBlockModel;
  links: LinkMode;
  media: MediaPresentation | undefined;
  labels: RendererLabels;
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
  const className = [
    "spr-link",
    highlight ? "spr-link-highlight" : "",
    hasVisual ? "spr-link-has-visual" : "",
  ]
    .filter((part) => part.length > 0)
    .join(" ");
  return (
    <a
      className={className}
      href={navigates ? destination : undefined}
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
  const image =
    source === undefined ? (
      <p className="spr-image-fallback" role="img" aria-label={block.data.alt}>
        {block.data.alt}
      </p>
    ) : (
      <img
        className="spr-image-img"
        src={source.src}
        srcSet={source.srcSet}
        sizes={source.sizes}
        width={source.width}
        height={source.height}
        alt={block.data.alt}
      />
    );
  return (
    <figure className="spr-image">
      {block.data.destination === undefined ? (
        image
      ) : (
        <a
          className="spr-image-link"
          href={links === "inert" ? undefined : block.data.destination}
        >
          {image}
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
      {block.data.items.map((item, index) => (
        <li key={index} className="spr-social">
          <a
            className="spr-social-link"
            href={links === "inert" ? undefined : item.url}
          >
            {labels.socialNetworks[item.network]}
          </a>
        </li>
      ))}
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

/** Renders one publish-complete block by its type (D229's eight M1 types). */
export function BlockContent({
  block,
  links,
  media,
  labels,
}: BlockContentProps) {
  switch (block.type) {
    case "link":
      return (
        <LinkBlock block={block} links={links} media={media} labels={labels} />
      );
    case "header":
      return <HeaderBlock block={block} />;
    case "text":
      return <TextBlock block={block} links={links} />;
    case "divider":
      return <DividerBlock />;
    case "image":
      return <ImageBlock block={block} links={links} media={media} />;
    case "social-icons":
      return <SocialIconsBlock block={block} links={links} labels={labels} />;
    case "video":
      return (
        <EmbedBlock block={block} links={links} labels={labels} kind="video" />
      );
    case "music":
      return (
        <EmbedBlock block={block} links={links} labels={labels} kind="music" />
      );
    default: {
      // Exhaustive over D229's eight M1 types; a new type is a contract change.
      const exhaustive: never = block;
      return exhaustive;
    }
  }
}
