import {
  blockAssetIdSchema,
  linkDestinationSchema,
  shareUrlSchema,
  socialNetworkSchema,
  type BlockDraft,
  type BlockVisibility,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  Separator,
  Switch,
  Textarea,
} from "@saas/ui";
import { Copy, Plus, Trash, UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import {
  getBlockRegistryEntry,
  type BlockFieldMetadata,
} from "./block-registry";
import type { ScheduleValidationError } from "./block-commands";
import type { MediaPickerRenderer } from "./media-picker";
import { formatScheduleForZone, parseScheduleInstant } from "./schedule";
import { pendingEntry, pendingFieldValue } from "./validation";
import type { PendingInputEntry } from "./working-copy";

export interface BlockInspectorProps {
  readonly block: BlockDraft | null;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly visibilityError: "pin-limit" | ScheduleValidationError | null;
  readonly timeZone: string;
  readonly mediaPicker?: MediaPickerRenderer | undefined;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: BlockDraft["data"],
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
  readonly onUpdateVisibility: (
    blockId: string,
    patch: Partial<BlockVisibility>,
  ) => "pin-limit" | ScheduleValidationError | null;
  readonly onDuplicate: (blockId: string) => void;
  readonly onRemove: (blockId: string) => void;
}

interface FieldCommitInput {
  readonly block: BlockDraft;
  readonly field: BlockFieldMetadata;
  readonly raw: string;
  readonly translator: WebTranslator;
  readonly onUpdateData: BlockInspectorProps["onUpdateData"];
  readonly onStagePending: BlockInspectorProps["onStagePending"];
  readonly onClearPending: BlockInspectorProps["onClearPending"];
}

function textFromNodes(block: Extract<BlockDraft, { type: "text" }>): string {
  const first = block.data.nodes?.[0];
  if (first?.type !== "paragraph") {
    return "";
  }
  const run = first.children[0];
  return run?.type === "text" ? run.value : "";
}

function readFieldValue(block: BlockDraft, key: string): string {
  if (block.type === "text") {
    return textFromNodes(block);
  }
  const data: Record<string, unknown> = block.data;
  const value = data[key];
  return typeof value === "string" ? value : "";
}

const TRIMMED_FIELDS = new Set(["destination", "url", "assetId"]);

function nextBlockData(
  block: BlockDraft,
  key: string,
  raw: string,
): BlockDraft["data"] {
  if (block.type === "text") {
    return {
      nodes: [
        {
          type: "paragraph",
          children: [{ type: "text", value: raw }],
        },
      ],
    };
  }
  if (block.type === "image" && key === "caption") {
    const next = { ...block.data };
    if (raw.trim().length === 0) {
      delete next.caption;
    } else {
      next.caption = raw;
    }
    return next;
  }
  const stored = TRIMMED_FIELDS.has(key) ? raw.trim() : raw;
  return { ...block.data, [key]: stored };
}

function validateField(
  field: BlockFieldMetadata,
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (field.required && trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (field.maxLength !== undefined && raw.length > field.maxLength) {
    return translator.format("editor.inspector.fieldTooLong", {
      max: field.maxLength,
    });
  }
  if (
    field.kind === "destination" &&
    !linkDestinationSchema.safeParse(trimmed).success
  ) {
    return translator.format("editor.inspector.workspaceInvalidUrl");
  }
  if (field.kind === "httpsUrl" && !shareUrlSchema.safeParse(trimmed).success) {
    return translator.format("editor.inspector.invalidHttpsUrl");
  }
  if (field.kind === "uuid" && !blockAssetIdSchema.safeParse(trimmed).success) {
    return translator.format("editor.inspector.invalidUuid");
  }
  return null;
}

function commitField(input: FieldCommitInput): void {
  const { block, field, raw, translator } = input;
  const error = validateField(field, raw, translator);
  if (error !== null) {
    input.onStagePending({
      blockId: block.id,
      field: field.key,
      value: raw,
      error,
    });
    return;
  }
  input.onUpdateData(
    block.id,
    `${block.id}:${field.key}`,
    nextBlockData(block, field.key, raw),
  );
  input.onClearPending(block.id, field.key);
}

interface InspectorFieldProps {
  readonly block: BlockDraft;
  readonly field: BlockFieldMetadata;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: BlockInspectorProps["onUpdateData"];
  readonly onStagePending: BlockInspectorProps["onStagePending"];
  readonly onClearPending: BlockInspectorProps["onClearPending"];
}

function withFieldCommit(
  block: BlockDraft,
  field: BlockFieldMetadata,
  translator: WebTranslator,
  onUpdateData: BlockInspectorProps["onUpdateData"],
  onStagePending: BlockInspectorProps["onStagePending"],
  onClearPending: BlockInspectorProps["onClearPending"],
): (raw: string) => void {
  return (raw) =>
    commitField({
      block,
      field,
      raw,
      translator,
      onUpdateData,
      onStagePending,
      onClearPending,
    });
}

function InspectorField({
  block,
  field,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
}: InspectorFieldProps): ReactElement {
  const translator = useWebTranslator();
  const entry = pendingEntry(pending, block.id, field.key);
  const value = entry?.value ?? readFieldValue(block, field.key);
  const hint =
    field.hintKey === undefined ? undefined : translator.format(field.hintKey);
  const placeholder = translator.format(field.placeholderKey);
  const handleChange = withFieldCommit(
    block,
    field,
    translator,
    onUpdateData,
    onStagePending,
    onClearPending,
  );
  return (
    <FormField
      label={translator.format(field.labelKey)}
      hint={hint}
      error={entry?.error}
      required={field.required}
    >
      {field.kind === "textarea" ? (
        <Textarea
          value={value}
          disabled={readOnly}
          maxLength={field.maxLength}
          rows={4}
          placeholder={placeholder}
          onChange={(event) => handleChange(event.target.value)}
        />
      ) : (
        <Input
          value={value}
          disabled={readOnly}
          maxLength={field.maxLength}
          placeholder={placeholder}
          onChange={(event) => handleChange(event.target.value)}
        />
      )}
    </FormField>
  );
}

interface ImagePickerSlotProps {
  readonly block: Extract<BlockDraft, { type: "image" }>;
  readonly mediaPicker: MediaPickerRenderer | undefined;
  readonly readOnly: boolean;
  readonly onUpdateData: BlockInspectorProps["onUpdateData"];
  readonly onClearPending: BlockInspectorProps["onClearPending"];
}

function ImagePickerSlot(props: ImagePickerSlotProps): ReactElement | null {
  const { block, mediaPicker, readOnly, onUpdateData, onClearPending } = props;
  if (mediaPicker === undefined || readOnly) {
    return null;
  }
  return mediaPicker({
    blockId: block.id,
    onSelect: (asset) => {
      const nextData = {
        ...block.data,
        assetId: asset.assetId,
        ...(asset.alt !== undefined && asset.alt.length > 0
          ? { alt: asset.alt }
          : {}),
      };
      onUpdateData(block.id, `${block.id}:assetId`, nextData);
      onClearPending(block.id, "assetId");
      if (asset.alt !== undefined && asset.alt.length > 0) {
        onClearPending(block.id, "alt");
      }
    },
  });
}

interface BlockFieldsProps {
  readonly block: BlockDraft;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly mediaPicker?: MediaPickerRenderer | undefined;
  readonly onUpdateData: BlockInspectorProps["onUpdateData"];
  readonly onStagePending: BlockInspectorProps["onStagePending"];
  readonly onClearPending: BlockInspectorProps["onClearPending"];
}

function BlockFields(props: BlockFieldsProps): ReactElement {
  const translator = useWebTranslator();
  const {
    block,
    pending,
    readOnly,
    onUpdateData,
    onStagePending,
    onClearPending,
  } = props;
  const entry = getBlockRegistryEntry(block.type);
  if (block.type === "divider") {
    return (
      <p className="text-help text-muted">
        {translator.format("editor.inspector.dividerNote")}
      </p>
    );
  }
  if (block.type === "social-icons") {
    return (
      <SocialIconsEditor
        block={block}
        pending={pending}
        readOnly={readOnly}
        onUpdateData={onUpdateData}
        onStagePending={onStagePending}
        onClearPending={onClearPending}
      />
    );
  }
  return (
    <div className="space-y-4">
      {block.type === "image" ? (
        <ImagePickerSlot
          block={block}
          mediaPicker={props.mediaPicker}
          readOnly={readOnly}
          onUpdateData={onUpdateData}
          onClearPending={onClearPending}
        />
      ) : null}
      {entry.fields.map((field) => (
        <InspectorField
          key={field.key}
          block={block}
          field={field}
          pending={pending}
          readOnly={readOnly}
          onUpdateData={onUpdateData}
          onStagePending={onStagePending}
          onClearPending={onClearPending}
        />
      ))}
    </div>
  );
}

function scheduleErrorLabel(
  error: "pin-limit" | ScheduleValidationError,
  translator: WebTranslator,
): string {
  switch (error) {
    case "pin-limit":
      return translator.format("editor.inspector.pinLimitError", {
        max: limits.pinnedBlocks,
      });
    case "invalid-start":
      return translator.format("editor.inspector.scheduleInvalidStart");
    case "invalid-end":
      return translator.format("editor.inspector.scheduleInvalidEnd");
    case "end-before-start":
      return translator.format("editor.inspector.scheduleEndBeforeStart");
    default:
      return translator.format("errors.fieldInvalid");
  }
}

function parseErrorMessage(
  reason: "invalid" | "nonexistent" | "ambiguous",
  field: "startsAt" | "endsAt",
  translator: WebTranslator,
): string {
  if (reason === "nonexistent") {
    return translator.format("editor.inspector.scheduleNonexistent");
  }
  if (reason === "ambiguous") {
    return translator.format("editor.inspector.scheduleAmbiguous");
  }
  return translator.format(
    field === "startsAt"
      ? "editor.inspector.scheduleInvalidStart"
      : "editor.inspector.scheduleInvalidEnd",
  );
}

interface ScheduleFieldProps {
  readonly block: BlockDraft;
  readonly field: "startsAt" | "endsAt";
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly timeZone: string;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
  readonly onUpdateVisibility: BlockInspectorProps["onUpdateVisibility"];
}

interface ScheduleCommitInput {
  readonly block: BlockDraft;
  readonly field: "startsAt" | "endsAt";
  readonly raw: string;
  readonly timeZone: string;
  readonly translator: WebTranslator;
  readonly onStagePending: ScheduleFieldProps["onStagePending"];
  readonly onClearPending: ScheduleFieldProps["onClearPending"];
  readonly onUpdateVisibility: ScheduleFieldProps["onUpdateVisibility"];
}

function commitSchedule(input: ScheduleCommitInput): void {
  const { block, field, raw, timeZone, translator } = input;
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    input.onUpdateVisibility(block.id, { [field]: undefined });
    input.onClearPending(block.id, field);
    return;
  }
  const parsed = parseScheduleInstant(trimmed, timeZone);
  if (!parsed.ok) {
    input.onStagePending({
      blockId: block.id,
      field,
      value: raw,
      error: parseErrorMessage(parsed.reason, field, translator),
    });
    return;
  }
  const other = block.visibility[field === "startsAt" ? "endsAt" : "startsAt"];
  if (other !== undefined) {
    const otherMs = Date.parse(other);
    const nextMs = Date.parse(parsed.instant);
    const reversed =
      (field === "startsAt" && nextMs >= otherMs) ||
      (field === "endsAt" && nextMs <= otherMs);
    if (reversed) {
      input.onStagePending({
        blockId: block.id,
        field,
        value: raw,
        error: translator.format("editor.inspector.scheduleEndBeforeStart"),
      });
      return;
    }
  }
  const reason = input.onUpdateVisibility(block.id, {
    [field]: parsed.instant,
  });
  if (reason !== null) {
    input.onStagePending({
      blockId: block.id,
      field,
      value: raw,
      error: scheduleErrorLabel(reason, translator),
    });
    return;
  }
  input.onClearPending(block.id, field);
}

function ScheduleField(props: ScheduleFieldProps): ReactElement {
  const translator = useWebTranslator();
  const { block, field, pending, readOnly, timeZone } = props;
  const pendingValue = pendingFieldValue(pending, block.id, field);
  const stored = block.visibility[field];
  const value =
    pendingValue ??
    (stored === undefined ? "" : formatScheduleForZone(stored, timeZone));
  const error = pendingEntry(pending, block.id, field)?.error;
  const labelKey =
    field === "startsAt"
      ? ("editor.inspector.startsAtLabel" as const)
      : ("editor.inspector.endsAtLabel" as const);
  return (
    <FormField
      label={translator.format(labelKey, { timeZone })}
      hint={translator.format("editor.inspector.scheduleHint", { timeZone })}
      error={error}
    >
      <Input
        value={value}
        disabled={readOnly}
        onChange={(event) =>
          commitSchedule({
            block,
            field,
            raw: event.target.value,
            timeZone,
            translator,
            onStagePending: props.onStagePending,
            onClearPending: props.onClearPending,
            onUpdateVisibility: props.onUpdateVisibility,
          })
        }
      />
    </FormField>
  );
}

interface VisibilityToggleProps {
  readonly label: string;
  readonly help: string;
  readonly checked: boolean;
  readonly readOnly: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}

function VisibilityToggle(props: VisibilityToggleProps): ReactElement {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-body font-medium">{props.label}</p>
        <p className="text-help text-muted">{props.help}</p>
      </div>
      <Switch
        checked={props.checked}
        disabled={props.readOnly}
        aria-label={props.label}
        onCheckedChange={props.onCheckedChange}
      />
    </div>
  );
}

