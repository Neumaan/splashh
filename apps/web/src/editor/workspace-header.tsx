import { routes } from "@saas/config/routes";
import { Button, StatusChip, type BadgeTone } from "@saas/ui";
import { ArrowLeft, UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";
import { Link } from "react-router";

import { useWebTranslator } from "../lib/i18n";
import type { BackupStatus } from "./backup-scheduler";
import type { QrDownloadPort } from "./qr-download";
import { QrDownloadControl } from "./qr-download";
import type { EditorStatus } from "./use-editor-state";
import type { WriterLockStatus } from "./writer-lock";

/**
 * Editor top bar (D231, D232, T06.03): back link, page context, draft and
 * backup status, offline indicator, undo/redo and explicit lock handoff.
 */

const HEADER_ICON_SIZE = 16;

export interface WorkspaceHeaderProps {
  readonly pageId: string;
  readonly qrPort: QrDownloadPort;
  readonly pageTitle: string | null;
  readonly pageSlug: string;
  readonly editorStatus: EditorStatus;
  readonly backupStatus: BackupStatus;
  readonly isOnline: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly readOnly: boolean;
  readonly lockStatus: WriterLockStatus;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onReleaseLock: () => void;
}

function draftStatusTone(status: EditorStatus): BadgeTone {
  if (status === "conflict") return "warn";
  if (status === "confirmed-remote") return "good";
  return "info";
}

function backupStatusLabel(
  status: BackupStatus,
  translator: ReturnType<typeof useWebTranslator>,
): string | null {
  switch (status) {
    case "backing-up":
      return translator.format("editor.status.backupRunning");
    case "backed-up":
      return translator.format("editor.status.backupDone");
    case "failed":
      return translator.format("editor.status.backupFailed");
    case "paused-conflict":
      return translator.format("editor.status.backupPausedConflict");
    default:
      return null;
  }
}

interface StatusChipsProps {
  readonly editorStatus: EditorStatus;
  readonly backupStatus: BackupStatus;
  readonly isOnline: boolean;
}

function StatusChips(props: StatusChipsProps): ReactElement {
  const translator = useWebTranslator();
  const draftLabel =
    props.editorStatus === "conflict"
      ? translator.format("editor.status.conflict")
      : props.editorStatus === "confirmed-remote"
        ? translator.format("editor.status.confirmedRemote")
        : translator.format("editor.status.confirmedLocal");
  const backupLabel = backupStatusLabel(props.backupStatus, translator);
  return (
    <>
      <StatusChip
        tone={draftStatusTone(props.editorStatus)}
        label={draftLabel}
      />
      {!props.isOnline ? (
        <StatusChip
          tone="warn"
          label={translator.format("editor.status.offline")}
        />
      ) : null}
      {backupLabel !== null ? (
        <StatusChip
          tone={
            props.backupStatus === "failed" ||
            props.backupStatus === "paused-conflict"
              ? "warn"
              : "neutral"
          }
          label={backupLabel}
        />
      ) : null}
    </>
  );
}

interface HeaderActionsProps {
  readonly pageId: string;
  readonly qrPort: QrDownloadPort;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly readOnly: boolean;
  readonly lockStatus: WriterLockStatus;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onReleaseLock: () => void;
}

function HeaderActions(props: HeaderActionsProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <QrDownloadControl
        pageId={props.pageId}
        target={{ kind: "profile" }}
        port={props.qrPort}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={props.readOnly || !props.canUndo}
        aria-label={translator.format("editor.undoShortcut")}
        onClick={props.onUndo}
      >
        {translator.format("editor.undo")}
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={props.readOnly || !props.canRedo}
        aria-label={translator.format("editor.redoShortcut")}
        onClick={props.onRedo}
      >
        {translator.format("editor.redo")}
      </Button>
      {props.lockStatus === "acquired" ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={props.onReleaseLock}
        >
          {translator.format("editor.lock.handoff")}
        </Button>
      ) : null}
    </div>
  );
}

export function WorkspaceHeader(props: WorkspaceHeaderProps): ReactElement {
  const translator = useWebTranslator();
  const displayTitle =
    props.pageTitle ?? translator.format("editor.untitledPage");
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-3">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to={routes.app.pages()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-body text-muted hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <UiIcon icon={ArrowLeft} size={HEADER_ICON_SIZE} />
          <span>{translator.format("editor.backToPages")}</span>
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-heading font-semibold">
            {displayTitle}
          </h1>
          <p className="truncate text-help text-muted">
            {routes.public.creator(props.pageSlug)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusChips
          editorStatus={props.editorStatus}
          backupStatus={props.backupStatus}
          isOnline={props.isOnline}
        />
        <HeaderActions
          pageId={props.pageId}
          qrPort={props.qrPort}
          canUndo={props.canUndo}
          canRedo={props.canRedo}
          readOnly={props.readOnly}
          lockStatus={props.lockStatus}
          onUndo={props.onUndo}
          onRedo={props.onRedo}
          onReleaseLock={props.onReleaseLock}
        />
      </div>
    </header>
  );
}
