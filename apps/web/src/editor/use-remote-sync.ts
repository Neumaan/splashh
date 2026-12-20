import {
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { useCallback, useState } from "react";

import {
  useDraftBackupScheduler,
  type BackupResult,
  type UseDraftBackupSchedulerResult,
} from "./backup-scheduler";
import type { RemoteDraftPort, RemoteLoadOutcome } from "./remote-draft";
import type { UseEditorStateResult } from "./use-editor-state";

/**
 * Remote draft lifecycle (D231, D232, T06.03): ten-minute conditional backups
 * of validated JSON only, exact revision confirmation, reconnect session and
 * server re-verification, and session-loss read-only handling.
 */

export interface UseRemoteSyncOptions {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly port: RemoteDraftPort | undefined;
  readonly initialRemoteEtag: string | null | undefined;
  readonly enabled: boolean;
  readonly backupIntervalMs?: number | undefined;
  readonly refreshConflict: () => Promise<unknown>;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}

export interface RemoteSyncController {
  readonly backup: UseDraftBackupSchedulerResult;
  readonly sessionLost: boolean;
  readonly reconnect: () => Promise<void>;
}

async function loadRemoteDraft(
  port: RemoteDraftPort,
): Promise<RemoteLoadOutcome | null> {
  try {
    return await port.load();
  } catch {
    return null;
  }
}

async function checkSession(port: RemoteDraftPort): Promise<boolean> {
  try {
    return await port.recheckSession();
  } catch {
    return false;
  }
}

function useReconnect(
  options: UseRemoteSyncOptions & {
    readonly setRemoteKnown: (known: boolean) => void;
    readonly setSessionLost: (lost: boolean) => void;
  },
): () => Promise<void> {
  const {
    port,
    editor,
    refreshConflict,
    setRemoteUnavailable,
    setRemoteKnown,
    setSessionLost,
  } = options;
  return useCallback(async () => {
    if (port === undefined) {
      return;
    }
    const active = await checkSession(port);
    if (!active) {
      setSessionLost(true);
      return;
    }
    setSessionLost(false);
    const outcome = await loadRemoteDraft(port);
    if (outcome === null || outcome.status === "unavailable") {
      setRemoteUnavailable(true);
      return;
    }
    setRemoteUnavailable(false);
    setRemoteKnown(true);
    if (outcome.status === "absent") {
      editor.reconcileRemote({ etag: null });
      return;
    }
    const reconciled = editor.reconcileRemote({
      etag: outcome.etag,
      document: outcome.document,
    });
    if (reconciled === "conflict" || editor.status === "conflict") {
      await refreshConflict();
    }
  }, [
    port,
    editor,
    refreshConflict,
    setRemoteUnavailable,
    setRemoteKnown,
    setSessionLost,
  ]);
}

function useBackupWrite(options: {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly port: RemoteDraftPort | undefined;
  readonly remoteKnown: boolean;
  readonly sessionLost: boolean;
  readonly setRemoteUnavailable: (unavailable: boolean) => void;
}): () => Promise<BackupResult> {
  const { editor, port, remoteKnown, sessionLost, setRemoteUnavailable } =
    options;
  return useCallback(async (): Promise<BackupResult> => {
    if (port === undefined || !remoteKnown || sessionLost) {
      return { ok: false, reason: "unavailable" };
    }
    const parsed = pageDocumentV1DraftSchema.safeParse(editor.pageState);
    if (!parsed.success) {
      return { ok: false, reason: "unavailable" };
    }
    const revision = editor.revision;
    const baseEtag = editor.remoteEtag ?? undefined;
    try {
      const result = await port.save({
        document: parsed.data,
        ...(baseEtag === undefined ? {} : { baseEtag }),
      });
      if (result.status === "conflict") {
        editor.reportConflict();
        return { ok: false, reason: "conflict" };
      }
      if (result.status !== "saved") {
        return { ok: false, reason: "unavailable" };
      }
      editor.confirmRemoteRevision(revision, result.etag);
      setRemoteUnavailable(false);
      return { ok: true, etag: result.etag, verified: result.verified };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }, [editor, port, remoteKnown, sessionLost, setRemoteUnavailable]);
}

/**
 * Wires the backup scheduler, reconnect verification and session-loss state.
 */
export function useRemoteSync(
  options: UseRemoteSyncOptions,
): RemoteSyncController {
  const { editor, port, initialRemoteEtag, enabled, backupIntervalMs } =
    options;
  const [sessionLost, setSessionLost] = useState(false);
  const [remoteKnown, setRemoteKnown] = useState(
    port !== undefined && initialRemoteEtag !== undefined,
  );
  const reconnect = useReconnect({
    ...options,
    setRemoteKnown,
    setSessionLost,
  });
  const onBackup = useBackupWrite({
    editor,
    port,
    remoteKnown,
    sessionLost,
    setRemoteUnavailable: options.setRemoteUnavailable,
  });
  const backup = useDraftBackupScheduler({
    enabled: enabled && port !== undefined && remoteKnown && !sessionLost,
    hasUnsyncedChanges:
      editor.status === "confirmed-local" && editor.revision > 0,
    inConflict: editor.status === "conflict",
    intervalMs: backupIntervalMs,
    onBackup,
    onReconnect: reconnect,
  });
  return { backup, sessionLost, reconnect };
}
