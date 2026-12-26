import type { QrExport } from "@saas/api-contract";
import { qr, type QrFormat, type QrSizePx } from "@saas/config/qr";
import {
  AlertBanner,
  Button,
  ChoicePills,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@saas/ui";
import { DownloadSimple, UiIcon } from "@saas/ui/icons";
import { useState, type ReactElement } from "react";

import { parseApiError } from "../lib/error-map";
import { useWebI18n, useWebTranslator, type WebTranslator } from "../lib/i18n";

/**
 * QR export UI (T07.07, Spec 7 confirmed design): downloads a black-on-white
 * SVG or PNG for either the page profile URL or a link's stable short URL.
 * Formats and PNG size presets come from `@saas/config/qr`; every choice is
 * labelled and announced, and the server owns payload attribution (`src=qr`)
 * and generation caching.
 */

export interface QrDownloadInput {
  readonly pageId: string;
  readonly format: QrFormat;
  readonly sizePx?: QrSizePx | undefined;
}

export interface QrLinkDownloadInput extends QrDownloadInput {
  readonly blockId: string;
}

export interface QrDownloadPort {
  readonly downloadProfileQr: (input: QrDownloadInput) => Promise<QrExport>;
  readonly downloadLinkQr: (input: QrLinkDownloadInput) => Promise<QrExport>;
}

export type QrDownloadTarget =
  | { readonly kind: "profile" }
  | { readonly kind: "link"; readonly blockId: string };

export interface QrDownloadControlProps {
  readonly pageId: string;
  readonly target: QrDownloadTarget;
  readonly port: QrDownloadPort;
}

interface QrSegmentOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
  readonly disabled: boolean;
}

interface QrSegmentFieldProps<Value extends string> {
  readonly label: string;
  readonly value: Value;
  readonly options: readonly QrSegmentOption<Value>[];
  readonly onValueChange: (value: Value) => void;
}

const ICON_SIZE = 16;

/**
 * Converts the wire export into the exact media type the server generated.
 */
export function qrExportBlob(result: QrExport): Blob {
  const binary = atob(result.dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: result.contentType });
}

/**
 * Saves an export through a temporary object URL and removes the anchor and
 * URL immediately after the browser starts the download.
 */
export function saveQrExport(result: QrExport): void {
  const blob = qrExportBlob(result);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = result.filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }
}

function parseSizeChoice(value: string): QrSizePx {
  const size = Number(value);
  return (
    qr.pngSizesPx.find((candidate) => candidate === size) ?? qr.defaultSizePx
  );
}

function buildFormatOptions(
  translator: WebTranslator,
  disabled: boolean,
): QrSegmentOption<QrFormat>[] {
  return qr.formats.map((option) => ({
    value: option,
    label: translator.format(
      option === "svg" ? "editor.qr.formatSvg" : "editor.qr.formatPng",
    ),
    disabled,
  }));
}

function buildSizeOptions(
  translator: WebTranslator,
  formatNumber: (value: number) => string,
  disabled: boolean,
): QrSegmentOption<string>[] {
  return qr.pngSizesPx.map((option) => ({
    value: String(option),
    label: translator.format("editor.qr.sizePx", {
      size: formatNumber(option),
    }),
    disabled,
  }));
}

function resolveDownloadError(
  caught: unknown,
  translator: WebTranslator,
  isLink: boolean,
): string {
  const parsed = parseApiError(caught, translator);
  return isLink && parsed.code === "NOT_FOUND"
    ? translator.format("editor.qr.linkNotPublished")
    : parsed.message;
}

async function requestQrExport(
  props: QrDownloadControlProps,
  format: QrFormat,
  sizePx: QrSizePx,
): Promise<QrExport> {
  const shared = {
    pageId: props.pageId,
    format,
    ...(format === "png" ? { sizePx } : {}),
  };
  return props.target.kind === "link"
    ? props.port.downloadLinkQr({
        ...shared,
        blockId: props.target.blockId,
      })
    : props.port.downloadProfileQr(shared);
}

function useQrDownloadController(
  props: QrDownloadControlProps,
  translator: WebTranslator,
  isLink: boolean,
) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<QrFormat>(qr.defaultFormat);
  const [sizePx, setSizePx] = useState<QrSizePx>(qr.defaultSizePx);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const resetNotice = (): void => {
    setError(null);
    setStatus(null);
  };

  const handleOpenChange = (nextOpen: boolean): void => {
    if (busy) {
      return;
    }
    if (nextOpen) {
      resetNotice();
    }
    setOpen(nextOpen);
  };

  const download = async (): Promise<void> => {
    setBusy(true);
    resetNotice();
    try {
      const result = await requestQrExport(props, format, sizePx);
      saveQrExport(result);
      setStatus(translator.format("editor.qr.downloaded"));
    } catch (caught) {
      setError(resolveDownloadError(caught, translator, isLink));
    } finally {
      setBusy(false);
    }
  };

  return {
    open,
    format,
    sizePx,
    busy,
    error,
    status,
    setFormat,
    setSizePx,
    resetNotice,
    handleOpenChange,
    download,
  };
}

