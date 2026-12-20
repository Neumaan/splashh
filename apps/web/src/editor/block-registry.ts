import {
  blockDraftSchema,
  blockDraftSchemas,
  blockPublishSchema,
  type BlockDraft,
  type BlockType,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  BlockContent,
  type LinkMode,
  type MediaPresentation,
  type RendererLabels,
} from "@saas/page-renderer";
import {
  ArrowUpRight,
  FileText,
  Image,
  Link,
  List,
  Minus,
  ShareNetwork,
  Stack,
  type Icon,
} from "@saas/ui/icons";
import { createElement, type ReactElement } from "react";

import type { WebMessageKey } from "../lib/i18n";

/**
 * The M1 core block registry (D229, T06.03): registers only the eight approved
 * block types with their catalog labels, icon, schema validation, defaults,
 * inspector field metadata, and shared rendering entry (`@saas/page-renderer`'s
 * `BlockContent`). Unimplemented options, styling controls, M3 Contact form
 * (T06.08), and growth blocks (T06.09) are intentionally absent.
 */

export const CORE_BLOCK_TYPES: readonly BlockType[] = [
  "link",
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
  "video",
  "music",
] as const;

export interface BlockRenderContext {
  readonly links: LinkMode;
  readonly labels: RendererLabels;
  readonly media?: MediaPresentation | undefined;
}

export type BlockFieldKind =
  "text" | "textarea" | "destination" | "httpsUrl" | "uuid" | "social";

export interface BlockFieldMetadata {
  readonly key: string;
  readonly kind: BlockFieldKind;
  readonly labelKey: WebMessageKey;
  readonly placeholderKey: WebMessageKey;
  readonly hintKey?: WebMessageKey | undefined;
  readonly required: boolean;
  readonly maxLength?: number | undefined;
}

export interface BlockRegistryEntry<T extends BlockType = BlockType> {
  readonly type: T;
  readonly labelKey: WebMessageKey;
  readonly descriptionKey: WebMessageKey;
  readonly icon: Icon;
  readonly schema: (typeof blockDraftSchemas)[T];
  readonly fields: readonly BlockFieldMetadata[];
  readonly createDefault: (id: string) => Extract<BlockDraft, { type: T }>;
  readonly render: (
    block: Extract<BlockDraft, { type: T }>,
    ctx: BlockRenderContext,
  ) => ReactElement | null;
}

function defaultVisibility() {
  return { hidden: false, pinned: false } as const;
}

function renderSharedBlock<T extends BlockType>(
  block: Extract<BlockDraft, { type: T }>,
  ctx: BlockRenderContext,
): ReactElement | null {
  const publishCheck = blockPublishSchema.safeParse(block);
  if (!publishCheck.success) {
    return null;
  }
  return createElement(BlockContent, {
    block: publishCheck.data,
    links: ctx.links,
    labels: ctx.labels,
    media: ctx.media,
  });
}

function defineEntry<T extends BlockType>(
  entry: BlockRegistryEntry<T>,
): BlockRegistryEntry<T> {
  return entry;
}

