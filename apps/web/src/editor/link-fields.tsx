import {
  linkDestinationKind,
  linkDestinationSchema,
  type LinkIcon,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { linkIconKeys, type LinkIconKey } from "@saas/config/link-visuals";
import { ChoicePills, FormField, Input, Switch } from "@saas/ui";
import { curatedLinkIcons, UiIcon } from "@saas/ui/icons";
import { useState, type ReactElement } from "react";
import { z } from "zod";

import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import type { PendingInputEntry } from "./working-copy";

/**
 * Standalone Link block editor fields (D235, T06.05). It owns the Link title,
 * shared four-scheme destination, curated icon or ready thumbnail visual
 * (mutually exclusive), Highlight and web-only Open in new tab controls. It
 * mirrors T06.03's inspector callbacks so the block inspector can mount it
 * without duplicating Link policy.
 */
export interface LinkFieldsProps {
  readonly block: {
    readonly id: string;
    readonly data: LinkData;
  };
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: LinkData,
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
}

interface LinkData {
  readonly title?: string | undefined;
  readonly destination?: string | undefined;
  readonly icon?: LinkIcon | undefined;
  readonly thumbnailAssetId?: string | undefined;
  readonly highlight?: boolean | undefined;
  readonly openInNewTab?: boolean | undefined;
}

type LinkVisualMode = "none" | "icon" | "thumbnail";

const uuidSchema = z.uuid();

const LINK_ICON_LABEL_KEYS: Readonly<Record<LinkIconKey, WebMessageKey>> = {
  link: "editor.inspector.linkIcons.link",
  globe: "editor.inspector.linkIcons.globe",
  envelope: "editor.inspector.linkIcons.envelope",
  "share-network": "editor.inspector.linkIcons.share-network",
  calendar: "editor.inspector.linkIcons.calendar",
  "credit-card": "editor.inspector.linkIcons.credit-card",
  "chart-bar": "editor.inspector.linkIcons.chart-bar",
  "file-text": "editor.inspector.linkIcons.file-text",
  image: "editor.inspector.linkIcons.image",
  users: "editor.inspector.linkIcons.users",
  house: "editor.inspector.linkIcons.house",
  question: "editor.inspector.linkIcons.question",
};

type SetFieldError = (field: string, message: string | null) => void;

interface CommitContext {
  readonly blockId: string;
  readonly getFieldError: (field: string) => string | undefined;
  readonly setFieldError: SetFieldError;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
  readonly onUpdateData: LinkFieldsProps["onUpdateData"];
}

interface SharedFieldProps {
  readonly block: LinkFieldsProps["block"];
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly context: CommitContext;
  readonly translator: WebTranslator;
}

function pendingEntry(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): PendingInputEntry | undefined {
  return pending.find(
    (entry) => entry.blockId === blockId && entry.field === field,
  );
}

function pendingValue(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
): string | undefined {
  return pendingEntry(pending, blockId, field)?.value;
}

function resolvePendingError(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field: string,
  localError: string | undefined,
  validate: (value: string) => string | null,
): string | undefined {
  if (localError !== undefined) {
    return localError;
  }
  const entry = pendingEntry(pending, blockId, field);
  if (entry === undefined) {
    return undefined;
  }
  return entry.error ?? validate(entry.value) ?? undefined;
}

function validateTitle(raw: string, translator: WebTranslator): string | null {
  if (raw.trim().length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (raw.length > limits.text.linkTitle) {
    return translator.format("editor.inspector.fieldTooLong", {
      max: limits.text.linkTitle,
    });
  }
  return null;
}

function validateDestination(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (!linkDestinationSchema.safeParse(trimmed).success) {
    return translator.format("editor.inspector.invalidUrl");
  }
  return null;
}

function validateThumbnailAssetId(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (!uuidSchema.safeParse(trimmed).success) {
    return translator.format("editor.inspector.invalidUuid");
  }
  return null;
}

function commitValidatedField(
  context: CommitContext,
  field: string,
  raw: string,
  error: string | null,
  nextData: LinkData,
): void {
  if (error !== null) {
    context.setFieldError(field, error);
    context.onStagePending({ blockId: context.blockId, field, value: raw });
    return;
  }
  context.setFieldError(field, null);
  context.onClearPending(context.blockId, field);
  context.onUpdateData(
    context.blockId,
    `${context.blockId}:${field}`,
    nextData,
  );
}

function useFieldErrors(blockId: string): {
  readonly getFieldError: (field: string) => string | undefined;
  readonly setFieldError: SetFieldError;
} {
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const errorKey = (field: string): string => `${blockId}:${field}`;
  const getFieldError = (field: string): string | undefined =>
    errors[errorKey(field)];
  const setFieldError: SetFieldError = (field, message) => {
    setErrors((previous) => {
      const key = errorKey(field);
      if (message === null) {
        if (!(key in previous)) {
          return previous;
        }
        const next = { ...previous };
        delete next[key];
        return next;
      }
      return { ...previous, [key]: message };
    });
  };
  return { getFieldError, setFieldError };
}

function LinkTitleField({
  block,
  pending,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const value =
    pendingValue(pending, block.id, "title") ?? block.data.title ?? "";
  const error = resolvePendingError(
    pending,
    block.id,
    "title",
    context.getFieldError("title"),
    (raw) => validateTitle(raw, translator),
  );
  return (
    <FormField
      label={translator.format("editor.inspector.linkTitleLabel")}
      error={error}
      required
    >
      <Input
        value={value}
        disabled={readOnly}
        maxLength={limits.text.linkTitle}
        placeholder={translator.format("editor.inspector.linkTitlePlaceholder")}
        onChange={(event) => {
          const raw = event.target.value;
          commitValidatedField(
            context,
            "title",
            raw,
            validateTitle(raw, translator),
            { ...block.data, title: raw },
          );
        }}
      />
    </FormField>
  );
}

function LinkDestinationField({
  block,
  pending,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const value =
    pendingValue(pending, block.id, "destination") ??
    block.data.destination ??
    "";
  const error = resolvePendingError(
    pending,
    block.id,
    "destination",
    context.getFieldError("destination"),
    (raw) => validateDestination(raw, translator),
  );
  return (
    <FormField
      label={translator.format("editor.inspector.linkDestinationLabel")}
      error={error}
      required
    >
      <Input
        value={value}
        disabled={readOnly}
        maxLength={limits.content.destinationChars}
        placeholder={translator.format(
          "editor.inspector.linkDestinationPlaceholder",
        )}
        onChange={(event) => {
          const raw = event.target.value;
          const trimmed = raw.trim();
          const kind = linkDestinationKind(trimmed);
          const nextOpenInNewTab =
            kind === "web" || block.data.openInNewTab !== true
              ? block.data.openInNewTab
              : false;
          commitValidatedField(
            context,
            "destination",
            raw,
            validateDestination(raw, translator),
            {
              ...block.data,
              destination: trimmed,
              openInNewTab: nextOpenInNewTab,
            },
          );
        }}
      />
    </FormField>
  );
}

function resolveVisualMode(
  block: LinkFieldsProps["block"],
  thumbnailBlockId: string | null,
): LinkVisualMode {
  if (block.data.icon !== undefined) {
    return "icon";
  }
  if (
    block.data.thumbnailAssetId !== undefined ||
    thumbnailBlockId === block.id
  ) {
    return "thumbnail";
  }
  return "none";
}

function applyVisualMode(
  nextMode: LinkVisualMode,
  currentMode: LinkVisualMode,
  block: LinkFieldsProps["block"],
  context: CommitContext,
  setThumbnailBlockId: (blockId: string | null) => void,
): void {
  if (nextMode === currentMode) {
    return;
  }
  context.setFieldError("thumbnailAssetId", null);
  if (nextMode === "none") {
    setThumbnailBlockId(null);
    context.onClearPending(block.id, "icon");
    context.onClearPending(block.id, "thumbnailAssetId");
    context.onUpdateData(block.id, `${block.id}:visual`, {
      ...block.data,
      icon: undefined,
      thumbnailAssetId: undefined,
    });
    return;
  }
  if (nextMode === "icon") {
    setThumbnailBlockId(null);
    context.onClearPending(block.id, "thumbnailAssetId");
    context.onUpdateData(block.id, `${block.id}:visual`, {
      ...block.data,
      icon: block.data.icon ?? "link",
      thumbnailAssetId: undefined,
    });
    return;
  }
  setThumbnailBlockId(block.id);
  context.onClearPending(block.id, "icon");
  context.onUpdateData(block.id, `${block.id}:visual`, {
    ...block.data,
    icon: undefined,
  });
}

function VisualModePills({
  visualMode,
  readOnly,
  translator,
  onChoose,
}: {
  readonly visualMode: LinkVisualMode;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
  readonly onChoose: (mode: LinkVisualMode) => void;
}): ReactElement {
  const label = translator.format("editor.inspector.linkVisualLabel");
  const options = [
    {
      value: "none" as const,
      label: translator.format("editor.inspector.linkVisualNone"),
      disabled: readOnly,
    },
    {
      value: "icon" as const,
      label: translator.format("editor.inspector.linkVisualIcon"),
      disabled: readOnly,
    },
    {
      value: "thumbnail" as const,
      label: translator.format("editor.inspector.linkVisualThumbnail"),
      disabled: readOnly,
    },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-control font-semibold text-ink">{label}</p>
      <ChoicePills<LinkVisualMode>
        label={label}
        value={visualMode}
        onValueChange={onChoose}
        options={options}
        variant="segment"
      />
    </div>
  );
}

function IconPicker({
  block,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const label = translator.format("editor.inspector.linkIconLabel");
  const options = linkIconKeys.map((key) => ({
    value: key,
    label: translator.format(LINK_ICON_LABEL_KEYS[key]),
    icon: <UiIcon icon={curatedLinkIcons[key]} size={16} />,
    disabled: readOnly,
  }));
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-control font-semibold text-ink">{label}</p>
      <ChoicePills<LinkIconKey>
        label={label}
        value={block.data.icon ?? "link"}
        onValueChange={(key) => {
          context.onClearPending(block.id, "thumbnailAssetId");
          context.onUpdateData(block.id, `${block.id}:icon`, {
            ...block.data,
            icon: key,
            thumbnailAssetId: undefined,
          });
        }}
        options={options}
      />
    </div>
  );
}

function ThumbnailField({
  block,
  pending,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const value =
    pendingValue(pending, block.id, "thumbnailAssetId") ??
    block.data.thumbnailAssetId ??
    "";
  const error = resolvePendingError(
    pending,
    block.id,
    "thumbnailAssetId",
    context.getFieldError("thumbnailAssetId"),
    (raw) => validateThumbnailAssetId(raw, translator),
  );
  return (
    <FormField
      label={translator.format("editor.inspector.linkThumbnailAssetIdLabel")}
      error={error}
      required
    >
      <Input
        value={value}
        disabled={readOnly}
        placeholder={translator.format(
          "editor.inspector.linkThumbnailAssetIdPlaceholder",
        )}
        onChange={(event) => {
          const raw = event.target.value;
          commitValidatedField(
            context,
            "thumbnailAssetId",
            raw,
            validateThumbnailAssetId(raw, translator),
            { ...block.data, icon: undefined, thumbnailAssetId: raw.trim() },
          );
        }}
      />
    </FormField>
  );
}

function SelectedVisualStatus({
  block,
  translator,
}: {
  readonly block: LinkFieldsProps["block"];
  readonly translator: WebTranslator;
}): ReactElement {
  const previewIconName =
    block.data.icon === undefined
      ? ""
      : translator.format(LINK_ICON_LABEL_KEYS[block.data.icon]);
  return (
    <div role="status" className="flex items-center gap-2 text-help text-muted">
      <span>
        {translator.format("editor.inspector.linkSelectedVisualLabel")}:
      </span>
      {block.data.icon !== undefined ? (
        <>
          <UiIcon icon={curatedLinkIcons[block.data.icon]} size={16} />
          <span>
            {translator.format("editor.inspector.linkVisualPreviewIcon", {
              name: previewIconName,
            })}
          </span>
        </>
      ) : block.data.thumbnailAssetId !== undefined ? (
        <span>
          {translator.format("editor.inspector.linkVisualPreviewThumbnail", {
            id: block.data.thumbnailAssetId,
          })}
        </span>
      ) : (
        <span>
          {translator.format("editor.inspector.linkVisualPreviewPending")}
        </span>
      )}
    </div>
  );
}

function LinkVisualPicker({
  block,
  pending,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const [thumbnailBlockId, setThumbnailBlockId] = useState<string | null>(null);
  const visualMode = resolveVisualMode(block, thumbnailBlockId);
  return (
    <>
      <VisualModePills
        visualMode={visualMode}
        readOnly={readOnly}
        translator={translator}
        onChoose={(nextMode) => {
          applyVisualMode(
            nextMode,
            visualMode,
            block,
            context,
            setThumbnailBlockId,
          );
        }}
      />
      {visualMode === "icon" ? (
        <IconPicker
          block={block}
          pending={pending}
          readOnly={readOnly}
          context={context}
          translator={translator}
        />
      ) : null}
      {visualMode === "thumbnail" ? (
        <ThumbnailField
          block={block}
          pending={pending}
          readOnly={readOnly}
          context={context}
          translator={translator}
        />
      ) : null}
      {visualMode !== "none" ? (
        <SelectedVisualStatus block={block} translator={translator} />
      ) : null}
    </>
  );
}

function LinkBehaviorFields({
  block,
  pending,
  readOnly,
  context,
  translator,
}: SharedFieldProps): ReactElement {
  const destination =
    pendingValue(pending, block.id, "destination") ??
    block.data.destination ??
    "";
  const parsedDestination = linkDestinationSchema.safeParse(destination.trim());
  const offersNewTab =
    parsedDestination.success &&
    linkDestinationKind(parsedDestination.data) === "web";
  return (
    <>
      <Switch
        checked={block.data.highlight ?? false}
        onCheckedChange={(checked) => {
          context.onUpdateData(block.id, `${block.id}:highlight`, {
            ...block.data,
            highlight: checked,
          });
        }}
        disabled={readOnly}
        label={translator.format("editor.inspector.linkHighlightLabel")}
        description={translator.format("editor.inspector.linkHighlightHelp")}
      />
      {offersNewTab ? (
        <Switch
          checked={block.data.openInNewTab ?? false}
          onCheckedChange={(checked) => {
            context.onUpdateData(block.id, `${block.id}:openInNewTab`, {
              ...block.data,
              openInNewTab: checked,
            });
          }}
          disabled={readOnly}
          label={translator.format("editor.inspector.linkOpenInNewTabLabel")}
          description={translator.format(
            "editor.inspector.linkOpenInNewTabHelp",
          )}
        />
      ) : (
        <p className="text-help text-muted">
          {translator.format("editor.inspector.linkOpenInNewTabWebOnly")}
        </p>
      )}
    </>
  );
}

export function LinkFields(props: LinkFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const { getFieldError, setFieldError } = useFieldErrors(props.block.id);
  const context: CommitContext = {
    blockId: props.block.id,
    getFieldError,
    setFieldError,
    onStagePending: props.onStagePending,
    onClearPending: props.onClearPending,
    onUpdateData: props.onUpdateData,
  };
  const shared: SharedFieldProps = {
    block: props.block,
    pending: props.pending,
    readOnly: props.readOnly,
    context,
    translator,
  };
  return (
    <div className="space-y-4">
      <LinkTitleField {...shared} />
      <LinkDestinationField {...shared} />
      <LinkVisualPicker {...shared} />
      <LinkBehaviorFields {...shared} />
    </div>
  );
}
