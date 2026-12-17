import type { BlockPublish } from "@saas/api-contract";
import { TextNodes } from "./text.tsx";
import type { LinkMode, MediaPresentation, RendererLabels } from "./props.ts";

/**
 * Per-type block rendering (D229/D236). Video and music render a local
 * poster stand-in plus a persistent provider link — never a provider iframe
 * or activation, which is the visitor host's post-consent concern (D20/D236).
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

function LinkBlock({
  block,
  links,
}: {
  block: LinkBlockModel;
  links: LinkMode;
}) {
  return (
    <a
      className="spr-link"
      href={links === "inert" ? undefined : block.data.destination}
    >
      {block.data.title}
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
  media,
}: {
  block: ImageBlockModel;
  media: MediaPresentation | undefined;
}) {
  const source = media?.imageSource(block.data.assetId);
  return (
    <figure className="spr-image">
      {source === undefined ? (
        <p
          className="spr-image-fallback"
          role="img"
          aria-label={block.data.alt}
        >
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
  label,
  kind,
}: {
  block: EmbedBlockModel;
  links: LinkMode;
  label: string;
  kind: "video" | "music";
}) {
  return (
    <div className={`spr-embed spr-embed-${kind}`}>
      <p className="spr-embed-placeholder">{label}</p>
      <a
        className="spr-embed-link"
        href={links === "inert" ? undefined : block.data.url}
      >
        {block.data.url}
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
      return <LinkBlock block={block} links={links} />;
    case "header":
      return <HeaderBlock block={block} />;
    case "text":
      return <TextBlock block={block} links={links} />;
    case "divider":
      return <DividerBlock />;
    case "image":
      return <ImageBlock block={block} media={media} />;
    case "social-icons":
      return <SocialIconsBlock block={block} links={links} labels={labels} />;
    case "video":
      return (
        <EmbedBlock
          block={block}
          links={links}
          label={labels.video}
          kind="video"
        />
      );
    case "music":
      return (
        <EmbedBlock
          block={block}
          links={links}
          label={labels.music}
          kind="music"
        />
      );
    default: {
      // Exhaustive over D229's eight M1 types; a new type is a contract change.
      const exhaustive: never = block;
      return exhaustive;
    }
  }
}
