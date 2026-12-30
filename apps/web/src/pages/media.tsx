import type {
  MediaAsset,
  MediaAssetDetail,
  MediaAssetKind,
  MediaAssetStatus,
  MediaFilter,
  MediaUsage,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { safeFetch } from "@saas/errors";
import type { Formatters } from "@saas/i18n";
import {
  Checkbox,
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  PageHeader,
  StatusChip,
  type BadgeTone,
} from "@saas/ui";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useDeferredValue,
  useRef,
  useState,
  type ChangeEvent,
  type ReactElement,
  type RefObject,
} from "react";

import {
  QueryStateView,
  StatusFlash,
  TypedConfirmDialog,
} from "../components/feedback";
import { apiClient } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import { useWebI18n } from "../lib/i18n";
import {
  useMediaTranslator,
  type MediaMessageKey,
  type MediaTranslator,
} from "../lib/media-i18n";
import { queryKeys } from "../lib/query-keys";

const ACCEPTED_MIME_TYPES = limits.media.allowedFormats
  .map((format) => `image/${format}`)
  .join(",");
const FONT_ACCEPT = `${limits.fonts.uploadContentType},.woff2`;

const STATUS_META: Record<
  MediaAssetStatus,
  { readonly labelKey: MediaMessageKey; readonly tone: BadgeTone }
> = {
  processing: { labelKey: "media.statusProcessing", tone: "warn" },
  ready: { labelKey: "media.statusReady", tone: "good" },
  failed: { labelKey: "media.statusFailed", tone: "caution" },
};

const FILTER_OPTIONS: readonly {
  readonly value: MediaFilter;
  readonly labelKey: MediaMessageKey;
}[] = [
  { value: "all", labelKey: "media.filterAll" },
  { value: "images", labelKey: "media.filterImages" },
  { value: "unused", labelKey: "media.filterUnused" },
  { value: "fonts", labelKey: "media.filterFonts" },
];

const KIB = limits.budgets.kibBytes;
const MIB = KIB * KIB;
const PREVIEW_WIDTH = limits.media.previewWidth;
const TILE_WIDTH =
  limits.media.thumbnailWidths[limits.media.thumbnailWidths.length - 1] ??
  PREVIEW_WIDTH;

function formatBytes(
  bytes: number,
  formatters: Formatters,
  translator: MediaTranslator,
): string {
  const number = (value: number, digits: number): string =>
    formatters.formatNumber(value, { maximumFractionDigits: digits });
  if (bytes >= MIB) {
    return translator.format("media.sizeMib", {
      value: number(bytes / MIB, 1),
    });
  }
  if (bytes >= KIB) {
    return translator.format("media.sizeKib", {
      value: number(bytes / KIB, 1),
    });
  }
  return translator.format("media.sizeBytes", {
    value: number(bytes, 0),
  });
}

function isAssetInUse(asset: MediaAsset): boolean {
  return (
    asset.usage.draftCount > 0 ||
    asset.usage.liveCount > 0 ||
    asset.usage.holdCount > 0
  );
}

function placementKey(pageId: string, blockId: string): string {
  return `${pageId}:${blockId}`;
}