const REGISTRY: { [K in BlockType]: BlockRegistryEntry<K> } = {
  link: defineEntry({
    type: "link",
    labelKey: "editor.blocks.types.link.label",
    descriptionKey: "editor.blocks.types.link.description",
    icon: Link,
    schema: blockDraftSchemas.link,
    fields: [
      {
        key: "title",
        kind: "text",
        labelKey: "editor.inspector.linkTitleLabel",
        placeholderKey: "editor.inspector.linkTitlePlaceholder",
        required: true,
        maxLength: limits.text.linkTitle,
      },
      {
        key: "destination",
        kind: "destination",
        labelKey: "editor.inspector.workspaceLinkDestinationLabel",
        placeholderKey: "editor.inspector.workspaceLinkDestinationPlaceholder",
        required: true,
        maxLength: limits.content.destinationChars,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "link",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  header: defineEntry({
    type: "header",
    labelKey: "editor.blocks.types.header.label",
    descriptionKey: "editor.blocks.types.header.description",
    icon: FileText,
    schema: blockDraftSchemas.header,
    fields: [
      {
        key: "text",
        kind: "text",
        labelKey: "editor.inspector.headerTextLabel",
        placeholderKey: "editor.inspector.headerTextPlaceholder",
        required: true,
        maxLength: limits.content.header,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "header",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  text: defineEntry({
    type: "text",
    labelKey: "editor.blocks.types.text.label",
    descriptionKey: "editor.blocks.types.text.description",
    icon: List,
    schema: blockDraftSchemas.text,
    fields: [
      {
        key: "body",
        kind: "textarea",
        labelKey: "editor.inspector.textBodyLabel",
        placeholderKey: "editor.inspector.textBodyPlaceholder",
        required: true,
        maxLength: limits.content.textBlock,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "text",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  divider: defineEntry({
    type: "divider",
    labelKey: "editor.blocks.types.divider.label",
    descriptionKey: "editor.blocks.types.divider.description",
    icon: Minus,
    schema: blockDraftSchemas.divider,
    fields: [],
    createDefault: (id) => ({
      id,
      type: "divider",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  image: defineEntry({
    type: "image",
    labelKey: "editor.blocks.types.image.label",
    descriptionKey: "editor.blocks.types.image.description",
    icon: Image,
    schema: blockDraftSchemas.image,
    fields: [
      {
        key: "assetId",
        kind: "uuid",
        labelKey: "editor.inspector.imageAssetIdLabel",
        placeholderKey: "editor.inspector.imageAssetIdPlaceholder",
        hintKey: "editor.inspector.imageNote",
        required: true,
      },
      {
        key: "alt",
        kind: "text",
        labelKey: "editor.inspector.imageAltLabel",
        placeholderKey: "editor.inspector.imageAltPlaceholder",
        required: true,
        maxLength: limits.content.imageAlt,
      },
      {
        key: "caption",
        kind: "text",
        labelKey: "editor.inspector.imageCaptionLabel",
        placeholderKey: "editor.inspector.imageCaptionPlaceholder",
        required: false,
        maxLength: limits.content.imageCaption,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "image",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  "social-icons": defineEntry({
    type: "social-icons",
    labelKey: "editor.blocks.types.socialIcons.label",
    descriptionKey: "editor.blocks.types.socialIcons.description",
    icon: ShareNetwork,
    schema: blockDraftSchemas["social-icons"],
    fields: [
      {
        key: "items",
        kind: "social",
        labelKey: "editor.inspector.socialFieldLabel",
        placeholderKey: "editor.inspector.socialUrlPlaceholder",
        required: true,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "social-icons",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  video: defineEntry({
    type: "video",
    labelKey: "editor.blocks.types.video.label",
    descriptionKey: "editor.blocks.types.video.description",
    icon: ArrowUpRight,
    schema: blockDraftSchemas.video,
    fields: [
      {
        key: "url",
        kind: "httpsUrl",
        labelKey: "editor.inspector.videoUrlLabel",
        placeholderKey: "editor.inspector.videoUrlPlaceholder",
        required: true,
        maxLength: limits.content.destinationChars,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "video",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
  music: defineEntry({
    type: "music",
    labelKey: "editor.blocks.types.music.label",
    descriptionKey: "editor.blocks.types.music.description",
    icon: Stack,
    schema: blockDraftSchemas.music,
    fields: [
      {
        key: "url",
        kind: "httpsUrl",
        labelKey: "editor.inspector.musicUrlLabel",
        placeholderKey: "editor.inspector.musicUrlPlaceholder",
        required: true,
        maxLength: limits.content.destinationChars,
      },
    ],
    createDefault: (id) => ({
      id,
      type: "music",
      placement: {},
      visibility: defaultVisibility(),
      data: {},
    }),
    render: renderSharedBlock,
  }),
};

export function listRegisteredBlockTypes(): readonly BlockType[] {
  return CORE_BLOCK_TYPES;
}

export function isRegisteredBlockType(value: string): value is BlockType {
  return Object.hasOwn(REGISTRY, value);
}

export function getBlockRegistryEntry<T extends BlockType>(
  type: T,
): BlockRegistryEntry<T> {
  return REGISTRY[type];
}

export function createBlockDraft<T extends BlockType>(
  type: T,
  id: string = globalThis.crypto.randomUUID(),
): Extract<BlockDraft, { type: T }> {
  return REGISTRY[type].createDefault(id);
}

export function validateBlockDraft(block: unknown) {
  return blockDraftSchema.safeParse(block);
}

export function isBlockPublishComplete(block: BlockDraft): boolean {
  return blockPublishSchema.safeParse(block).success;
}
