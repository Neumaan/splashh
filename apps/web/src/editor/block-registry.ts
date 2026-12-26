import {
  blockDraftSchema,
  blockDraftSchemas,
  blockPublishSchema,
  blockPublishSchemas,
  type BlockDraft,
  type BlockType,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { BlockContent } from "@saas/page-renderer";
import {
  ArrowUpRight,
  FileText,
  Image,
  Link,
  List,
  Minus,
  ShareNetwork,
  Stack,
} from "@saas/ui/icons";
import { createElement, type ReactElement } from "react";

import type {
  BlockInspectorFieldsProps,
  BlockRegistryEntry,
  BlockRenderContext,
} from "./block-registration";
import { MusicFields, VideoFields } from "./embed-fields";
import { LinkBlockInspector } from "./link-block-inspector";
import { SocialIconsInspector } from "./social-icons-inspector";

/**
 * The M1 core block registry (D229, T06.03, T06.09): registers only the eight
 * approved block types, each with the complete registration requirements:
 * draft schema, publish/validation schema, inspector registration and shared
 * renderer entry (`@saas/page-renderer`'s `BlockContent`). Unimplemented
 * options, styling controls, M3 Contact form (T06.08), and growth blocks
 * (Newsletter/Quiz/Booking, Specs 10–12) are intentionally absent: a block
 * type can only appear in the picker once all four pieces exist.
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

function VideoBlockInspector(props: BlockInspectorFieldsProps): ReactElement {
  if (props.block.type !== "video") {
    throw new TypeError("video inspector requires a video block");
  }
  return createElement(VideoFields, {
    block: props.block,
    pending: props.pending,
    readOnly: props.readOnly,
    onUpdateData: props.onUpdateData,
    onStagePending: props.onStagePending,
    onClearPending: props.onClearPending,
  });
}

function MusicBlockInspector(props: BlockInspectorFieldsProps): ReactElement {
  if (props.block.type !== "music") {
    throw new TypeError("music inspector requires a music block");
  }
  return createElement(MusicFields, {
    block: props.block,
    pending: props.pending,
    readOnly: props.readOnly,
    onUpdateData: props.onUpdateData,
    onStagePending: props.onStagePending,
    onClearPending: props.onClearPending,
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
    validation: blockPublishSchemas.link,
    inspector: {
      kind: "custom",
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
          placeholderKey:
            "editor.inspector.workspaceLinkDestinationPlaceholder",
          required: true,
          maxLength: limits.content.destinationChars,
        },
      ],
      component: LinkBlockInspector,
    },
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
    validation: blockPublishSchemas.header,
    inspector: {
      kind: "fields",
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
    },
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
    validation: blockPublishSchemas.text,
    inspector: {
      kind: "fields",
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
    },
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
    validation: blockPublishSchemas.divider,
    inspector: {
      kind: "note",
      fields: [],
      noteKey: "editor.inspector.dividerNote",
    },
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
    validation: blockPublishSchemas.image,
    inspector: {
      kind: "fields",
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
    },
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
    validation: blockPublishSchemas["social-icons"],
    inspector: {
      kind: "custom",
      fields: [
        {
          key: "items",
          kind: "social",
          labelKey: "editor.inspector.socialFieldLabel",
          placeholderKey: "editor.inspector.socialUrlPlaceholder",
          required: true,
        },
      ],
      component: SocialIconsInspector,
    },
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
    validation: blockPublishSchemas.video,
    inspector: {
      kind: "custom",
      fields: [
        {
          key: "url",
          kind: "text",
          labelKey: "editor.inspector.videoUrlLabel",
          placeholderKey: "editor.inspector.videoUrlPlaceholder",
          required: true,
          maxLength: limits.content.destinationChars,
        },
      ],
      component: VideoBlockInspector,
    },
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
    validation: blockPublishSchemas.music,
    inspector: {
      kind: "custom",
      fields: [
        {
          key: "url",
          kind: "text",
          labelKey: "editor.inspector.musicUrlLabel",
          placeholderKey: "editor.inspector.musicUrlPlaceholder",
          required: true,
          maxLength: limits.content.destinationChars,
        },
      ],
      component: MusicBlockInspector,
    },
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
  return Object.keys(REGISTRY).filter(isRegisteredBlockType);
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
  if (!isRegisteredBlockType(type)) {
    throw new TypeError("unregistered block type");
  }
  return REGISTRY[type].createDefault(id);
}

export function validateBlockDraft(block: unknown) {
  return blockDraftSchema.safeParse(block);
}

export function isBlockPublishComplete(block: BlockDraft): boolean {
  if (!isRegisteredBlockType(block.type)) {
    return false;
  }
  return getBlockRegistryEntry(block.type).validation.safeParse(block).success;
}