function QuotaSummary({ usage }: { readonly usage: MediaUsage }): ReactElement {
  const translator = useMediaTranslator();
  const { formatters } = useWebI18n();
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{translator.format("media.quotaLabel")}</CardTitle>
        <CardDescription>
          {translator.format("media.quotaValue", {
            used: formatBytes(usage.usedBytes, formatters, translator),
            limit: formatBytes(usage.budgetBytes, formatters, translator),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {translator.format("media.quotaCount", {
          used: formatters.formatNumber(usage.assetCount),
          limit: formatters.formatNumber(usage.assetCeiling),
        })}
      </CardContent>
    </Card>
  );
}

type UploadOutcome =
  | {
      readonly ok: true;
      readonly assetId: string;
      readonly kind: "image" | "font" | "avatar";
    }
  | { readonly ok: false; readonly message: string };

async function uploadMediaFile(
  file: File,
  translator: MediaTranslator,
  options: { readonly kind?: "font" } = {},
): Promise<UploadOutcome> {
  const isFont = options.kind === "font";
  try {
    const init = await apiClient.media.initUpload({
      // A font reservation is only staged after the licence acknowledgement
      // gate, so the acknowledgement always travels with it (D240).
      ...(isFont
        ? {
            kind: "font" as const,
            licenceAcknowledged: true,
          }
        : {}),
      filename: file.name,
      // The server validates the actual bytes; the content type here is the
      // only static value a font upload may declare.
      contentType: isFont ? limits.fonts.uploadContentType : file.type,
      byteLength: file.size,
    });
    const put = await safeFetch.put(init.uploadUrl, {
      headers: init.uploadHeaders,
      body: file,
    });
    if (!put.ok) {
      return {
        ok: false,
        message: translator.format("media.uploadFailed"),
      };
    }
    const confirmed = await apiClient.media.confirmUpload({
      assetId: init.assetId,
    });
    return { ok: true, assetId: confirmed.id, kind: confirmed.kind };
  } catch (error) {
    const parsed = parseApiError(error, translator);
    return {
      ok: false,
      message: parsed.message || translator.format("media.uploadFailed"),
    };
  }
}

interface UploadCardProps {
  readonly onUploaded: (assetId: string, kind: MediaAssetKind) => void;
  readonly onError: (message: string) => void;
}

/**
 * The T08.03 licence acknowledgement gate: the reservation requires an
 * explicit acknowledgement, so the picker stays disabled until it is given.
 */
function FontLicenceGate({
  translator,
  acknowledged,
  missing,
  onAcknowledge,
}: {
  readonly translator: MediaTranslator;
  readonly acknowledged: boolean;
  readonly missing: boolean;
  readonly onAcknowledge: (acknowledged: boolean) => void;
}): ReactElement {
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          aria-label={translator.format("media.fontLicenceLabel")}
          checked={acknowledged}
          onCheckedChange={(checked) => onAcknowledge(checked === true)}
        />
        <span>{translator.format("media.fontLicenceLabel")}</span>
      </label>
      {missing ? (
        <p className="text-xs text-danger">
          {translator.format("media.fontLicenceRequired")}
        </p>
      ) : null}
    </>
  );
}

/**
 * The T08.03 font upload input: a static WOFF2 file plus the explicit licence
 * acknowledgement the reservation requires. The server re-checks both; this
 * gate exists so the creator never stages a file it cannot reserve.
 */
function FontUploadInput({
  translator,
  uploading,
  onUpload,
}: {
  readonly translator: MediaTranslator;
  readonly uploading: boolean;
  readonly onUpload: (file: File) => void;
}): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [licenceAcknowledged, setLicenceAcknowledged] = useState(false);
  const [licenceMissing, setLicenceMissing] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept={FONT_ACCEPT}
          disabled={uploading || !licenceAcknowledged}
          aria-label={translator.format("media.fontUploadAction")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (inputRef.current !== null) {
              inputRef.current.value = "";
            }
            if (file === undefined) {
              return;
            }
            if (!licenceAcknowledged) {
              setLicenceMissing(true);
              return;
            }
            setLicenceMissing(false);
            onUpload(file);
          }}
          className="w-full min-w-0 max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        {uploading ? (
          <StatusChip
            tone="warn"
            label={translator.format("media.uploadingNotice")}
          />
        ) : null}
      </div>
      <FontLicenceGate
        translator={translator}
        acknowledged={licenceAcknowledged}
        missing={licenceMissing}
        onAcknowledge={(acknowledged) => {
          setLicenceAcknowledged(acknowledged);
          if (acknowledged) {
            setLicenceMissing(false);
          }
        }}
      />
    </div>
  );
}

function UploadInput({
  inputRef,
  uploading,
  translator,
  onChange,
}: {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly uploading: boolean;
  readonly translator: MediaTranslator;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_MIME_TYPES}
        disabled={uploading}
        aria-label={translator.format("media.uploadAction")}
        onChange={onChange}
        className="w-full min-w-0 max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
      />
      {uploading ? (
        <StatusChip
          tone="warn"
          label={translator.format("media.uploadingNotice")}
        />
      ) : null}
    </div>
  );
}

/** The T08.03 font upload block: hint, picker and licence gate. */
function FontUploadSection({
  translator,
  uploading,
  onUpload,
}: {
  readonly translator: MediaTranslator;
  readonly uploading: boolean;
  readonly onUpload: (file: File) => void;
}): ReactElement {
  return (
    <div className="border-t border-border pt-3">
      <p className="mb-2 text-sm font-medium">
        {translator.format("media.uploadFontLabel")}
      </p>
      <p className="mb-2 text-xs text-muted-foreground">
        {translator.format("media.uploadFontHint", {
          max: limits.fonts.uploadMib,
        })}
      </p>
      <FontUploadInput
        translator={translator}
        uploading={uploading}
        onUpload={onUpload}
      />
    </div>
  );
}

