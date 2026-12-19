import type { BlockPublish, SocialNetwork } from "@saas/api-contract";
import {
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
  type Icon,
} from "@saas/ui/icons";
import type { CSSProperties } from "react";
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

const SOCIAL_ICONS: Record<SocialNetwork, Icon> = {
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
      return <ImageBlock block={block} links={links} media={media} />;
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
