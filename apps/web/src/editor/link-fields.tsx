import {
  isEligibleLinkPreviewDestination,
  linkDestinationKind,
  linkDestinationSchema,
  type DestinationSafetyStatusItem,
  type LinkIcon,
  type LinkPreviewOutput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { linkIconKeys, type LinkIconKey } from "@saas/config/link-visuals";
import {
  AlertBanner,
  Button,
  ChoicePills,
  FormField,
  Input,
  Switch,
} from "@saas/ui";
import { curatedLinkIcons, UiIcon } from "@saas/ui/icons";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { z } from "zod";

import { parseApiError } from "../lib/error-map";
import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import type { LinkPreviewPort } from "./link-preview";
import {
  LinkSafetyStatusPanel,
  type SubmitLinkAppealInput,
} from "./link-safety";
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
  readonly safetyStatus?: DestinationSafetyStatusItem | undefined;
  readonly safetyChecking?: boolean | undefined;
  readonly onSubmitAppeal?:
    ((input: SubmitLinkAppealInput) => Promise<void>) | undefined;
  readonly onUpdateData: (
    blockId: string,
    target: string,
    nextData: LinkData,
  ) => void;
  readonly onStagePending: (entry: PendingInputEntry) => void;
  readonly onClearPending: (blockId: string, field?: string) => void;
  /** T07.04 optional guarded metadata preview seam. */
  readonly previewPort?: LinkPreviewPort | undefined;
  /** Optional catalog keys so mounted inspectors can reuse established copy. */
  readonly destinationLabelKey?: WebMessageKey | undefined;
  readonly destinationPlaceholderKey?: WebMessageKey | undefined;
  readonly invalidDestinationKey?: WebMessageKey | undefined;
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
  readonly destinationLabelKey?: WebMessageKey | undefined;
  readonly destinationPlaceholderKey?: WebMessageKey | undefined;
  readonly invalidDestinationKey?: WebMessageKey | undefined;
  readonly onDestinationEdited?: ((raw: string) => void) | undefined;
  readonly onDestinationCommitted?: ((raw: string) => void) | undefined;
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
  invalidKey: WebMessageKey = "editor.inspector.invalidUrl",
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  if (!linkDestinationSchema.safeParse(trimmed).success) {
    return translator.format(invalidKey);
  }
  return null;
}