function UploadCard({ onUploaded, onError }: UploadCardProps): ReactElement {
  const translator = useMediaTranslator();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  /**
   * Refresh on failure too: a failed confirmation leaves a `failed` asset
   * row in the library so its status is visible rather than hidden until
   * the next manual reload.
   */
  async function finishUpload(outcome: UploadOutcome): Promise<void> {
    setUploading(false);
    await queryClient.invalidateQueries({ queryKey: queryKeys.media.all });
    if (!outcome.ok) {
      onError(outcome.message);
      return;
    }
    onUploaded(outcome.assetId, outcome.kind);
  }

  async function handleFileChange(
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const file = event.target.files?.[0];
    if (file === undefined) {
      return;
    }
    setUploading(true);
    if (inputRef.current !== null) {
      inputRef.current.value = "";
    }
    await finishUpload(await uploadMediaFile(file, translator));
  }

  async function handleFontFileChange(file: File): Promise<void> {
    setUploading(true);
    await finishUpload(
      await uploadMediaFile(file, translator, { kind: "font" }),
    );
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{translator.format("media.uploadLabel")}</CardTitle>
        <CardDescription>
          {translator.format("media.uploadHint", {
            max: limits.uploads.imagesMib,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <UploadInput
          inputRef={inputRef}
          uploading={uploading}
          translator={translator}
          onChange={(event) => void handleFileChange(event)}
        />
        <FontUploadSection
          translator={translator}
          uploading={uploading}
          onUpload={(file) => void handleFontFileChange(file)}
        />
      </CardContent>
    </Card>
  );
}

interface DetailControllerArgs {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
  readonly onReplaced: (newAssetId: string) => void;
  readonly onDeleted: () => void;
  readonly onHoldReleased: () => void;
  readonly onError: (message: string) => void;
}

async function runDetailAction(
  translator: MediaTranslator,
  onError: (message: string) => void,
  setBusy: (busy: boolean) => void,
  action: () => Promise<void>,
): Promise<void> {
  setBusy(true);
  try {
    await action();
  } catch (error) {
    onError(parseApiError(error, translator).message);
  } finally {
    setBusy(false);
  }
}

function usePlacementSelection() {
  const [selectedPlacements, setSelectedPlacements] = useState<Set<string>>(
    () => new Set(),
  );
  const [targetAssetId, setTargetAssetId] = useState("");
  function togglePlacement(pageId: string, blockId: string): void {
    const key = placementKey(pageId, blockId);
    setSelectedPlacements((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }
  return {
    selectedPlacements,
    setSelectedPlacements,
    targetAssetId,
    setTargetAssetId,
    togglePlacement,
  };
}

function useAssetDetailController(args: DetailControllerArgs) {
  const queryClient = useQueryClient();
  const { detail, translator, onReplaced, onDeleted, onHoldReleased, onError } =
    args;
  const selection = usePlacementSelection();
  const [busy, setBusy] = useState(false);
  const draftPlacements = detail.placements.filter((p) => p.kind === "draft");
  const run = (action: () => Promise<void>): Promise<void> =>
    runDetailAction(translator, onError, setBusy, action);

  function handleReplace(): Promise<void> {
    if (
      selection.targetAssetId.length === 0 ||
      selection.selectedPlacements.size === 0
    ) {
      return Promise.resolve();
    }
    const placements = draftPlacements
      .filter((p) =>
        selection.selectedPlacements.has(placementKey(p.pageId, p.blockId)),
      )
      .map((p) => ({ pageId: p.pageId, blockId: p.blockId }));
    return run(async () => {
      await apiClient.media.replacePlacements({
        fromAssetId: detail.id,
        toAssetId: selection.targetAssetId,
        placements,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.media.all });
      selection.setSelectedPlacements(new Set());
      onReplaced(selection.targetAssetId);
    });
  }

  const handleReleaseHold = (holdId: string): Promise<void> =>
    run(async () => {
      await apiClient.media.holds.release({
        holdId,
        mode: "discarded",
        confirmFilename: detail.filename,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.media.all });
      onHoldReleased();
    });

  const handleDelete = (): Promise<void> =>
    run(async () => {
      await apiClient.media.delete({ assetId: detail.id });
      await queryClient.invalidateQueries({
        queryKey: [...queryKeys.media.all, "list"],
      });
      onDeleted();
    });

  return {
    draftPlacements,
    ...selection,
    busy,
    handleReplace,
    handleReleaseHold,
    handleDelete,
  };
}

function AssetDetailPanel({
  assetId,
  readyCandidates,
  onClose,
  onReplaced,
  onDeleted,
  onHoldReleased,
  onError,
}: {
  readonly assetId: string;
  readonly readyCandidates: readonly MediaAsset[];
  readonly onClose: () => void;
  readonly onReplaced: (newAssetId: string) => void;
  readonly onDeleted: () => void;
  readonly onHoldReleased: () => void;
  readonly onError: (message: string) => void;
}): ReactElement {
  const translator = useMediaTranslator();
  const detailQuery = useQuery({
    queryKey: queryKeys.media.detail(assetId),
    queryFn: () => apiClient.media.get({ assetId }),
  });
  if (detailQuery.isPending) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          {translator.format("media.detailLoading")}
        </CardContent>
      </Card>
    );
  }
  const detail = detailQuery.data;
  if (detail === undefined) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          {translator.format("media.detailEmpty")}
        </CardContent>
      </Card>
    );
  }
  return (
    <AssetDetailLoaded
      detail={detail}
      readyCandidates={readyCandidates}
      onClose={onClose}
      onReplaced={onReplaced}
      onDeleted={onDeleted}
      onHoldReleased={onHoldReleased}
      onError={onError}
    />
  );
}

function AssetDetailLoaded({
  detail,
  readyCandidates,
  onClose,
  onReplaced,
  onDeleted,
  onHoldReleased,
  onError,
}: {
  readonly detail: MediaAssetDetail;
  readonly readyCandidates: readonly MediaAsset[];
  readonly onClose: () => void;
  readonly onReplaced: (newAssetId: string) => void;
  readonly onDeleted: () => void;
  readonly onHoldReleased: () => void;
  readonly onError: (message: string) => void;
}): ReactElement {
  const translator = useMediaTranslator();
  const previewQuery = useQuery({
    queryKey: queryKeys.media.preview(detail.id, PREVIEW_WIDTH),
    queryFn: () =>
      apiClient.media.previewAccess({
        assetId: detail.id,
        width: PREVIEW_WIDTH,
      }),
    enabled: detail.status === "ready" && detail.kind !== "font",
  });
  const controller = useAssetDetailController({
    detail,
    translator,
    onReplaced,
    onDeleted,
    onHoldReleased,
    onError,
  });
  const otherReady = readyCandidates.filter(
    (candidate) => candidate.id !== detail.id && candidate.status === "ready",
  );
  return (
    <AssetDetailContent
      detail={detail}
      previewUrl={previewQuery.data?.url ?? null}
      statusMeta={STATUS_META[detail.status]}
      translator={translator}
      otherReady={otherReady}
      controller={controller}
      onClose={onClose}
    />
  );
}

type DetailController = ReturnType<typeof useAssetDetailController>;

function AssetDetailHeader({
  detail,
  translator,
  onClose,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
  readonly onClose: () => void;
}): ReactElement {
  return (
    <CardHeader className="flex flex-row items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <CardTitle>{translator.format("media.detailTitle")}</CardTitle>
        <CardDescription className="break-words">
          {detail.filename}
        </CardDescription>
      </div>
      <Button type="button" variant="secondary" size="sm" onClick={onClose}>
        {translator.format("media.closeDetailButton")}
      </Button>
    </CardHeader>
  );
}

function DetailStatusRow({
  detail,
  statusMeta,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly statusMeta: {
    readonly labelKey: MediaMessageKey;
    readonly tone: BadgeTone;
  };
  readonly translator: MediaTranslator;
}): ReactElement {
  const { formatters } = useWebI18n();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip
          tone={statusMeta.tone}
          label={translator.format(statusMeta.labelKey)}
        />
        <StatusChip
          tone={isAssetInUse(detail) ? "neutral" : "good"}
          label={translator.format(
            isAssetInUse(detail)
              ? "media.usageStatusInUse"
              : "media.usageStatusUnused",
          )}
        />
        <span className="text-xs text-muted-foreground">
          {translator.format("media.statusUploaded", {
            date: formatters.formatDate(detail.createdAt),
          })}
        </span>
      </div>
      {detail.status === "failed" ? (
        <AlertBanner
          tone="danger"
          title={translator.format("media.statusFailedTitle")}
          role="alert"
        >
          <p>
            {detail.failureReason ??
              translator.format("media.statusFailedGuidance")}
          </p>
          <p className="mt-1">
            {translator.format("media.statusFailedGuidance")}
          </p>
        </AlertBanner>
      ) : null}
    </div>
  );
}