function QrSegmentField<Value extends string>({
  label,
  value,
  options,
  onValueChange,
}: QrSegmentFieldProps<Value>): ReactElement {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-control font-semibold text-ink">{label}</p>
      <ChoicePills<Value>
        label={label}
        value={value}
        onValueChange={onValueChange}
        options={options}
        variant="segment"
      />
    </div>
  );
}

interface QrDownloadFooterProps {
  readonly translator: WebTranslator;
  readonly busy: boolean;
  readonly onDownload: () => void;
}

function QrDownloadFooter({
  translator,
  busy,
  onDownload,
}: QrDownloadFooterProps): ReactElement {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="secondary" size="sm" disabled={busy}>
          {translator.format("editor.qr.cancel")}
        </Button>
      </DialogClose>
      <Button
        type="button"
        variant="primary"
        size="sm"
        loading={busy}
        onClick={onDownload}
      >
        {translator.format(
          busy ? "editor.qr.downloading" : "editor.qr.download",
        )}
      </Button>
    </DialogFooter>
  );
}

interface QrDownloadNoticesProps {
  readonly error: string | null;
  readonly status: string | null;
}

function QrDownloadNotices({
  error,
  status,
}: QrDownloadNoticesProps): ReactElement {
  return (
    <>
      {error !== null ? (
        <AlertBanner tone="danger" role="alert">
          {error}
        </AlertBanner>
      ) : null}
      {status !== null ? (
        <p role="status" className="text-help text-muted">
          {status}
        </p>
      ) : null}
    </>
  );
}

interface QrDownloadDialogProps {
  readonly translator: WebTranslator;
  readonly isLink: boolean;
  readonly format: QrFormat;
  readonly sizePx: QrSizePx;
  readonly busy: boolean;
  readonly error: string | null;
  readonly status: string | null;
  readonly formatOptions: readonly QrSegmentOption<QrFormat>[];
  readonly sizeOptions: readonly QrSegmentOption<string>[];
  readonly onFormatChange: (format: QrFormat) => void;
  readonly onSizeChange: (size: string) => void;
  readonly onDownload: () => void;
}

function QrDownloadDialog({
  translator,
  isLink,
  format,
  sizePx,
  busy,
  error,
  status,
  formatOptions,
  sizeOptions,
  onFormatChange,
  onSizeChange,
  onDownload,
}: QrDownloadDialogProps): ReactElement {
  return (
    <DialogContent closeLabel={translator.format("common.close")}>
      <DialogHeader>
        <DialogTitle>
          {translator.format(
            isLink ? "editor.qr.dialogTitleLink" : "editor.qr.dialogTitlePage",
          )}
        </DialogTitle>
        <DialogDescription>
          {translator.format(
            isLink
              ? "editor.qr.dialogDescriptionLink"
              : "editor.qr.dialogDescriptionPage",
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="mt-4 space-y-4">
        <QrSegmentField<QrFormat>
          label={translator.format("editor.qr.formatLabel")}
          value={format}
          options={formatOptions}
          onValueChange={onFormatChange}
        />
        {format === "png" ? (
          <QrSegmentField<string>
            label={translator.format("editor.qr.sizeLabel")}
            value={String(sizePx)}
            options={sizeOptions}
            onValueChange={onSizeChange}
          />
        ) : null}
        <QrDownloadNotices error={error} status={status} />
      </div>
      <QrDownloadFooter
        translator={translator}
        busy={busy}
        onDownload={onDownload}
      />
    </DialogContent>
  );
}

export function QrDownloadControl(props: QrDownloadControlProps): ReactElement {
  const translator = useWebTranslator();
  const { formatters } = useWebI18n();
  const isLink = props.target.kind === "link";
  const state = useQrDownloadController(props, translator, isLink);
  const triggerLabel = translator.format(
    isLink ? "editor.qr.downloadLink" : "editor.qr.downloadPage",
  );
  const formatOptions = buildFormatOptions(translator, state.busy);
  const sizeOptions = buildSizeOptions(
    translator,
    (value) => formatters.formatNumber(value),
    state.busy,
  );

  return (
    <Dialog open={state.open} onOpenChange={state.handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="secondary" size="sm">
          <UiIcon icon={DownloadSimple} size={ICON_SIZE} />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>
      <QrDownloadDialog
        translator={translator}
        isLink={isLink}
        format={state.format}
        sizePx={state.sizePx}
        busy={state.busy}
        error={state.error}
        status={state.status}
        formatOptions={formatOptions}
        sizeOptions={sizeOptions}
        onFormatChange={(nextFormat) => {
          state.resetNotice();
          state.setFormat(nextFormat);
        }}
        onSizeChange={(nextSize) => {
          state.resetNotice();
          state.setSizePx(parseSizeChoice(nextSize));
        }}
        onDownload={() => {
          void state.download();
        }}
      />
    </Dialog>
  );
}
