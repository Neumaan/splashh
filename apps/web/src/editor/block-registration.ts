import type {
  blockDraftSchemas,
  blockPublishSchemas,
  BlockDraft,
  BlockType,
} from "@saas/api-contract";
import type {
  LinkMode,
  MediaPresentation,
  RendererLabels,
} from "@saas/page-renderer";
import type { Icon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import type { WebMessageKey } from "../lib/i18n";
import type { LinkPreviewPort } from "./link-preview";
import type { LinkSafetyUiContext } from "./link-safety";
import type { MediaPickerRenderer } from "./media-picker";
import type { QrDownloadPort } from "./qr-download";
import type { PendingInputEntry } from "./working-copy";

/**
 * The typed block-registration contract (D229, T06.09). A block type is
 * picker-visible only when it is registered with all four requirements:
 *
 * 1. schema — its strict draft schema from `@saas/api-contract`;
 * 2. validation — its strict publish schema from `@saas/api-contract`;
 * 3. inspector — the field/note/custom inspector that edits its data;
 * 4. renderer — the shared renderer entry that presents its public output.
 *
 * Contract growth types (Newsletter, Quiz, Booking, Contact) stay absent from
 * both schema maps and this registry until their owning spec delivers the
 * complete slice. Adding a contract type without a complete registration is a
 * type error, and the picker lists only registered entries.
 */

export interface BlockRenderContext {
  readonly links: LinkMode;
  readonly labels: RendererLabels;
  readonly media?: MediaPresentation | undefined;
}

export type BlockFieldKind =
  "text" | "textarea" | "destination" | "uuid" | "social";

export interface BlockFieldMetadata {
  readonly key: string;
  readonly kind: BlockFieldKind;
  readonly labelKey: WebMessageKey;
  readonly placeholderKey: WebMessageKey;
  readonly hintKey?: WebMessageKey | undefined;
  readonly required: boolean;
  readonly maxLength?: number | undefined;
}

export interface BlockInspectorFieldsProps {
  readonly block: BlockDraft;
  readonly pageId?: string | undefined;
  readonly qrPort?: QrDownloadPort | undefined;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly mediaPicker?: MediaPickerRenderer | undefined;
  readonly linkPreviewPort?: LinkPreviewPort | undefined;
  readonly linkSafety?: LinkSafetyUiContext | undefined;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: BlockDraft["data"],
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

export type BlockInspectorRegistration =
  | {
      readonly kind: "fields";
      readonly fields: readonly BlockFieldMetadata[];
    }
  | {
      readonly kind: "note";
      readonly fields: readonly BlockFieldMetadata[];
      readonly noteKey: WebMessageKey;
    }
  | {
      readonly kind: "custom";
      readonly fields: readonly BlockFieldMetadata[];
      readonly component: (props: BlockInspectorFieldsProps) => ReactElement;
    };

export type BlockRenderer<T extends BlockType> = (
  block: Extract<BlockDraft, { type: T }>,
  ctx: BlockRenderContext,
) => ReactElement | null;

export interface BlockRegistrationRequirements<T extends BlockType> {
  readonly schema: (typeof blockDraftSchemas)[T];
  readonly validation: (typeof blockPublishSchemas)[T];
  readonly inspector: BlockInspectorRegistration;
  readonly render: BlockRenderer<T>;
}

export interface BlockRegistryEntry<
  T extends BlockType = BlockType,
> extends BlockRegistrationRequirements<T> {
  readonly type: T;
  readonly labelKey: WebMessageKey;
  readonly descriptionKey: WebMessageKey;
  readonly icon: Icon;
  readonly createDefault: (id: string) => Extract<BlockDraft, { type: T }>;
}
