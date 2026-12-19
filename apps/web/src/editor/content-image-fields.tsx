import {
  imageCropRatioSchema,
  imageRoleSchema,
  type ImageCropRatio,
  type ImageFocalPoint,
  type ImageRole,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { ChoicePills } from "@saas/ui";
import { z } from "zod";
import type { ReactElement } from "react";

import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import type { ImageBlockDraft } from "./content-blocks";
import { normalizeImageDestination } from "./content-blocks";
import {
  ContentInput,
  ContentSelect,
  FOCAL_STEP,
  SectionLabel,
  hasPending,
  pendingValue,
  validateMaxLength,
  withoutKey,
  type BlockFieldsProps,
} from "./content-fields-common";

/**
 * Image inspector fields (T06.06, D235, D238): a ready owned asset, an
 * explicit meaningful/decorative choice with alt policy, a per-placement crop
 * ratio and optional focal point, an optional caption and one shared-rule link
 * destination. A meaningful image without alt stays a valid draft and fails
 * publish readiness; decorative images store `alt: ""`.
 */

export interface ImageAssetOption {
  readonly id: string;
  readonly label?: string | undefined;
  readonly alt?: string | undefined;
}

export interface ImageFieldsProps extends BlockFieldsProps<ImageBlockDraft> {
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
}

interface ImageSectionProps extends BlockFieldsProps<ImageBlockDraft> {}

type FocalCheck =
  | { readonly ok: true; readonly focalPoint?: ImageFocalPoint | undefined }
  | { readonly ok: false; readonly messageKey: FocalErrorKey };

type FocalErrorKey =
  | "editor.content.image.focalBoth"
  | "editor.content.image.focalInvalid"
  | "editor.content.image.focalRange";

const uuidSchema = z.uuid();

function focalErrorText(
  check: FocalCheck,
  translator: WebTranslator,
): string | null {
  return check.ok ? null : translator.format(check.messageKey);
}

function checkFocalPair(xRaw: string, yRaw: string): FocalCheck {
  const xBlank = xRaw.trim().length === 0;
  const yBlank = yRaw.trim().length === 0;
  if (xBlank && yBlank) {
    return { ok: true, focalPoint: undefined };
  }
  if (xBlank || yBlank) {
    return { ok: false, messageKey: "editor.content.image.focalBoth" };
  }
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, messageKey: "editor.content.image.focalInvalid" };
  }
  if (x < 0 || x > 1 || y < 0 || y > 1) {
    return { ok: false, messageKey: "editor.content.image.focalRange" };
  }
  return { ok: true, focalPoint: { x, y } };
}

const CROP_RATIO_LABEL_KEYS: Readonly<Record<ImageCropRatio, WebMessageKey>> = {
  original: "editor.content.image.cropOriginal",
  "1:1": "editor.content.image.cropSquare",
  "4:5": "editor.content.image.cropPortrait",
  "16:9": "editor.content.image.cropLandscape",
};

function altLengthError(raw: string, translator: WebTranslator): string | null {
  return validateMaxLength(raw.trim(), limits.content.imageAlt, translator);
}

function captionLengthError(
  raw: string,
  translator: WebTranslator,
): string | null {
  return validateMaxLength(raw.trim(), limits.content.imageCaption, translator);
}

function assetErrorText(raw: string, translator: WebTranslator): string | null {
  if (raw.trim().length === 0) {
    return translator.format("editor.content.image.assetRequired");
  }
  return uuidSchema.safeParse(raw.trim()).success
    ? null
    : translator.format("editor.content.image.invalidAsset");
}

function imageAssetOptions(
  readyAssets: readonly ImageAssetOption[],
  data: ImageBlockDraft["data"],
  assetRaw: string,
): ReadonlyArray<{ readonly value: string; readonly label: string }> {
  const known = readyAssets.some((asset) => asset.id === data.assetId);
  const rawKnown = readyAssets.some((asset) => asset.id === assetRaw);
  return [
    ...readyAssets.map((asset) => ({
      value: asset.id,
      label: asset.label ?? asset.alt ?? asset.id,
    })),
    ...(data.assetId !== undefined && !known
      ? [{ value: data.assetId, label: data.assetId }]
      : []),
    ...(assetRaw.length > 0 && assetRaw !== data.assetId && !rawKnown
      ? [{ value: assetRaw, label: assetRaw }]
      : []),
  ];
}