function isEligiblePreviewUrl(raw: string): boolean {
  return isEligibleLinkPreviewDestination(raw);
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

function commitDestinationEdit(
  context: CommitContext,
  block: LinkFieldsProps["block"],
  translator: WebTranslator,
  invalidKey: WebMessageKey | undefined,
  raw: string,
  onEdited: SharedFieldProps["onDestinationEdited"],
): void {
  onEdited?.(raw);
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
    validateDestination(raw, translator, invalidKey),
    {
      ...block.data,
      destination: trimmed,
      openInNewTab: nextOpenInNewTab,
    },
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
  destinationLabelKey = "editor.inspector.linkDestinationLabel",
  destinationPlaceholderKey = "editor.inspector.linkDestinationPlaceholder",
  invalidDestinationKey = "editor.inspector.invalidUrl",
  onDestinationEdited,
  onDestinationCommitted,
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
    (raw) => validateDestination(raw, translator, invalidDestinationKey),
  );
  return (
    <FormField
      label={translator.format(destinationLabelKey)}
      error={error}
      required
    >
      <Input
        value={value}
        disabled={readOnly}
        maxLength={limits.content.destinationChars}
        placeholder={translator.format(destinationPlaceholderKey)}
        onChange={(event) => {
          commitDestinationEdit(
            context,
            block,
            translator,
            invalidDestinationKey,
            event.target.value,
            onDestinationEdited,
          );
        }}
        onBlur={(event) => onDestinationCommitted?.(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onDestinationCommitted?.(event.currentTarget.value);
          }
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

type PreviewRequestState =
  | { readonly status: "idle" }
  | { readonly status: "loading"; readonly url: string }
  | { readonly status: "ready"; readonly url: string }
  | { readonly status: "unavailable"; readonly url: string }
  | { readonly status: "error"; readonly url: string; readonly message: string }
  | {
      readonly status: "rate-limited";
      readonly url: string;
      readonly message: string;
    };

interface LinkPreviewSuggestion {
  readonly url: string;
  readonly title: string | null;
  readonly image: {
    readonly assetId: string;
    readonly url: string;
    readonly expiresAt: string;
  } | null;
}

const IDLE_PREVIEW: PreviewRequestState = { status: "idle" };

interface PreviewRequestContext {
  readonly port: LinkPreviewPort | undefined;
  readonly translator: WebTranslator;
  readonly requestIdRef: { current: number };
  readonly destinationRef: { current: string };
  readonly setState: (state: PreviewRequestState) => void;
  readonly setSuggestion: (suggestion: LinkPreviewSuggestion | null) => void;
}

function resetPreview(
  requestIdRef: { current: number },
  lastAutoUrlRef: { current: string | null },
  setState: (state: PreviewRequestState) => void,
  setSuggestion: (suggestion: LinkPreviewSuggestion | null) => void,
): void {
  requestIdRef.current += 1;
  lastAutoUrlRef.current = null;
  setState(IDLE_PREVIEW);
  setSuggestion(null);
}

function usePreviewResets(
  blockId: string,
  currentDestination: string,
  requestIdRef: { current: number },
  lastAutoUrlRef: { current: string | null },
  lastDestinationRef: { current: string },
  setState: (state: PreviewRequestState) => void,
  setSuggestion: (suggestion: LinkPreviewSuggestion | null) => void,
): void {
  useEffect(() => {
    resetPreview(requestIdRef, lastAutoUrlRef, setState, setSuggestion);
    return () => {
      requestIdRef.current += 1;
    };
  }, [blockId, lastAutoUrlRef, requestIdRef, setSuggestion, setState]);

  useEffect(() => {
    const previous = lastDestinationRef.current;
    lastDestinationRef.current = currentDestination;
    if (previous.trim() === currentDestination.trim()) {
      return;
    }
    resetPreview(requestIdRef, lastAutoUrlRef, setState, setSuggestion);
  }, [
    currentDestination,
    lastAutoUrlRef,
    lastDestinationRef,
    requestIdRef,
    setSuggestion,
    setState,
  ]);
}

function applyPreviewOutput(
  context: PreviewRequestContext,
  trimmed: string,
  requestId: number,
  output: LinkPreviewOutput,
): void {
  if (requestId !== context.requestIdRef.current) {
    return;
  }
  if (context.destinationRef.current.trim() !== trimmed) {
    return;
  }
  if (output.status === "ready") {
    context.setSuggestion({
      url: trimmed,
      title: output.title,
      image: output.image,
    });
    context.setState({ status: "ready", url: trimmed });
    return;
  }
  context.setState({ status: "unavailable", url: trimmed });
}

function applyPreviewError(
  context: PreviewRequestContext,
  trimmed: string,
  requestId: number,
  error: unknown,
): void {
  if (requestId !== context.requestIdRef.current) {
    return;
  }
  if (context.destinationRef.current.trim() !== trimmed) {
    return;
  }
  const parsed = parseApiError(error, context.translator);
  if (parsed.code === "RATE_LIMITED") {
    context.setState({
      status: "rate-limited",
      url: trimmed,
      message: parsed.message,
    });
    return;
  }
  context.setState({
    status: "error",
    url: trimmed,
    message: parsed.message,
  });
}

async function requestPreviewOutput(
  context: PreviewRequestContext,
  trimmed: string,
  mode: "automatic" | "refresh",
  requestId: number,
): Promise<void> {
  await Promise.resolve();
  const { port } = context;
  if (port === undefined) {
    return;
  }
  try {
    const output = await port.preview({ url: trimmed, mode });
    applyPreviewOutput(context, trimmed, requestId, output);
  } catch (error) {
    applyPreviewError(context, trimmed, requestId, error);
  }
}

function runPreviewRequest(
  context: PreviewRequestContext,
  raw: string,
  mode: "automatic" | "refresh",
): void {
  if (context.port === undefined) {
    return;
  }
  const trimmed = raw.trim();
  if (!isEligiblePreviewUrl(trimmed)) {
    return;
  }
  const requestId = context.requestIdRef.current + 1;
  context.requestIdRef.current = requestId;
  context.setState({ status: "loading", url: trimmed });
  void requestPreviewOutput(context, trimmed, mode, requestId);
}

interface PreviewActions {
  readonly edited: (raw: string) => void;
  readonly committed: (raw: string) => void;
  readonly refresh: () => void;
}

function createPreviewActions(
  context: PreviewRequestContext,
  lastAutoUrlRef: { current: string | null },
  lastDestinationRef: { current: string },
): PreviewActions {
  const edited = (raw: string): void => {
    context.requestIdRef.current += 1;
    lastAutoUrlRef.current = null;
    lastDestinationRef.current = raw;
    context.setState(IDLE_PREVIEW);
    context.setSuggestion(null);
  };
  const committed = (raw: string): void => {
    const trimmed = raw.trim();
    if (!isEligiblePreviewUrl(trimmed)) {
      return;
    }
    if (lastAutoUrlRef.current === trimmed) {
      return;
    }
    lastAutoUrlRef.current = trimmed;
    runPreviewRequest(context, trimmed, "automatic");
  };
  const refresh = (): void => {
    const trimmed = context.destinationRef.current.trim();
    if (!isEligiblePreviewUrl(trimmed)) {
      return;
    }
    lastAutoUrlRef.current = trimmed;
    runPreviewRequest(context, trimmed, "refresh");
  };
  return { edited, committed, refresh };
}

function useLinkPreview(
  props: LinkFieldsProps,
  currentDestination: string,
  translator: WebTranslator,
) {
  const port = props.previewPort;
  const [state, setState] = useState<PreviewRequestState>(IDLE_PREVIEW);
  const [suggestion, setSuggestion] = useState<LinkPreviewSuggestion | null>(
    null,
  );
  const requestIdRef = useRef(0);
  const lastAutoUrlRef = useRef<string | null>(null);
  const lastDestinationRef = useRef(currentDestination);
  const destinationRef = useRef(currentDestination);
  destinationRef.current = currentDestination;

  usePreviewResets(
    props.block.id,
    currentDestination,
    requestIdRef,
    lastAutoUrlRef,
    lastDestinationRef,
    setState,
    setSuggestion,
  );

  const context: PreviewRequestContext = {
    port,
    translator,
    requestIdRef,
    destinationRef,
    setState,
    setSuggestion,
  };
  const actions = createPreviewActions(
    context,
    lastAutoUrlRef,
    lastDestinationRef,
  );
  return {
    state,
    suggestion,
    edited: actions.edited,
    committed: actions.committed,
    refresh: actions.refresh,
    loading: state.status === "loading",
    eligible: isEligiblePreviewUrl(currentDestination),
  };
}

function applySuggestedTitle(
  context: CommitContext,
  block: LinkFieldsProps["block"],
  suggestion: LinkPreviewSuggestion | null,
): void {
  if (suggestion === null || suggestion.title === null) {
    return;
  }
  context.setFieldError("title", null);
  context.onClearPending(context.blockId, "title");
  context.onUpdateData(context.blockId, `${context.blockId}:title`, {
    ...block.data,
    title: suggestion.title,
  });
}

function applySuggestedImage(
  context: CommitContext,
  block: LinkFieldsProps["block"],
  suggestion: LinkPreviewSuggestion | null,
): void {
  if (suggestion === null || suggestion.image === null) {
    return;
  }
  context.setFieldError("thumbnailAssetId", null);
  context.onClearPending(context.blockId, "icon");
  context.onClearPending(context.blockId, "thumbnailAssetId");
  context.onUpdateData(context.blockId, `${context.blockId}:visual`, {
    ...block.data,
    icon: undefined,
    thumbnailAssetId: suggestion.image.assetId,
  });
}

function LinkPreviewHeader({
  preview,
  readOnly,
  translator,
}: {
  readonly preview: ReturnType<typeof useLinkPreview>;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-body font-medium">
        {translator.format("editor.inspector.linkPreviewTitle")}
      </h3>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={readOnly || preview.loading || !preview.eligible}
        onClick={preview.refresh}
      >
        {preview.loading
          ? translator.format("editor.inspector.linkPreviewRefreshing")
          : translator.format("editor.inspector.linkPreviewRefresh")}
      </Button>
    </div>
  );
}

function LinkPreviewStatus({
  state,
  translator,
}: {
  readonly state: PreviewRequestState;
  readonly translator: WebTranslator;
}): ReactElement | null {
  if (state.status === "loading") {
    return (
      <p aria-live="polite" className="text-help text-muted">
        {translator.format("editor.inspector.linkPreviewRefreshing")}
      </p>
    );
  }
  if (state.status === "unavailable") {
    return (
      <p aria-live="polite" className="text-help text-muted">
        {translator.format("editor.inspector.linkPreviewUnavailable")}
      </p>
    );
  }
  if (state.status === "error" || state.status === "rate-limited") {
    return (
      <AlertBanner tone="warn">
        <span>{state.message}</span>
      </AlertBanner>
    );
  }
  return null;
}

function LinkPreviewSuggestedTitle({
  title,
  readOnly,
  translator,
  onUse,
}: {
  readonly title: string;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
  readonly onUse: () => void;
}): ReactElement {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="min-w-0 text-body">
        {translator.format("editor.inspector.linkPreviewSuggestedTitle", {
          title,
        })}
      </p>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={readOnly}
        onClick={onUse}
      >
        {translator.format("editor.inspector.linkPreviewUseTitle")}
      </Button>
    </div>
  );
}

function LinkPreviewSuggestedImage({
  image,
  readOnly,
  translator,
  onUse,
}: {
  readonly image: NonNullable<LinkPreviewSuggestion["image"]>;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
  readonly onUse: () => void;
}): ReactElement {
  return (
    <div className="space-y-1">
      <p className="text-help text-muted">
        {translator.format("editor.inspector.linkPreviewSuggestedImage")}
      </p>
      <img
        src={image.url}
        alt={translator.format("editor.inspector.linkPreviewImageAlt")}
        className="max-h-32 w-full rounded-md object-cover"
        loading="lazy"
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={readOnly}
        onClick={onUse}
      >
        {translator.format("editor.inspector.linkPreviewUseImage")}
      </Button>
    </div>
  );
}

function LinkPreviewSuggestions({
  suggestion,
  readOnly,
  translator,
  onUseTitle,
  onUseImage,
}: {
  readonly suggestion: LinkPreviewSuggestion;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
  readonly onUseTitle: () => void;
  readonly onUseImage: () => void;
}): ReactElement {
  return (
    <div className="space-y-2" aria-live="polite">
      {suggestion.title !== null ? (
        <LinkPreviewSuggestedTitle
          title={suggestion.title}
          readOnly={readOnly}
          translator={translator}
          onUse={onUseTitle}
        />
      ) : null}
      {suggestion.image !== null ? (
        <LinkPreviewSuggestedImage
          image={suggestion.image}
          readOnly={readOnly}
          translator={translator}
          onUse={onUseImage}
        />
      ) : null}
    </div>
  );
}

function LinkPreviewPanel({
  props,
  preview,
  translator,
  context,
}: {
  readonly props: LinkFieldsProps;
  readonly preview: ReturnType<typeof useLinkPreview>;
  readonly translator: WebTranslator;
  readonly context: CommitContext;
}): ReactElement | null {
  if (props.previewPort === undefined) {
    return null;
  }
  const { state, suggestion } = preview;
  const onUseTitle = (): void => {
    applySuggestedTitle(context, props.block, suggestion);
  };
  const onUseImage = (): void => {
    applySuggestedImage(context, props.block, suggestion);
  };
  return (
    <section
      aria-label={translator.format("editor.inspector.linkPreviewTitle")}
      className="space-y-2 rounded-md border border-line p-3"
    >
      <LinkPreviewHeader
        preview={preview}
        readOnly={props.readOnly}
        translator={translator}
      />
      {!preview.eligible ? (
        <p className="text-help text-muted">
          {translator.format("editor.inspector.linkPreviewEligibleHint")}
        </p>
      ) : null}
      <LinkPreviewStatus state={state} translator={translator} />
      {suggestion !== null ? (
        <LinkPreviewSuggestions
          suggestion={suggestion}
          readOnly={props.readOnly}
          translator={translator}
          onUseTitle={onUseTitle}
          onUseImage={onUseImage}
        />
      ) : null}
    </section>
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
  const currentDestination =
    pendingValue(props.pending, props.block.id, "destination") ??
    props.block.data.destination ??
    "";
  const preview = useLinkPreview(props, currentDestination, translator);
  const shared: SharedFieldProps = {
    block: props.block,
    pending: props.pending,
    readOnly: props.readOnly,
    context,
    translator,
    destinationLabelKey:
      props.destinationLabelKey ?? "editor.inspector.linkDestinationLabel",
    destinationPlaceholderKey:
      props.destinationPlaceholderKey ??
      "editor.inspector.linkDestinationPlaceholder",
    invalidDestinationKey:
      props.invalidDestinationKey ?? "editor.inspector.invalidUrl",
    onDestinationEdited: preview.edited,
    onDestinationCommitted: preview.committed,
  };
  return (
    <div className="space-y-4">
      <LinkTitleField {...shared} />
      <LinkDestinationField {...shared} />
      <LinkPreviewPanel
        props={props}
        preview={preview}
        translator={translator}
        context={context}
      />
      <LinkSafetyStatusPanel
        blockId={props.block.id}
        destination={props.block.data.destination ?? ""}
        status={props.safetyStatus}
        checking={props.safetyChecking}
        readOnly={props.readOnly}
        onSubmitAppeal={props.onSubmitAppeal}
      />
      <LinkVisualPicker {...shared} />
      <LinkBehaviorFields {...shared} />
    </div>
  );
}
