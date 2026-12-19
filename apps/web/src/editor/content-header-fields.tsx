import { ChoicePills } from "@saas/ui";
import type { ReactElement } from "react";

import { limits } from "@saas/config/limits";

import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import type { DividerBlockDraft, HeaderBlockDraft } from "./content-blocks";
import {
  ContentInput,
  SectionLabel,
  commitField,
  firstError,
  pendingValue,
  validateMaxLength,
  validateRequired,
  type BlockFieldsProps,
  type PlacementHandlers,
} from "./content-fields-common";

/**
 * Header and Divider inspector fields (T06.06, D234): the repeatable Header is
 * an `h2` source with text and block alignment, and Divider exposes no content
 * fields because its base appearance is fixed.
 */

export interface HeaderFieldsProps
  extends BlockFieldsProps<HeaderBlockDraft>, PlacementHandlers {}

export interface DividerFieldsProps extends BlockFieldsProps<DividerBlockDraft> {}

type HeaderAlignment = "left" | "center" | "right";

const HEADER_ALIGNMENTS: ReadonlyArray<{
  readonly value: HeaderAlignment;
  readonly labelKey: WebMessageKey;
}> = [
  { value: "left", labelKey: "editor.content.header.alignLeft" },
  { value: "center", labelKey: "editor.content.header.alignCenter" },
  { value: "right", labelKey: "editor.content.header.alignRight" },
];

function headerTextError(
  raw: string,
  translator: WebTranslator,
): string | null {
  return firstError(
    validateRequired(raw, translator),
    validateMaxLength(raw, limits.content.header, translator),
  );
}

function AlignmentPicker({
  blockId,
  alignment,
  readOnly,
  onUpdatePlacement,
}: {
  readonly blockId: string;
  readonly alignment: HeaderAlignment;
  readonly readOnly: boolean;
  readonly onUpdatePlacement: HeaderFieldsProps["onUpdatePlacement"];
}): ReactElement {
  const translator = useWebTranslator();
  const disabled = readOnly || onUpdatePlacement === undefined;
  return (
    <ChoicePills<HeaderAlignment>
      label={translator.format("editor.content.header.alignmentLabel")}
      value={alignment}
      onValueChange={(value) => {
        onUpdatePlacement?.(blockId, { alignment: value });
      }}
      options={HEADER_ALIGNMENTS.map((option) => ({
        value: option.value,
        label: translator.format(option.labelKey),
        disabled,
      }))}
      variant="segment"
    />
  );
}

export function HeaderFields({
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
  onUpdatePlacement,
}: HeaderFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const raw = pendingValue(pending, block.id, "text") ?? block.data.text ?? "";
  const error = headerTextError(raw, translator);
  const alignment = block.placement.alignment ?? "left";
  return (
    <div className="space-y-4">
      <ContentInput
        label={translator.format("editor.content.header.textLabel")}
        value={raw}
        error={error}
        placeholder={translator.format("editor.content.header.textPlaceholder")}
        required
        readOnly={readOnly}
        maxLength={limits.content.header}
        onChange={(next) => {
          commitField(
            { pending, readOnly, onUpdateData, onStagePending, onClearPending },
            block.id,
            "text",
            next,
            headerTextError(next, translator),
            { ...block.data, text: next },
          );
        }}
      />
      <div className="flex flex-col gap-1.5">
        <SectionLabel>
          {translator.format("editor.content.header.alignmentLabel")}
        </SectionLabel>
        <AlignmentPicker
          blockId={block.id}
          alignment={alignment}
          readOnly={readOnly}
          onUpdatePlacement={onUpdatePlacement}
        />
      </div>
    </div>
  );
}

export function DividerFields(_props: DividerFieldsProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <p className="text-help text-muted">
      {translator.format("editor.content.divider.note")}
    </p>
  );
}