function commitImageAsset(
  props: ImageSectionProps,
  next: string,
  matched: ImageAssetOption | undefined,
): void {
  const { block, pending, onUpdateData, onStagePending, onClearPending } =
    props;
  const data = block.data;
  const trimmed = next.trim();
  if (trimmed.length === 0) {
    onUpdateData(block.id, `${block.id}:assetId`, withoutKey(data, "assetId"));
    onClearPending(block.id, "assetId");
    return;
  }
  if (!uuidSchema.safeParse(trimmed).success) {
    onStagePending({ blockId: block.id, field: "assetId", value: next });
    return;
  }
  const decorative = (data.role ?? "meaningful") === "decorative";
  const currentAlt = pendingValue(pending, block.id, "alt") ?? data.alt ?? "";
  const matchedAlt = matched?.alt?.trim() ?? "";
  const autofillAlt =
    !decorative && currentAlt.trim().length === 0 && matchedAlt.length > 0;
  const nextData: ImageBlockDraft["data"] = autofillAlt
    ? { ...data, assetId: trimmed, alt: matchedAlt }
    : { ...data, assetId: trimmed };
  onUpdateData(block.id, `${block.id}:assetId`, nextData);
  onClearPending(block.id, "assetId");
  if (autofillAlt) {
    onClearPending(block.id, "alt");
  }
}

function setImageRole(props: ImageSectionProps, value: ImageRole): void {
  const { block, onUpdateData, onClearPending } = props;
  const data = block.data;
  if (value === "decorative") {
    onUpdateData(block.id, `${block.id}:role`, {
      ...data,
      role: "decorative",
      alt: "",
    });
    onClearPending(block.id, "alt");
    return;
  }
  const meaningful = { ...data, role: "meaningful" as const };
  const nextData =
    meaningful.alt === "" ? withoutKey(meaningful, "alt") : meaningful;
  onUpdateData(block.id, `${block.id}:role`, nextData);
  onClearPending(block.id, "alt");
}

function commitImageAlt(
  props: ImageSectionProps,
  next: string,
  translator: WebTranslator,
): void {
  const { block, onUpdateData, onStagePending, onClearPending } = props;
  if (altLengthError(next, translator) !== null) {
    onStagePending({ blockId: block.id, field: "alt", value: next });
    return;
  }
  const meaningful: ImageBlockDraft["data"] = {
    ...block.data,
    role: "meaningful",
  };
  const nextData: ImageBlockDraft["data"] =
    next.trim().length === 0
      ? withoutKey(meaningful, "alt")
      : { ...meaningful, alt: next };
  onUpdateData(block.id, `${block.id}:alt`, nextData);
  onClearPending(block.id, "alt");
}

function commitImageCaption(
  props: ImageSectionProps,
  next: string,
  translator: WebTranslator,
): void {
  const { block, onUpdateData, onStagePending, onClearPending } = props;
  if (captionLengthError(next, translator) !== null) {
    onStagePending({ blockId: block.id, field: "caption", value: next });
    return;
  }
  const nextData: ImageBlockDraft["data"] =
    next.trim().length === 0
      ? withoutKey(block.data, "caption")
      : { ...block.data, caption: next };
  onUpdateData(block.id, `${block.id}:caption`, nextData);
  onClearPending(block.id, "caption");
}

function commitImageFocal(
  props: ImageSectionProps,
  field: "crop.focalX" | "crop.focalY",
  nextX: string,
  nextY: string,
): void {
  const { block, onUpdateData, onStagePending, onClearPending } = props;
  const check = checkFocalPair(nextX, nextY);
  if (!check.ok) {
    onStagePending({
      blockId: block.id,
      field,
      value: field === "crop.focalX" ? nextX : nextY,
    });
    return;
  }
  const ratio = block.data.crop?.ratio ?? "original";
  const nextCrop =
    check.focalPoint === undefined
      ? { ratio }
      : { ratio, focalPoint: check.focalPoint };
  onUpdateData(block.id, `${block.id}:crop`, { ...block.data, crop: nextCrop });
  onClearPending(block.id, "crop.focalX");
  onClearPending(block.id, "crop.focalY");
}

