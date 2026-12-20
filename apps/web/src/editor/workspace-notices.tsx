import type { PageDocumentV1Draft } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import {
  AlertBanner,
  Button,
  CopyButton,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@saas/ui";
import { Link } from "react-router";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import type { BackupStatus } from "./backup-scheduler";
import type { ConflictReview } from "./remote-draft";
import type { EditorReadOnlyReason } from "./use-editor-state";
import type { ConflictController } from "./use-conflict";
import type { HandoffStatus, WriterLockStatus } from "./writer-lock";

/**
 * Editor notice banners and conflict dialogs (D231, D232, T06.03): read-only
 * lock/store states with retry or handoff actions, failed local saves with a
 * copy-draft escape hatch, reconnect backup failures, and the explicit
 * conflict compare / keep-local / use-remote choice.
 */

const POSTHOG_JSON_INDENT = 2;

export interface CopyDraftActionProps {
  readonly document: PageDocumentV1Draft;
}

export function CopyDraftAction({
  document,
}: CopyDraftActionProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <CopyButton
      value={JSON.stringify(document, null, POSTHOG_JSON_INDENT)}
      label={translator.format("editor.copyDraft")}
      copiedLabel={translator.format("editor.copiedDraft")}
      errorLabel={translator.format("common.copyFailed")}
    />
  );
}

export function UnreadableStoreBanner({
  onRetry,
}: {
  readonly onRetry: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="danger"
      title={translator.format("editor.lock.unreadableStoreTitle")}
      action={
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {translator.format("editor.lock.unreadableStoreRetry")}
        </Button>
      }
    >
      {translator.format("editor.lock.unreadableStoreDescription")}
    </AlertBanner>
  );
}

interface LockedElsewhereBannerProps {
  readonly handoffStatus: HandoffStatus;
  readonly onRetry: () => void;
  readonly onEditHere: () => void;
}

export function LockedElsewhereBanner({
  handoffStatus,
  onRetry,
  onEditHere,
}: LockedElsewhereBannerProps): ReactElement {
  const translator = useWebTranslator();
  const description =
    handoffStatus === "requesting"
      ? translator.format("editor.lock.handoffRequesting")
      : handoffStatus === "failed"
        ? translator.format("editor.lock.handoffRequestFailed")
        : translator.format("editor.lock.lockedElsewhereDescription");
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.lock.lockedElsewhereTitle")}
      action={
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={handoffStatus === "requesting"}
            onClick={onEditHere}
          >
            {translator.format("editor.lock.editInThisTab")}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            {translator.format("editor.lock.retry")}
          </Button>
        </div>
      }
    >
      {description}
    </AlertBanner>
  );
}

export function LockUnavailableBanner({
  onRetry,
}: {
  readonly onRetry: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.lock.unavailableTitle")}
      action={
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {translator.format("editor.lock.retry")}
        </Button>
      }
    >
      {translator.format("editor.lock.unavailableDescription")}
    </AlertBanner>
  );
}

export function SessionLostBanner(): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.lock.sessionLostTitle")}
      action={
        <Button asChild variant="secondary" size="sm">
          <Link to={routes.app.signIn()}>
            {translator.format("editor.lock.sessionLostAction")}
          </Link>
        </Button>
      }
    >
      {translator.format("editor.lock.sessionLostDescription")}
    </AlertBanner>
  );
}

export function RemoteUnavailableBanner({
  onRetry,
}: {
  readonly onRetry: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="info"
      title={translator.format("editor.remoteLoadFailedTitle")}
      action={
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {translator.format("editor.remoteLoadRetry")}
        </Button>
      }
    >
      {translator.format("editor.remoteLoadFailedDescription")}
    </AlertBanner>
  );
}

export function LocalSaveFailedBanner({
  document,
}: CopyDraftActionProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="danger"
      title={translator.format("editor.saveFailedTitle")}
      action={<CopyDraftAction document={document} />}
    >
      {translator.format("editor.saveFailedDescription")}
    </AlertBanner>
  );
}

export function HandoffFailedBanner({
  document,
}: CopyDraftActionProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="danger"
      title={translator.format("editor.lock.handoffFailedTitle")}
      action={<CopyDraftAction document={document} />}
    >
      {translator.format("editor.lock.handoffFailed")}
    </AlertBanner>
  );
}

interface ConflictBannerProps {
  readonly conflict: ConflictController;
  readonly onChooseRemote: () => void;
}

export function ConflictBanner({
  conflict,
  onChooseRemote,
}: ConflictBannerProps): ReactElement {
  const translator = useWebTranslator();
  const noReview = conflict.review === null;
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.conflictTitle")}
      action={
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={noReview}
            onClick={() => conflict.setCompareOpen(true)}
          >
            {translator.format("editor.conflictCompare")}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={conflict.busy || noReview}
            onClick={() => {
              void conflict.keepLocal();
            }}
          >
            {translator.format("editor.conflictKeepLocal")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={conflict.busy}
            onClick={onChooseRemote}
          >
            {translator.format("editor.conflictUseRemote")}
          </Button>
        </div>
      }
    >
      {conflict.message ?? translator.format("editor.conflictDescription")}
    </AlertBanner>
  );
}

function DraftSnapshot({
  label,
  document,
}: {
  readonly label: string;
  readonly document: PageDocumentV1Draft;
}): ReactElement {
  return (
    <section className="min-w-0" aria-label={label}>
      <h3 className="pb-1 text-control font-semibold">{label}</h3>
      <pre className="max-h-64 overflow-auto rounded-md border border-line bg-bg p-2 text-help whitespace-pre-wrap break-words">
        {JSON.stringify(document, null, POSTHOG_JSON_INDENT)}
      </pre>
    </section>
  );
}