function DetailPreview({
  detail,
  previewUrl,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly previewUrl: string | null;
  readonly translator: MediaTranslator;
}): ReactElement {
  if (detail.kind === "font") {
    // A font's deliverable is the sanitized WOFF2 itself, never an image.
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-border bg-muted/40 px-4 py-6">
        <StatusChip
          tone="neutral"
          label={translator.format("media.fontBadge")}
        />
        <span className="max-w-full truncate text-sm" title={detail.filename}>
          {detail.filename}
        </span>
      </div>
    );
  }
  if (previewUrl === null) {
    return (
      <p className="text-xs text-muted-foreground">
        {translator.format("media.previewUnavailable")}
      </p>
    );
  }
  return (
    <img
      src={previewUrl}
      alt={translator.format("media.previewAlt", {
        filename: detail.filename,
      })}
      className="max-h-64 w-auto max-w-full rounded-md border border-border object-contain"
    />
  );
}

function DetailMetadata({
  detail,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
}): ReactElement {
  const { formatters } = useWebI18n();
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">
            {translator.format("media.dimensionsLabel")}
          </dt>
          <dd>
            {detail.width !== null && detail.height !== null
              ? translator.format("media.dimensionsValue", {
                  width: formatters.formatNumber(detail.width),
                  height: formatters.formatNumber(detail.height),
                })
              : translator.format("media.unknownValue")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {translator.format("media.sizeLabel")}
          </dt>
          <dd>{formatBytes(detail.byteLength, formatters, translator)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {translator.format("media.typeLabel")}
          </dt>
          <dd>
            {detail.contentType ?? translator.format("media.unknownValue")}
          </dd>
        </div>
      </dl>
      <div>
        <h3 className="font-medium">
          {translator.format("media.suggestedAltLabel")}
        </h3>
        <p className="mt-1 rounded-md border border-border bg-muted/40 px-3 py-2">
          {detail.suggestedAlt || translator.format("media.unknownValue")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {translator.format("media.suggestedAltHint")}
        </p>
      </div>
    </>
  );
}

function DetailUsage({
  detail,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
}): ReactElement {
  return (
    <div>
      <h3 className="font-medium">{translator.format("media.usageTitle")}</h3>
      <ul className="mt-1 space-y-1 text-muted-foreground">
        <li>
          {translator.format("media.usageDraft", {
            count: detail.usage.draftCount,
          })}
        </li>
        <li>
          {translator.format("media.usageLive", {
            count: detail.usage.liveCount,
          })}
        </li>
        <li>
          {translator.format("media.usageHolds", {
            count: detail.usage.holdCount,
          })}
        </li>
      </ul>
    </div>
  );
}

function DetailPlacements({
  detail,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
}): ReactElement {
  return (
    <div>
      <h3 className="font-medium">
        {translator.format("media.placementsTitle")}
      </h3>
      {detail.placements.length === 0 ? (
        <p className="mt-1 text-muted-foreground">
          {translator.format("media.placementsEmpty")}
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {detail.placements.map((placement) => (
            <li
              key={`${placement.kind}:${placement.pageId}:${placement.blockId}`}
              className="break-words"
            >
              {translator.format("media.placementItem", {
                kind: translator.format(
                  placement.kind === "live"
                    ? "media.placementLive"
                    : "media.placementDraft",
                ),
                pageId: placement.pageId,
                blockId: placement.blockId,
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DetailHoldItem({
  hold,
  filename,
  translator,
  busy,
  onReleaseHold,
}: {
  readonly hold: MediaAssetDetail["holds"][number];
  readonly filename: string;
  readonly translator: MediaTranslator;
  readonly busy: boolean;
  readonly onReleaseHold: (holdId: string) => void;
}): ReactElement {
  const { formatters } = useWebI18n();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className="break-words">
        {translator.format("media.holdItem", {
          scopeKind: translator.format(
            hold.scopeKind === "page"
              ? "media.holdScopePage"
              : "media.holdScopeWorkingCopy",
          ),
          scopeId: hold.scopeId,
          date: formatters.formatDate(hold.acquiredAt),
        })}
      </span>
      <TypedConfirmDialog
        trigger={
          <Button type="button" size="sm" variant="secondary" disabled={busy}>
            {translator.format("media.releaseHoldButton")}
          </Button>
        }
        title={translator.format("media.releaseHoldDialogTitle")}
        description={translator.format("media.releaseHoldDialogDescription", {
          filename,
        })}
        requiredPhrase={filename}
        confirmLabel={translator.format("media.releaseHoldConfirmButton")}
        pending={busy}
        onConfirm={() => onReleaseHold(hold.id)}
      />
    </li>
  );
}

function DetailHolds({
  detail,
  translator,
  busy,
  onReleaseHold,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
  readonly busy: boolean;
  readonly onReleaseHold: (holdId: string) => void;
}): ReactElement {
  return (
    <div>
      <h3 className="font-medium">{translator.format("media.holdsTitle")}</h3>
      {detail.holds.length === 0 ? (
        <p className="mt-1 text-muted-foreground">
          {translator.format("media.holdsEmpty")}
        </p>
      ) : (
        <ul className="mt-1 space-y-2">
          {detail.holds.map((hold) => (
            <DetailHoldItem
              key={hold.id}
              hold={hold}
              filename={detail.filename}
              translator={translator}
              busy={busy}
              onReleaseHold={onReleaseHold}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function DetailVariants({
  detail,
  translator,
}: {
  readonly detail: MediaAssetDetail;
  readonly translator: MediaTranslator;
}): ReactElement {
  const { formatters } = useWebI18n();
  return (
    <div>
      <h3 className="font-medium">
        {translator.format("media.variantsTitle")}
      </h3>
      {detail.variants.length === 0 ? (
        <p className="mt-1 text-muted-foreground">
          {translator.format("media.variantsEmpty")}
        </p>
      ) : (
        <ul className="mt-1 space-y-1 text-muted-foreground">
          {detail.variants.map((variant) => (
            <li key={variant.width}>
              {translator.format("media.variantItem", {
                width: formatters.formatNumber(variant.width),
                height: formatters.formatNumber(variant.height),
                size: formatBytes(variant.byteLength, formatters, translator),
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReplacePlacementList({
  draftPlacements,
  selectedPlacements,
  translator,
  onTogglePlacement,
}: {
  readonly draftPlacements: MediaAssetDetail["placements"];
  readonly selectedPlacements: ReadonlySet<string>;
  readonly translator: MediaTranslator;
  readonly onTogglePlacement: (pageId: string, blockId: string) => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      {draftPlacements.map((placement) => {
        const key = placementKey(placement.pageId, placement.blockId);
        return (
          <label key={key} className="flex min-w-0 items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={selectedPlacements.has(key)}
              onChange={() =>
                onTogglePlacement(placement.pageId, placement.blockId)
              }
            />
            <span className="break-words">
              {translator.format("media.placementItem", {
                kind: translator.format("media.placementDraft"),
                pageId: placement.pageId,
                blockId: placement.blockId,
              })}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function ReplaceTargetSelect({
  otherReady,
  controller,
  translator,
}: {
  readonly otherReady: readonly MediaAsset[];
  readonly controller: DetailController;
  readonly translator: MediaTranslator;
}): ReactElement {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{translator.format("media.replaceTargetLabel")}</span>
      <select
        value={controller.targetAssetId}
        onChange={(event) => controller.setTargetAssetId(event.target.value)}
        className="w-full min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm"
      >
        <option value="">
          {translator.format("media.replaceTargetPlaceholder")}
        </option>
        {otherReady.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.filename}
          </option>
        ))}
      </select>
    </label>
  );
}

interface DetailReplaceSectionProps {
  readonly draftPlacements: MediaAssetDetail["placements"];
  readonly otherReady: readonly MediaAsset[];
  readonly controller: DetailController;
  readonly translator: MediaTranslator;
}

function DetailReplaceSection({
  draftPlacements,
  otherReady,
  controller,
  translator,
}: DetailReplaceSectionProps): ReactElement {
  const replaceDisabled =
    controller.busy ||
    controller.targetAssetId.length === 0 ||
    controller.selectedPlacements.size === 0;
  return (
    <div className="border-t border-border pt-4">
      <h3 className="font-medium">{translator.format("media.replaceTitle")}</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {translator.format("media.replaceHint")}
      </p>
      {draftPlacements.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          {translator.format("media.replaceNoDraftHint")}
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <ReplacePlacementList
            draftPlacements={draftPlacements}
            selectedPlacements={controller.selectedPlacements}
            translator={translator}
            onTogglePlacement={controller.togglePlacement}
          />
          <ReplaceTargetSelect
            otherReady={otherReady}
            controller={controller}
            translator={translator}
          />
          <div>
            <Button
              type="button"
              disabled={replaceDisabled}
              onClick={() => void controller.handleReplace()}
            >
              {translator.format("media.replaceButton")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailDeleteSection({
  detail,
  isBlockedFromDelete,
  busy,
  translator,
  onDelete,
}: {
  readonly detail: MediaAssetDetail;
  readonly isBlockedFromDelete: boolean;
  readonly busy: boolean;
  readonly translator: MediaTranslator;
  readonly onDelete: () => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      {isBlockedFromDelete ? (
        <AlertBanner tone="warn">
          {translator.format("media.deleteBlockedHint")}
        </AlertBanner>
      ) : null}
      <TypedConfirmDialog
        trigger={
          <Button
            type="button"
            variant="destructive"
            disabled={busy || isBlockedFromDelete}
          >
            {translator.format("media.deleteButton")}
          </Button>
        }
        title={translator.format("media.deleteDialogTitle")}
        description={translator.format("media.deleteDialogDescription", {
          filename: detail.filename,
        })}
        requiredPhrase={translator.format("media.deletePhrase")}
        confirmLabel={translator.format("media.deleteConfirmButton")}
        pending={busy}
        onConfirm={onDelete}
      />
    </div>
  );
}

interface AssetDetailContentProps {
  readonly detail: MediaAssetDetail;
  readonly previewUrl: string | null;
  readonly statusMeta: {
    readonly labelKey: MediaMessageKey;
    readonly tone: BadgeTone;
  };
  readonly translator: MediaTranslator;
  readonly otherReady: readonly MediaAsset[];
  readonly controller: DetailController;
  readonly onClose: () => void;
}

function AssetDetailSections({
  detail,
  previewUrl,
  statusMeta,
  translator,
  otherReady,
  controller,
}: Omit<AssetDetailContentProps, "onClose">): ReactElement {
  const isBlockedFromDelete = isAssetInUse(detail);
  return (
    <CardContent className="flex flex-col gap-5 text-sm">
      <DetailStatusRow
        detail={detail}
        statusMeta={statusMeta}
        translator={translator}
      />
      <DetailPreview
        detail={detail}
        previewUrl={previewUrl}
        translator={translator}
      />
      <DetailMetadata detail={detail} translator={translator} />
      <DetailUsage detail={detail} translator={translator} />
      <DetailPlacements detail={detail} translator={translator} />
      <DetailHolds
        detail={detail}
        translator={translator}
        busy={controller.busy}
        onReleaseHold={(holdId) => void controller.handleReleaseHold(holdId)}
      />
      <DetailVariants detail={detail} translator={translator} />
      <DetailReplaceSection
        draftPlacements={controller.draftPlacements}
        otherReady={otherReady}
        controller={controller}
        translator={translator}
      />
      <DetailDeleteSection
        detail={detail}
        isBlockedFromDelete={isBlockedFromDelete}
        busy={controller.busy}
        translator={translator}
        onDelete={() => void controller.handleDelete()}
      />
    </CardContent>
  );
}

function AssetDetailContent({
  detail,
  previewUrl,
  statusMeta,
  translator,
  otherReady,
  controller,
  onClose,
}: AssetDetailContentProps): ReactElement {
  return (
    <Card>
      <AssetDetailHeader
        detail={detail}
        translator={translator}
        onClose={onClose}
      />
      <AssetDetailSections
        detail={detail}
        previewUrl={previewUrl}
        statusMeta={statusMeta}
        translator={translator}
        otherReady={otherReady}
        controller={controller}
      />
    </Card>
  );
}

function MediaFilterBar({
  search,
  filter,
  translator,
  onSearchChange,
  onFilterChange,
}: {
  readonly search: string;
  readonly filter: MediaFilter;
  readonly translator: MediaTranslator;
  readonly onSearchChange: (value: string) => void;
  readonly onFilterChange: (value: MediaFilter) => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <FormField
        label={translator.format("media.searchLabel")}
        hint={translator.format("media.searchCounter", {
          used: search.length,
          max: limits.media.searchMaxChars,
        })}
      >
        <Input
          type="search"
          maxLength={limits.media.searchMaxChars}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </FormField>
      <div
        role="group"
        aria-label={translator.format("media.filterLabel")}
        className="flex flex-wrap gap-2"
      >
        {FILTER_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={filter === option.value ? "primary" : "secondary"}
            aria-pressed={filter === option.value}
            onClick={() => onFilterChange(option.value)}
          >
            {translator.format(option.labelKey)}
          </Button>
        ))}
      </div>
    </div>
  );
}

function MediaTileThumbnail({
  asset,
}: {
  readonly asset: MediaAsset;
}): ReactElement {
  const translator = useMediaTranslator();
  const previewQuery = useQuery({
    queryKey: queryKeys.media.preview(asset.id, TILE_WIDTH),
    queryFn: () =>
      apiClient.media.previewAccess({
        assetId: asset.id,
        width: TILE_WIDTH,
      }),
    enabled: asset.status === "ready" && asset.kind !== "font",
  });
  const previewUrl = previewQuery.data?.url;
  if (asset.kind === "font") {
    // A font asset's deliverable is the sanitized WOFF2 itself: the tile
    // shows a font chip, never the binary as an image.
    return (
      <div className="flex h-32 flex-col items-center justify-center gap-2 rounded-md border border-border bg-muted/40">
        <StatusChip
          tone="neutral"
          label={translator.format("media.fontBadge")}
        />
        <span
          className="max-w-full truncate px-2 text-sm"
          title={asset.filename}
        >
          {asset.filename}
        </span>
      </div>
    );
  }
  if (asset.status === "ready" && previewUrl !== undefined) {
    return (
      <img
        src={previewUrl}
        alt=""
        className="h-32 w-full rounded-md border border-border object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="h-32 rounded-md border border-dashed border-border bg-muted/40"
    />
  );
}

function MediaTileStatus({
  asset,
  translator,
}: {
  readonly asset: MediaAsset;
  readonly translator: MediaTranslator;
}): ReactElement {
  const statusMeta = STATUS_META[asset.status];
  return (
    <>
      <div className="flex flex-wrap items-center gap-1">
        <StatusChip
          tone={statusMeta.tone}
          label={translator.format(statusMeta.labelKey)}
        />
        <StatusChip
          tone={isAssetInUse(asset) ? "neutral" : "good"}
          label={translator.format(
            isAssetInUse(asset)
              ? "media.usageStatusInUse"
              : "media.usageStatusUnused",
          )}
        />
      </div>
      {asset.status === "failed" && asset.failureReason ? (
        <p className="break-words text-xs text-muted-foreground">
          {asset.failureReason}
        </p>
      ) : null}
    </>
  );
}

function MediaAssetTile({
  asset,
  selected,
  translator,
  onSelect,
}: {
  readonly asset: MediaAsset;
  readonly selected: boolean;
  readonly translator: MediaTranslator;
  readonly onSelect: () => void;
}): ReactElement {
  const { formatters } = useWebI18n();
  return (
    <li className="min-w-0">
      <div
        className={`flex h-full flex-col gap-2 rounded-md border p-2 ${
          selected ? "border-primary" : "border-border"
        }`}
      >
        <MediaTileThumbnail asset={asset} />
        <div className="min-w-0 break-words font-medium">{asset.filename}</div>
        <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{formatBytes(asset.byteLength, formatters, translator)}</span>
          <span>
            {translator.format("media.statusUploaded", {
              date: formatters.formatDate(asset.createdAt),
            })}
          </span>
        </p>
        <MediaTileStatus asset={asset} translator={translator} />
        <div className="mt-auto">
          <Button
            type="button"
            size="sm"
            variant={selected ? "primary" : "secondary"}
            aria-label={translator.format("media.selectAssetLabel", {
              filename: asset.filename,
            })}
            onClick={onSelect}
          >
            {translator.format("media.detailTitle")}
          </Button>
        </div>
      </div>
    </li>
  );
}

function MediaAssetRows({
  assets,
  selectedAssetId,
  translator,
  onSelect,
}: {
  readonly assets: readonly MediaAsset[];
  readonly selectedAssetId: string | null;
  readonly translator: MediaTranslator;
  readonly onSelect: (assetId: string) => void;
}): ReactElement {
  return (
    <ul
      aria-label={translator.format("media.listLabel")}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
    >
      {assets.map((asset) => (
        <MediaAssetTile
          key={asset.id}
          asset={asset}
          selected={selectedAssetId === asset.id}
          translator={translator}
          onSelect={() => onSelect(asset.id)}
        />
      ))}
    </ul>
  );
}

interface MediaLibraryCardProps {
  readonly listQuery: ReturnType<typeof useInfiniteQuery<MediaListPage>>;
  readonly assets: readonly MediaAsset[];
  readonly search: string;
  readonly filter: MediaFilter;
  readonly trimmedSearch: string;
  readonly selectedAssetId: string | null;
  readonly translator: MediaTranslator;
  readonly onSearchChange: (value: string) => void;
  readonly onFilterChange: (value: MediaFilter) => void;
  readonly onSelect: (assetId: string) => void;
}

function MediaLoadMore({
  listQuery,
  translator,
}: {
  readonly listQuery: MediaLibraryCardProps["listQuery"];
  readonly translator: MediaTranslator;
}): ReactElement | null {
  if (!listQuery.hasNextPage) {
    return null;
  }
  return (
    <div className="mt-4 flex justify-center">
      <Button
        type="button"
        variant="secondary"
        disabled={listQuery.isFetchingNextPage}
        onClick={() => void listQuery.fetchNextPage()}
      >
        {translator.format("media.loadMoreButton")}
      </Button>
    </div>
  );
}

function MediaLibraryCard({
  listQuery,
  assets,
  search,
  filter,
  trimmedSearch,
  selectedAssetId,
  translator,
  onSearchChange,
  onFilterChange,
  onSelect,
}: MediaLibraryCardProps): ReactElement {
  const filtered = trimmedSearch.length > 0 || filter !== "all";
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <MediaFilterBar
          search={search}
          filter={filter}
          translator={translator}
          onSearchChange={onSearchChange}
          onFilterChange={onFilterChange}
        />
        <QueryStateView
          isLoading={listQuery.isPending}
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          isEmpty={assets.length === 0}
          emptyTitle={translator.format(
            filtered ? "media.emptySearchTitle" : "media.emptyTitle",
          )}
          emptyDescription={translator.format(
            filtered
              ? "media.emptySearchDescription"
              : "media.emptyDescription",
          )}
        >
          <MediaAssetRows
            assets={assets}
            selectedAssetId={selectedAssetId}
            translator={translator}
            onSelect={onSelect}
          />
          <MediaLoadMore listQuery={listQuery} translator={translator} />
        </QueryStateView>
      </CardContent>
    </Card>
  );
}

interface MediaListPage {
  readonly assets: MediaAsset[];
  readonly nextCursor: string | null;
  readonly usage: MediaUsage;
}

/**
 * Owner-scoped Media library (T06.11, D228/D234/D238/D239): upload intake,
 * quota summary, filename search, filter chips, 24-item cursor batches,
 * detail inspection with preview/usage/holds/variants, explicit replacement
 * of selected draft placements, and deletion guarded by references and holds.
 */
function useMediaLibraryState() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MediaFilter>("all");
  const trimmedSearch = useDeferredValue(search).trim();
  const listQuery = useInfiniteQuery({
    queryKey: queryKeys.media.list(trimmedSearch, filter),
    queryFn: ({ pageParam }) =>
      apiClient.media.list({
        search: trimmedSearch.length > 0 ? trimmedSearch : undefined,
        filter,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const assets = listQuery.data?.pages.flatMap((batch) => batch.assets) ?? [];
  const usage = listQuery.data?.pages[0]?.usage;
  return {
    search,
    setSearch,
    filter,
    setFilter,
    trimmedSearch,
    listQuery,
    assets,
    usage,
  };
}

function MediaUploadRow({
  usage,
  onUploaded,
  onError,
}: {
  readonly usage: MediaUsage | undefined;
  readonly onUploaded: (assetId: string, kind: MediaAssetKind) => void;
  readonly onError: (message: string) => void;
}): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <UploadCard onUploaded={onUploaded} onError={onError} />
      {usage !== undefined ? <QuotaSummary usage={usage} /> : null}
    </div>
  );
}

type MediaPageController = ReturnType<typeof useMediaLibraryState> & {
  readonly selectedAssetId: string | null;
  readonly flash: {
    readonly tone: "good" | "danger";
    readonly text: string;
  } | null;
  readonly setSelectedAssetId: (assetId: string | null) => void;
  readonly showFlash: (tone: "good" | "danger", text: string) => void;
};

function useMediaPageController(): MediaPageController {
  const library = useMediaLibraryState();
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [flash, setFlash] = useState<{
    readonly tone: "good" | "danger";
    readonly text: string;
  } | null>(null);
  const showFlash = (tone: "good" | "danger", text: string): void => {
    setFlash({ tone, text });
  };
  return { ...library, selectedAssetId, flash, setSelectedAssetId, showFlash };
}

function MediaDetailSlot({
  controller,
  translator,
}: {
  readonly controller: MediaPageController;
  readonly translator: MediaTranslator;
}): ReactElement | null {
  const { selectedAssetId, setSelectedAssetId, showFlash } = controller;
  if (selectedAssetId === null) {
    return null;
  }
  return (
    <AssetDetailPanel
      assetId={selectedAssetId}
      readyCandidates={controller.assets}
      onClose={() => setSelectedAssetId(null)}
      onReplaced={(newAssetId) => {
        setSelectedAssetId(newAssetId);
        showFlash("good", translator.format("media.replacedNotice"));
      }}
      onDeleted={() => {
        setSelectedAssetId(null);
        showFlash("good", translator.format("media.deletedNotice"));
      }}
      onHoldReleased={() =>
        showFlash("good", translator.format("media.holdReleasedNotice"))
      }
      onError={(message) => showFlash("danger", message)}
    />
  );
}

export function MediaPage(): ReactElement {
  const translator = useMediaTranslator();
  const controller = useMediaPageController();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <PageHeader
        title={translator.format("media.title")}
        subtitle={translator.format("media.subtitle")}
      />
      {controller.flash !== null ? (
        <StatusFlash
          tone={controller.flash.tone}
          message={controller.flash.text}
        />
      ) : null}
      <MediaUploadRow
        usage={controller.usage}
        onUploaded={(assetId, kind) => {
          controller.setSelectedAssetId(assetId);
          controller.showFlash(
            "good",
            translator.format(
              kind === "font"
                ? "media.fontUploadedNotice"
                : "media.uploadedNotice",
            ),
          );
        }}
        onError={(message) => controller.showFlash("danger", message)}
      />
      <MediaLibraryCard
        listQuery={controller.listQuery}
        assets={controller.assets}
        search={controller.search}
        filter={controller.filter}
        trimmedSearch={controller.trimmedSearch}
        selectedAssetId={controller.selectedAssetId}
        translator={translator}
        onSearchChange={controller.setSearch}
        onFilterChange={controller.setFilter}
        onSelect={controller.setSelectedAssetId}
      />
      <MediaDetailSlot controller={controller} translator={translator} />
    </div>
  );
}