function commitImageRatio(
  props: ImageSectionProps,
  nextRatio: ImageCropRatio,
): void {
  const { block, onUpdateData } = props;
  const focal = block.data.crop?.focalPoint;
  const nextCrop =
    focal === undefined
      ? { ratio: nextRatio }
      : { ratio: nextRatio, focalPoint: focal };
  onUpdateData(block.id, `${block.id}:crop`, {
    ...block.data,
    crop: nextCrop,
  });
}

function commitImageDestination(props: ImageSectionProps, next: string): void {
  const { block, onUpdateData, onStagePending, onClearPending } = props;
  const normalized = normalizeImageDestination(next);
  if (normalized === null) {
    onStagePending({ blockId: block.id, field: "destination", value: next });
    return;
  }
  const nextData: ImageBlockDraft["data"] =
    normalized === undefined
      ? withoutKey(block.data, "destination")
      : { ...block.data, destination: normalized };
  onUpdateData(block.id, `${block.id}:destination`, nextData);
  onClearPending(block.id, "destination");
}

function ImageAssetInput(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const assetRaw =
    pendingValue(pending, block.id, "assetId") ?? block.data.assetId ?? "";
  return (
    <ContentInput
      label={translator.format("editor.content.image.assetIdLabel")}
      value={assetRaw}
      error={assetErrorText(assetRaw, translator)}
      placeholder={translator.format("editor.content.image.assetIdPlaceholder")}
      required
      readOnly={readOnly}
      onChange={(next) => {
        commitImageAsset(props, next, undefined);
      }}
    />
  );
}

function ImageAssetSelect(
  props: ImageSectionProps & {
    readonly readyAssets: readonly ImageAssetOption[];
  },
): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly, readyAssets } = props;
  const assetRaw =
    pendingValue(pending, block.id, "assetId") ?? block.data.assetId ?? "";
  return (
    <>
      <ContentSelect
        label={translator.format("editor.content.image.assetLabel")}
        value={assetRaw}
        options={imageAssetOptions(readyAssets, block.data, assetRaw)}
        placeholder={translator.format("editor.content.image.assetPlaceholder")}
        required
        readOnly={readOnly}
        error={assetErrorText(assetRaw, translator)}
        onChange={(next) => {
          commitImageAsset(
            props,
            next,
            readyAssets.find((asset) => asset.id === next),
          );
        }}
      />
      {readyAssets.length === 0 ? (
        <p className="text-help text-muted">
          {translator.format("editor.content.image.noAssets")}
        </p>
      ) : null}
    </>
  );
}

function ImagePurposePicker(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const role: ImageRole = props.block.data.role ?? "meaningful";
  return (
    <div className="flex flex-col gap-1.5">
      <SectionLabel>
        {translator.format("editor.content.image.purposeLabel")}
      </SectionLabel>
      <ChoicePills<ImageRole>
        label={translator.format("editor.content.image.purposeLabel")}
        value={role}
        onValueChange={(value) => {
          setImageRole(props, value);
        }}
        options={imageRoleSchema.options.map((option) => ({
          value: option,
          label: translator.format(
            option === "decorative"
              ? "editor.content.image.purposeDecorative"
              : "editor.content.image.purposeMeaningful",
          ),
          disabled: props.readOnly,
        }))}
        variant="segment"
      />
    </div>
  );
}

function ImageAltField(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const decorative = (block.data.role ?? "meaningful") === "decorative";
  if (decorative) {
    return (
      <p className="text-help text-muted">
        {translator.format("editor.content.image.decorativeHelp")}
      </p>
    );
  }
  const altRaw = pendingValue(pending, block.id, "alt") ?? block.data.alt ?? "";
  const altError =
    altRaw.trim().length === 0
      ? translator.format("editor.content.image.altRequired")
      : altLengthError(altRaw, translator);
  return (
    <ContentInput
      label={translator.format("editor.content.image.altLabel")}
      value={altRaw}
      error={altError}
      placeholder={translator.format("editor.content.image.altPlaceholder")}
      required
      readOnly={readOnly}
      maxLength={limits.content.imageAlt}
      onChange={(next) => {
        commitImageAlt(props, next, translator);
      }}
    />
  );
}

