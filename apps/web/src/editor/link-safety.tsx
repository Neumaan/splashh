import {
  linkDestinationKind,
  type DestinationSafetyStatusItem,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { AlertBanner, Button, FormField, StatusChip, Textarea } from "@saas/ui";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";

export interface SubmitLinkAppealInput {
  readonly blockId?: string | null | undefined;
  readonly destination: string;
  readonly flagId: string;
  readonly note: string;
}

export interface LinkSafetyPort {
  getPageStatus(): Promise<readonly DestinationSafetyStatusItem[]>;
  checkDestinations(
    destinations: readonly string[],
  ): Promise<readonly DestinationSafetyStatusItem[]>;
  submitAppeal(input: SubmitLinkAppealInput): Promise<void>;
}

export interface LinkSafetyUiContext {
  readonly checking: boolean;
  getStatus(destination: string): DestinationSafetyStatusItem | undefined;
  onSubmitAppeal(input: SubmitLinkAppealInput): Promise<void>;
}

function mapReasonMessage(
  reasonCode: string | null,
  translator: WebTranslator,
): string {
  switch (reasonCode) {
    case "phishing":
      return translator.format("editor.safety.reasons.phishing");
    case "malware":
      return translator.format("editor.safety.reasons.malware");
    case "unwanted_software":
      return translator.format("editor.safety.reasons.unwantedSoftware");
    case "spam":
      return translator.format("editor.safety.reasons.spam");
    default:
      return translator.format("editor.safety.reasons.generic");
  }
}

function appealStatusMessage(
  appeal: NonNullable<DestinationSafetyStatusItem["appeal"]>,
  translator: WebTranslator,
): string {
  if (appeal.status === "pending") {
    return translator.format("editor.safety.appealStatus.pending");
  }
  if (appeal.status === "approved") {
    return translator.format("editor.safety.appealStatus.approved");
  }
  const hasReason =
    appeal.decisionReason !== null && appeal.decisionReason.trim().length > 0;
  return hasReason
    ? `${translator.format("editor.safety.appealStatus.rejected")} ${appeal.decisionReason}`
    : translator.format("editor.safety.appealStatus.rejected");
}

function SafetyBadgeRow({
  tone,
  label,
}: {
  readonly tone: "neutral" | "good";
  readonly label: string;
}): ReactElement {
  return (
    <div role="status" aria-live="polite" className="pt-1">
      <StatusChip tone={tone} label={label} />
    </div>
  );
}

interface AppealFormBoxProps {
  readonly blockId: string;
  readonly destination: string;
  readonly flagId: string;
  readonly readOnly: boolean;
  readonly onSubmitAppeal: (input: SubmitLinkAppealInput) => Promise<void>;
  readonly onSubmitted: () => void;
  readonly onCancel: () => void;
}

function AppealActionButtons({
  submitting,
  readOnly,
  onSubmit,
  onCancel,
}: {
  readonly submitting: boolean;
  readonly readOnly: boolean;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        disabled={submitting || readOnly}
        onClick={onSubmit}
      >
        {translator.format(
          submitting
            ? "editor.safety.appealSubmitting"
            : "editor.safety.appealSubmit",
        )}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={submitting}
        onClick={onCancel}
      >
        {translator.format("editor.safety.appealCancel")}
      </Button>
    </div>
  );
}

function AppealNoteField({
  note,
  noteError,
  disabled,
  onChange,
}: {
  readonly note: string;
  readonly noteError: string | null;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField
      label={translator.format("editor.safety.appealNoteLabel")}
      error={noteError ?? undefined}
      required
    >
      <Textarea
        value={note}
        disabled={disabled}
        maxLength={limits.safety.appealNoteMaxChars}
        rows={3}
        placeholder={translator.format("editor.safety.appealNotePlaceholder")}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </FormField>
  );
}

function AppealFormBox({
  blockId,
  destination,
  flagId,
  readOnly,
  onSubmitAppeal,
  onSubmitted,
  onCancel,
}: AppealFormBoxProps): ReactElement {
  const translator = useWebTranslator();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(): Promise<void> {
    const cleanNote = note.trim();
    if (cleanNote.length === 0) {
      setNoteError(translator.format("editor.safety.appealNoteRequired"));
      return;
    }
    setNoteError(null);
    setSubmitting(true);
    try {
      await onSubmitAppeal({ blockId, destination, flagId, note: cleanNote });
      setNote("");
      onSubmitted();
    } catch {
      setNoteError(translator.format("editor.safety.appealFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-border bg-bg p-3">
      <AppealNoteField
        note={note}
        noteError={noteError}
        disabled={submitting || readOnly}
        onChange={(value) => {
          setNote(value);
          if (noteError !== null) setNoteError(null);
        }}
      />
      <AppealActionButtons
        submitting={submitting}
        readOnly={readOnly}
        onSubmit={() => {
          void handleSubmit();
        }}
        onCancel={onCancel}
      />
    </div>
  );
}

interface BlockedDestinationNoticeProps {
  readonly blockId: string;
  readonly destination: string;
  readonly status: DestinationSafetyStatusItem;
  readonly readOnly: boolean;
  readonly onSubmitAppeal?:
    ((input: SubmitLinkAppealInput) => Promise<void>) | undefined;
}

function resolveAppealNotice(
  status: DestinationSafetyStatusItem,
  submitted: boolean,
  translator: WebTranslator,
): string | null {
  if (status.appeal !== null) {
    return appealStatusMessage(status.appeal, translator);
  }
  return submitted ? translator.format("editor.safety.appealSubmitted") : null;
}

function BlockedDestinationNotice({
  blockId,
  destination,
  status,
  readOnly,
  onSubmitAppeal,
}: BlockedDestinationNoticeProps): ReactElement {
  const translator = useWebTranslator();
  const [formOpen, setFormOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { flagId } = status;
  const canAppeal =
    !readOnly &&
    status.appeal === null &&
    !submitted &&
    flagId !== null &&
    onSubmitAppeal !== undefined;
  const appealNotice = resolveAppealNotice(status, submitted, translator);

  return (
    <div className="space-y-2 pt-1">
      <AlertBanner
        tone="danger"
        role="status"
        title={translator.format("editor.safety.blockedTitle")}
      >
        <p>{mapReasonMessage(status.reasonCode, translator)}</p>
        {appealNotice !== null ? (
          <p className="mt-1 font-medium">{appealNotice}</p>
        ) : null}
      </AlertBanner>
      {canAppeal && !formOpen ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setFormOpen(true)}
        >
          {translator.format("editor.safety.appealButton")}
        </Button>
      ) : null}
      {canAppeal && formOpen ? (
        <AppealFormBox
          blockId={blockId}
          destination={destination}
          flagId={flagId}
          readOnly={readOnly}
          onSubmitAppeal={onSubmitAppeal}
          onSubmitted={() => {
            setSubmitted(true);
            setFormOpen(false);
          }}
          onCancel={() => setFormOpen(false)}
        />
      ) : null}
    </div>
  );
}

export interface LinkSafetyStatusPanelProps {
  readonly blockId: string;
  readonly destination: string;
  readonly status?: DestinationSafetyStatusItem | undefined;
  readonly checking?: boolean | undefined;
  readonly readOnly: boolean;
  readonly onSubmitAppeal?:
    ((input: SubmitLinkAppealInput) => Promise<void>) | undefined;
}

/**
 * Accessible inline safety status and false-positive appeal panel for a link
 * destination (T07.05). Keeps technical identifiers off the UI and respects
 * `readOnly` mode.
 */
export function LinkSafetyStatusPanel({
  blockId,
  destination,
  status,
  checking = false,
  readOnly,
  onSubmitAppeal,
}: LinkSafetyStatusPanelProps): ReactElement | null {
  const translator = useWebTranslator();
  const trimmed = destination.trim();
  const isWeb = linkDestinationKind(trimmed) === "web";

  if (!checking && (status === undefined || !isWeb)) {
    return null;
  }
  if (checking) {
    return (
      <SafetyBadgeRow
        tone="neutral"
        label={translator.format("editor.safety.checking")}
      />
    );
  }
  if (status === undefined) {
    return null;
  }
  if (status.status === "safe") {
    return (
      <SafetyBadgeRow
        tone="good"
        label={translator.format("editor.safety.safe")}
      />
    );
  }
  if (status.status === "unknown") {
    return (
      <SafetyBadgeRow
        tone="neutral"
        label={translator.format("editor.safety.unknown")}
      />
    );
  }
  return (
    <BlockedDestinationNotice
      blockId={blockId}
      destination={trimmed}
      status={status}
      readOnly={readOnly}
      onSubmitAppeal={onSubmitAppeal}
    />
  );
}

function collectWebUrls(document: PageDocumentV1Draft): string[] {
  const urls = new Set<string>();
  const add = (value: string | undefined): void => {
    if (value === undefined) return;
    const trimmed = value.trim();
    if (linkDestinationKind(trimmed) === "web") {
      urls.add(trimmed);
    }
  };

  for (const link of document.profile?.links ?? []) {
    add(link.url);
  }
  for (const block of document.blocks ?? []) {
    if (block.type === "link" || block.type === "image") {
      add(block.data.destination);
    } else if (block.type === "social-icons") {
      for (const item of block.data.items ?? []) {
        add(item.url);
      }
    } else if (block.type === "video" || block.type === "music") {
      add(block.data.url);
    }
  }
  return [...urls];
}

const CHECK_DEBOUNCE_MS = 600;

function useInitialSafetyLoad(
  port: LinkSafetyPort | undefined,
  isOnline: boolean,
  applyItems: (items: readonly DestinationSafetyStatusItem[]) => void,
): void {
  useEffect(() => {
    if (port === undefined || !isOnline) {
      return undefined;
    }
    let active = true;
    void port
      .getPageStatus()
      .then((items) => {
        if (active) {
          applyItems(items);
        }
        return undefined;
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [port, isOnline, applyItems]);
}

function useLiveSafetyCheck(
  port: LinkSafetyPort | undefined,
  isOnline: boolean,
  webUrls: readonly string[],
  applyItems: (items: readonly DestinationSafetyStatusItem[]) => void,
): boolean {
  const [checking, setChecking] = useState(false);
  const urlKey = webUrls.join("\u0000");

  useEffect(() => {
    if (port === undefined || !isOnline || webUrls.length === 0) {
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setChecking(true);
      void port
        .checkDestinations(webUrls)
        .then((items) => {
          if (active) {
            applyItems(items);
          }
          return undefined;
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) {
            setChecking(false);
          }
        });
    }, CHECK_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [port, isOnline, urlKey, applyItems]);

  return checking;
}

export function useWorkspaceLinkSafety(options: {
  readonly port: LinkSafetyPort | undefined;
  readonly document: PageDocumentV1Draft;
  readonly isOnline: boolean;
}): LinkSafetyUiContext | undefined {
  const { port, document, isOnline } = options;
  const [statusMap, setStatusMap] = useState<
    ReadonlyMap<string, DestinationSafetyStatusItem>
  >(new Map());

  const applyItems = useCallback(
    (items: readonly DestinationSafetyStatusItem[]) => {
      setStatusMap((prev) => {
        const next = new Map(prev);
        for (const item of items) {
          next.set(item.destination, item);
        }
        return next;
      });
    },
    [],
  );

  const webUrls = useMemo(() => collectWebUrls(document), [document]);
  useInitialSafetyLoad(port, isOnline, applyItems);
  const checking = useLiveSafetyCheck(port, isOnline, webUrls, applyItems);

  const onSubmitAppeal = useCallback(
    async (input: SubmitLinkAppealInput) => {
      if (port === undefined) return;
      await port.submitAppeal(input);
      const refreshed = await port.getPageStatus().catch(() => []);
      applyItems(refreshed);
    },
    [port, applyItems],
  );

  return useMemo(() => {
    if (port === undefined) return undefined;
    return {
      checking,
      getStatus: (destination: string) => statusMap.get(destination.trim()),
      onSubmitAppeal,
    };
  }, [port, checking, statusMap, onSubmitAppeal]);
}