function VisibilitySection(props: {
  readonly block: BlockDraft;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly timeZone: string;
  readonly visibilityError: BlockInspectorProps["visibilityError"];
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
  readonly onUpdateVisibility: BlockInspectorProps["onUpdateVisibility"];
}): ReactElement {
  const translator = useWebTranslator();
  const { block, readOnly, onUpdateVisibility } = props;
  return (
    <section
      className="space-y-4"
      aria-label={translator.format("editor.inspector.visibilityTitle")}
    >
      <h3 className="text-body font-medium">
        {translator.format("editor.inspector.visibilityTitle")}
      </h3>
      {props.visibilityError !== null ? (
        <AlertBanner tone="warn">
          {scheduleErrorLabel(props.visibilityError, translator)}
        </AlertBanner>
      ) : null}
      <VisibilityToggle
        label={translator.format("editor.inspector.hiddenLabel")}
        help={translator.format("editor.inspector.hiddenHelp")}
        checked={block.visibility.hidden}
        readOnly={readOnly}
        onCheckedChange={(checked) =>
          onUpdateVisibility(block.id, { hidden: checked })
        }
      />
      <VisibilityToggle
        label={translator.format("editor.inspector.pinnedLabel")}
        help={translator.format("editor.inspector.pinnedHelp", {
          max: limits.pinnedBlocks,
        })}
        checked={block.visibility.pinned}
        readOnly={readOnly}
        onCheckedChange={(checked) =>
          onUpdateVisibility(block.id, { pinned: checked })
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ScheduleField {...props} field="startsAt" />
        <ScheduleField {...props} field="endsAt" />
      </div>
    </section>
  );
}

function validateSocialUrl(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  return linkDestinationSchema.safeParse(trimmed).success
    ? null
    : translator.format("editor.inspector.workspaceInvalidUrl");
}

function networkValue(value: string | undefined): SocialNetwork {
  const parsed = socialNetworkSchema.safeParse(value);
  return parsed.success ? parsed.data : "website";
}

interface SocialNetworkSelectProps {
  readonly value: SocialNetwork;
  readonly disabled: boolean;
  readonly onChange: (network: SocialNetwork) => void;
}

function SocialNetworkSelect({
  value,
  disabled,
  onChange,
}: SocialNetworkSelectProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField label={translator.format("editor.inspector.socialNetworkLabel")}>
      {(fieldCtx) => (
        <select
          id={fieldCtx.id}
          value={value}
          disabled={disabled}
          aria-describedby={fieldCtx.describedBy}
          aria-invalid={fieldCtx.invalid || undefined}
          className="h-9 w-full rounded-md border border-line bg-card px-2 text-body"
          onChange={(event) => onChange(networkValue(event.target.value))}
        >
          {socialNetworkSchema.options.map((net) => (
            <option key={net} value={net}>
              {translator.format(`editor.social.${net}`)}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}

interface SocialEditorCommonProps {
  readonly block: Extract<BlockDraft, { type: "social-icons" }>;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: BlockFieldsProps["onUpdateData"];
  readonly onStagePending: BlockFieldsProps["onStagePending"];
  readonly onClearPending: BlockFieldsProps["onClearPending"];
}

function useSocialCommit(props: SocialEditorCommonProps) {
  const { block, pending, onUpdateData, onStagePending, onClearPending } =
    props;
  const translator = useWebTranslator();
  const newNetwork = pendingEntry(pending, block.id, "social-new-network");
  const newUrl = pendingEntry(pending, block.id, "social-new-url");
  const items = block.data.items ?? [];
  const stageNewUrl = (raw: string): void => {
    const network = networkValue(newNetwork?.value);
    const error = validateSocialUrl(raw, translator);
    onStagePending({
      blockId: block.id,
      field: "social-new-network",
      value: network,
    });
    onStagePending({
      blockId: block.id,
      field: "social-new-url",
      value: raw,
      ...(error === null ? {} : { error }),
    });
  };
  const commitNewUrl = (raw: string): void => {
    const network = networkValue(newNetwork?.value);
    const error = validateSocialUrl(raw, translator);
    if (error !== null) {
      onStagePending({
        blockId: block.id,
        field: "social-new-url",
        value: raw,
        error,
      });
      return;
    }
    onUpdateData(block.id, `${block.id}:social`, {
      items: [...items, { network, url: raw.trim() }],
    });
    onClearPending(block.id, "social-new-url");
    onClearPending(block.id, "social-new-network");
  };
  return { newNetwork, newUrl, items, stageNewUrl, commitNewUrl };
}

function clearSocialPending(
  blockId: string,
  pending: readonly PendingInputEntry[],
  onClearPending: BlockFieldsProps["onClearPending"],
): void {
  for (const entry of pending) {
    if (entry.blockId === blockId && entry.field.startsWith("social")) {
      onClearPending(blockId, entry.field);
    }
  }
}

type DraftSocialItem = {
  readonly network?: SocialNetwork | undefined;
  readonly url?: string | undefined;
};

interface SocialItemRowProps extends SocialEditorCommonProps {
  readonly item: DraftSocialItem;
  readonly index: number;
}

/** Appends either a staged new row or a valid new item to the document. */

function commitSocialItemUrl(
  input: SocialItemRowProps,
  field: string,
  raw: string,
  translator: WebTranslator,
): void {
  const error = validateSocialUrl(raw, translator);
  if (error !== null) {
    input.onStagePending({
      blockId: input.block.id,
      field,
      value: raw,
      error,
    });
    return;
  }
  const items = input.block.data.items ?? [];
  input.onUpdateData(input.block.id, `${input.block.id}:social`, {
    items: items.map((other, i) =>
      i === input.index ? { ...other, url: raw.trim() } : other,
    ),
  });
  input.onClearPending(input.block.id, field);
}

function SocialItemUrlField(props: {
  readonly blockId: string;
  readonly field: string;
  readonly error: string | undefined;
  readonly url: string;
  readonly readOnly: boolean;
  readonly onChange: (raw: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="min-w-0 flex-1">
      <FormField
        label={translator.format("editor.inspector.socialUrlLabel")}
        error={props.error}
      >
        <Input
          value={props.url}
          disabled={props.readOnly}
          maxLength={limits.content.destinationChars}
          placeholder={translator.format(
            "editor.inspector.socialUrlPlaceholder",
          )}
          onChange={(event) => props.onChange(event.target.value)}
        />
      </FormField>
    </div>
  );
}

function SocialItemRow(props: SocialItemRowProps): ReactElement {
  const translator = useWebTranslator();
  const {
    block,
    item,
    index,
    pending,
    readOnly,
    onUpdateData,
    onClearPending,
  } = props;
  const items = block.data.items ?? [];
  const field = `social.${String(index)}.url`;
  const entry = pendingEntry(pending, block.id, field);
  const applyItems = (next: DraftSocialItem[]): void =>
    onUpdateData(block.id, `${block.id}:social`, { items: next });
  return (
    <li className="flex flex-wrap items-end gap-2 rounded-md border border-line p-2">
      <div className="w-32">
        <SocialNetworkSelect
          value={networkValue(item.network)}
          disabled={readOnly}
          onChange={(network) =>
            applyItems(
              items.map((other, i) =>
                i === index ? { ...other, network } : other,
              ),
            )
          }
        />
      </div>
      <SocialItemUrlField
        blockId={block.id}
        field={field}
        error={entry?.error}
        url={entry?.value ?? item.url ?? ""}
        readOnly={readOnly}
        onChange={(raw) => commitSocialItemUrl(props, field, raw, translator)}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.inspector.socialRemove")}
        onClick={() => {
          clearSocialPending(block.id, pending, onClearPending);
          applyItems(items.filter((_, i) => i !== index));
        }}
      >
        <UiIcon icon={Trash} size={16} />
      </Button>
    </li>
  );
}

function SocialNewRowField(props: {
  readonly error: string | undefined;
  readonly value: string;
  readonly readOnly: boolean;
  readonly onStageUrl: (raw: string) => void;
  readonly onCommitUrl: (raw: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField
      label={translator.format("editor.inspector.socialUrlLabel")}
      error={props.error}
    >
      <Input
        value={props.value}
        disabled={props.readOnly}
        maxLength={limits.content.destinationChars}
        placeholder={translator.format("editor.inspector.socialUrlPlaceholder")}
        onChange={(event) => props.onStageUrl(event.target.value)}
        onBlur={(event) => {
          if (event.target.value.trim().length > 0) {
            props.onCommitUrl(event.target.value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            props.onCommitUrl(event.currentTarget.value);
          }
        }}
      />
    </FormField>
  );
}

function SocialNewRow(
  props: SocialEditorCommonProps & {
    readonly newNetwork: PendingInputEntry;
    readonly newUrl: PendingInputEntry | undefined;
    readonly onStageUrl: (raw: string) => void;
    readonly onCommitUrl: (raw: string) => void;
  },
): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  return (
    <li className="flex flex-wrap items-end gap-2 rounded-md border border-line p-2">
      <div className="w-32">
        <SocialNetworkSelect
          value={networkValue(props.newNetwork.value)}
          disabled={readOnly}
          onChange={(network) =>
            props.onStagePending({
              blockId: block.id,
              field: "social-new-network",
              value: network,
            })
          }
        />
      </div>
      <div className="min-w-0 flex-1">
        <SocialNewRowField
          error={props.newUrl?.error}
          value={props.newUrl?.value ?? ""}
          readOnly={readOnly}
          onStageUrl={props.onStageUrl}
          onCommitUrl={props.onCommitUrl}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.inspector.socialRemove")}
        onClick={() =>
          clearSocialPending(block.id, pending, props.onClearPending)
        }
      >
        <UiIcon icon={Trash} size={16} />
      </Button>
    </li>
  );
}

function SocialAddButton(props: {
  readonly disabled: boolean;
  readonly onAdd: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={props.disabled}
      onClick={props.onAdd}
    >
      <UiIcon icon={Plus} size={14} />
      <span>{translator.format("editor.inspector.socialAdd")}</span>
    </Button>
  );
}

function SocialIconsEditor(props: SocialEditorCommonProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const { newNetwork, newUrl, items, stageNewUrl, commitNewUrl } =
    useSocialCommit(props);
  const showNew =
    pending.some(
      (entry) =>
        entry.blockId === block.id && entry.field.startsWith("social-new"),
    ) && newNetwork !== undefined;
  const atLimit = items.length >= limits.content.linksPerPlacement;
  return (
    <div className="space-y-3">
      <p className="text-body font-medium">
        {translator.format("editor.inspector.socialFieldLabel")}
      </p>
      {items.length === 0 && !showNew ? (
        <p className="text-help text-muted">
          {translator.format("editor.inspector.socialEmpty")}
        </p>
      ) : null}
      <ul className="space-y-2">
        {items.map((item, index) => (
          <SocialItemRow
            key={`${item.network}-${String(index)}`}
            {...props}
            item={item}
            index={index}
          />
        ))}
        {showNew ? (
          <SocialNewRow
            {...props}
            newNetwork={newNetwork}
            newUrl={newUrl}
            onStageUrl={stageNewUrl}
            onCommitUrl={commitNewUrl}
          />
        ) : null}
      </ul>
      <SocialAddButton
        disabled={readOnly || atLimit || showNew}
        onAdd={() => {
          props.onStagePending({
            blockId: block.id,
            field: "social-new-network",
            value: "website",
          });
          props.onStagePending({
            blockId: block.id,
            field: "social-new-url",
            value: "",
            error: translator.format("editor.inspector.fieldRequired"),
          });
        }}
      />
    </div>
  );
}

function InspectorHeader(props: {
  readonly block: BlockDraft;
  readonly readOnly: boolean;
  readonly onDuplicate: (blockId: string) => void;
  readonly onRemove: (blockId: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const entry = getBlockRegistryEntry(props.block.type);
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <CardTitle>{translator.format(entry.labelKey)}</CardTitle>
        <CardDescription>
          {translator.format(entry.descriptionKey)}
        </CardDescription>
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={props.readOnly}
          onClick={() => props.onDuplicate(props.block.id)}
        >
          <UiIcon icon={Copy} size={16} />
          <span>{translator.format("editor.inspector.duplicate")}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={props.readOnly}
          onClick={() => props.onRemove(props.block.id)}
        >
          <UiIcon icon={Trash} size={16} />
          <span>{translator.format("editor.inspector.remove")}</span>
        </Button>
      </div>
    </div>
  );
}

function InspectorContent(
  props: BlockInspectorProps & { readonly block: BlockDraft },
): ReactElement {
  const { block } = props;
  return (
    <CardContent className="space-y-5">
      <BlockFields
        block={block}
        pending={props.pending}
        readOnly={props.readOnly}
        mediaPicker={props.mediaPicker}
        onUpdateData={props.onUpdateData}
        onStagePending={props.onStagePending}
        onClearPending={props.onClearPending}
      />
      <Separator />
      <VisibilitySection {...props} />
    </CardContent>
  );
}

/**
 * Per-block inspector supporting all eight core block types with per-field
 * validation, persisted invalid/unfinished pending input (input and field
 * error restored after reload), visibility/pin/schedule controls, duplicate,
 * remove, creator-timezone schedule parsing and the media picker seam.
 */
export function BlockInspector(props: BlockInspectorProps): ReactElement {
  const translator = useWebTranslator();
  if (props.block === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{translator.format("editor.inspector.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title={translator.format("editor.inspector.title")}
            description={translator.format("editor.inspector.emptySelection")}
          />
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <InspectorHeader
          block={props.block}
          readOnly={props.readOnly}
          onDuplicate={props.onDuplicate}
          onRemove={props.onRemove}
        />
      </CardHeader>
      <InspectorContent {...props} block={props.block} />
    </Card>
  );
}