function ImageCaptionField(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const captionRaw =
    pendingValue(pending, block.id, "caption") ?? block.data.caption ?? "";
  return (
    <ContentInput
      label={translator.format("editor.content.image.captionLabel")}
      value={captionRaw}
      error={captionLengthError(captionRaw, translator)}
      placeholder={translator.format("editor.content.image.captionPlaceholder")}
      readOnly={readOnly}
      maxLength={limits.content.imageCaption}
      onChange={(next) => {
        commitImageCaption(props, next, translator);
      }}
    />
  );
}

function ImageCropPicker(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const ratio: ImageCropRatio = props.block.data.crop?.ratio ?? "original";
  return (
    <div className="flex flex-col gap-1.5">
      <SectionLabel>
        {translator.format("editor.content.image.cropLabel")}
      </SectionLabel>
      <ChoicePills<ImageCropRatio>
        label={translator.format("editor.content.image.cropLabel")}
        value={ratio}
        onValueChange={(value) => {
          commitImageRatio(props, value);
        }}
        options={imageCropRatioSchema.options.map((option) => ({
          value: option,
          label: translator.format(CROP_RATIO_LABEL_KEYS[option]),
          disabled: props.readOnly,
        }))}
        variant="segment"
      />
    </div>
  );
}

function FocalInput({
  label,
  value,
  error,
  hint,
  readOnly,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly error: string | null;
  readonly hint?: string | undefined;
  readonly readOnly: boolean;
  readonly onChange: (next: string) => void;
}): ReactElement {
  return (
    <ContentInput
      label={label}
      value={value}
      error={error}
      hint={hint}
      readOnly={readOnly}
      type="number"
      inputMode="decimal"
      min={0}
      max={1}
      step={FOCAL_STEP}
      onChange={onChange}
    />
  );
}

function ImageFocalFields(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const focal = block.data.crop?.focalPoint;
  const xRaw =
    pendingValue(pending, block.id, "crop.focalX") ??
    (focal === undefined ? "" : String(focal.x));
  const yRaw =
    pendingValue(pending, block.id, "crop.focalY") ??
    (focal === undefined ? "" : String(focal.y));
  const check = checkFocalPair(xRaw, yRaw);
  const xError = hasPending(pending, block.id, "crop.focalX")
    ? focalErrorText(check, translator)
    : null;
  const yError = hasPending(pending, block.id, "crop.focalY")
    ? focalErrorText(check, translator)
    : null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FocalInput
        label={translator.format("editor.content.image.focalXLabel")}
        value={xRaw}
        error={xError}
        hint={translator.format("editor.content.image.focalHelp")}
        readOnly={readOnly}
        onChange={(next) => {
          commitImageFocal(props, "crop.focalX", next, yRaw);
        }}
      />
      <FocalInput
        label={translator.format("editor.content.image.focalYLabel")}
        value={yRaw}
        error={yError}
        readOnly={readOnly}
        onChange={(next) => {
          commitImageFocal(props, "crop.focalY", xRaw, next);
        }}
      />
    </div>
  );
}

function ImageDestinationField(props: ImageSectionProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const destinationRaw =
    pendingValue(pending, block.id, "destination") ??
    block.data.destination ??
    "";
  return (
    <ContentInput
      label={translator.format("editor.content.image.destinationLabel")}
      value={destinationRaw}
      error={
        normalizeImageDestination(destinationRaw) === null
          ? translator.format("editor.content.image.invalidDestination")
          : null
      }
      placeholder={translator.format(
        "editor.content.image.destinationPlaceholder",
      )}
      readOnly={readOnly}
      maxLength={limits.content.destinationChars}
      onChange={(next) => {
        commitImageDestination(props, next);
      }}
    />
  );
}

export function ImageFields({
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
  readyAssets,
}: ImageFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const common: ImageSectionProps = {
    block,
    pending,
    readOnly,
    onUpdateData,
    onStagePending,
    onClearPending,
  };
  return (
    <div className="space-y-4">
      <p className="text-help text-muted">
        {translator.format("editor.content.image.note")}
      </p>
      {readyAssets === undefined ? (
        <ImageAssetInput {...common} />
      ) : (
        <ImageAssetSelect {...common} readyAssets={readyAssets} />
      )}
      <ImagePurposePicker {...common} />
      <ImageAltField {...common} />
      <ImageCaptionField {...common} />
      <ImageCropPicker {...common} />
      <ImageFocalFields {...common} />
      <ImageDestinationField {...common} />
    </div>
  );
}