export function ConflictCompareDialog({
  conflict,
  localDocument,
}: {
  readonly conflict: ConflictController;
  readonly localDocument: PageDocumentV1Draft;
}): ReactElement {
  const translator = useWebTranslator();
  const review: ConflictReview | null = conflict.review;
  return (
    <Dialog open={conflict.compareOpen} onOpenChange={conflict.setCompareOpen}>
      <DialogContent
        closeLabel={translator.format("common.close")}
        className="max-w-3xl"
      >
        <DialogHeader>
          <DialogTitle>{translator.format("editor.conflictTitle")}</DialogTitle>
          <DialogDescription>
            {translator.format("editor.conflictDescription")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 overflow-hidden md:grid-cols-2">
          <DraftSnapshot
            label={translator.format("editor.conflictLocalLabel")}
            document={localDocument}
          />
          {review !== null ? (
            <DraftSnapshot
              label={translator.format("editor.conflictRemoteLabel")}
              document={review.document}
            />
          ) : null}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" size="sm">
              {translator.format("editor.conflictCancel")}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface UseRemoteDialogProps {
  readonly conflict: ConflictController;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function UseRemoteConfirmDialog({
  conflict,
  open,
  onOpenChange,
}: UseRemoteDialogProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={translator.format("common.close")}>
        <DialogHeader>
          <DialogTitle>
            {translator.format("editor.conflictConfirmUseRemoteTitle")}
          </DialogTitle>
          <DialogDescription>
            {translator.format("editor.conflictConfirmUseRemoteDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" size="sm">
              {translator.format("editor.conflictCancel")}
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={conflict.busy}
            onClick={() => {
              void conflict.useRemote().then((done) => {
                if (done) {
                  onOpenChange(false);
                }
                return done;
              });
            }}
          >
            {translator.format("editor.conflictConfirmUseRemote")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface ConflictDialogsProps {
  readonly conflict: ConflictController;
  readonly localDocument: PageDocumentV1Draft;
  readonly confirmOpen: boolean;
  readonly onConfirmOpenChange: (open: boolean) => void;
}

export function ConflictDialogs({
  conflict,
  localDocument,
  confirmOpen,
  onConfirmOpenChange,
}: ConflictDialogsProps): ReactElement {
  return (
    <>
      <ConflictCompareDialog
        conflict={conflict}
        localDocument={localDocument}
      />
      <UseRemoteConfirmDialog
        conflict={conflict}
        open={confirmOpen}
        onOpenChange={onConfirmOpenChange}
      />
    </>
  );
}

export function BackupFailedBanner({
  onRetry,
}: {
  readonly onRetry: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="warn"
      title={translator.format("editor.status.backupFailed")}
      action={
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {translator.format("editor.retryConnection")}
        </Button>
      }
    >
      {translator.format("editor.remoteLoadFailedDescription")}
    </AlertBanner>
  );
}

export interface WorkspaceNoticesProps {
  readonly document: PageDocumentV1Draft;
  readonly readOnlyReason: EditorReadOnlyReason | null;
  readonly saveFailed: boolean;
  readonly lockStatus: WriterLockStatus;
  readonly handoffStatus: HandoffStatus;
  readonly handoffFailed: boolean;
  readonly sessionLost: boolean;
  readonly remoteUnavailable: boolean;
  readonly conflictActive: boolean;
  readonly conflict: ConflictController;
  readonly onRetryStore: () => void;
  readonly onRetryLock: () => void;
  readonly onEditHere: () => void;
  readonly onRetryRemote: () => void;
  readonly onChooseRemote: () => void;
  readonly backupStatus: BackupStatus;
}

function SyncNotices({
  props,
  onChooseRemote,
}: {
  readonly props: WorkspaceNoticesProps;
  readonly onChooseRemote: () => void;
}): ReactElement {
  return (
    <>
      {props.readOnlyReason === "unreadable-store" ? (
        <UnreadableStoreBanner onRetry={props.onRetryStore} />
      ) : null}
      {props.lockStatus === "locked-elsewhere" ? (
        <LockedElsewhereBanner
          handoffStatus={props.handoffStatus}
          onRetry={props.onRetryLock}
          onEditHere={props.onEditHere}
        />
      ) : null}
      {props.lockStatus === "unavailable" ? (
        <LockUnavailableBanner onRetry={props.onRetryLock} />
      ) : null}
      {props.sessionLost ? <SessionLostBanner /> : null}
      {props.remoteUnavailable && !props.sessionLost ? (
        <RemoteUnavailableBanner onRetry={props.onRetryRemote} />
      ) : null}
      {props.saveFailed ? (
        <LocalSaveFailedBanner document={props.document} />
      ) : null}
      {props.handoffFailed ? (
        <HandoffFailedBanner document={props.document} />
      ) : null}
      {props.backupStatus === "failed" ? (
        <BackupFailedBanner onRetry={props.onRetryRemote} />
      ) : null}
      {props.conflictActive ? (
        <ConflictBanner
          conflict={props.conflict}
          onChooseRemote={onChooseRemote}
        />
      ) : null}
    </>
  );
}

export function WorkspaceNotices(
  props: WorkspaceNoticesProps & {
    readonly onChooseRemote: () => void;
  },
): ReactElement {
  return (
    <div className="space-y-3">
      <SyncNotices props={props} onChooseRemote={props.onChooseRemote} />
    </div>
  );
}
