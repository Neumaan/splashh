import type { BlockPlacement } from "@saas/api-contract";
import type { ReactElement } from "react";

import type { ContentBlockDraft } from "./content-blocks";
import type { ContentFieldHandlers } from "./content-fields-common";
import { DividerFields, HeaderFields } from "./content-header-fields";
import { ImageFields, type ImageAssetOption } from "./content-image-fields";
import { SocialIconsFields } from "./content-social-fields";
import { TextFields } from "./content-text-fields";

/**
 * Mount point for the T06.06 content block inspector forms (Header, Text,
 * Divider, Image, Social icons). The T06.03 inspector renders this component
 * for the five content types; every bound, destination rule and pending-input
 * behavior comes from the shared contract and `@saas/config`.
 */

export type { ImageAssetOption };

export interface ContentFieldsProps extends ContentFieldHandlers {
  readonly block: ContentBlockDraft;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly onUpdatePlacement?:
    ((blockId: string, patch: Partial<BlockPlacement>) => void) | undefined;
}

export function ContentFields({
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
  readyAssets,
  onUpdatePlacement,
}: ContentFieldsProps): ReactElement {
  const common = {
    pending,
    readOnly,
    onUpdateData,
    onStagePending,
    onClearPending,
  };
  switch (block.type) {
    case "header":
      return (
        <HeaderFields
          {...common}
          block={block}
          onUpdatePlacement={onUpdatePlacement}
        />
      );
    case "text":
      return <TextFields {...common} block={block} />;
    case "divider":
      return <DividerFields {...common} block={block} />;
    case "image":
      return (
        <ImageFields {...common} block={block} readyAssets={readyAssets} />
      );
    case "social-icons":
      return <SocialIconsFields {...common} block={block} />;
    default:
      throw new TypeError("unreachable content block type");
  }
}
