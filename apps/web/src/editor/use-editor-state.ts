import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BoundedUndoHistory } from "./undo-history";
import {
  BrowserWorkingCopyStorage,
  mergePendingInput,
  readWorkingCopy,
  writeWorkingCopy,
  type PendingInputEntry,
  type WorkingCopyStorage,
} from "./working-copy";

/**
 * The editor state hook (D231, D232, T06.04/T06.03): wires the owner/page
 * working copy and the bounded undo history together. Every edit is written to
 * localStorage synchronously, undo/redo ride on the recorded history, and the
 * remote revision, conflict, save-failure and read-only states are surfaced.
 */

/** The local-vs-remote revision state the editor reports (D231). */
export type EditorStatus = "confirmed-local" | "confirmed-remote" | "conflict";

/**
 * Why editing is read-only. A conflict is not here: the local working copy
 * stays open and editable while remote sync and Publish pause (D231).
 */
export type EditorReadOnlyReason = "lock-unavailable" | "unreadable-store";

export interface UseEditorStateOptions<T> {
  readonly ownerId: string;
  readonly pageId: string;
  /** The confirmed state loaded before any local copy is adopted. */
  readonly initial: T;
  /** Narrows a stored working copy's document back to the editor state. */
  readonly isDocument: (value: unknown) => value is T;
  /** The storage port; defaults to the browser localStorage adapter. */
  readonly storage?: WorkingCopyStorage | undefined;
  /**
   * Last server revision token loaded with the page: `undefined` when the
   * server read was unavailable, `null` when the server confirmed no draft.
   */
  readonly initialRemoteEtag?: string | null | undefined;
  /** The server document loaded with `initialRemoteEtag`, for reconciliation. */
  readonly initialRemoteDocument?: T | undefined;
}

/** A server revision read used to compare against the working copy (D231). */
export interface RemoteDraftSnapshot<T> {
  readonly etag: string | null;
  readonly document?: T | undefined;
}

/** Result of comparing a server revision read with the in-memory draft (D231). */
export type ReconcileRemoteOutcome =
  "unchanged" | "matched" | "adopted" | "conflict";

interface LifecycleActions<T> {
  readonly confirmRemoteRevision: (revision: number, etag?: string) => void;
  readonly reportConflict: () => void;
  readonly setReadOnly: (reason: EditorReadOnlyReason | null) => void;
  readonly reloadFromStorage: () => boolean;
  readonly commitLocalSave: () => boolean;
  readonly retryStoreRead: () => void;
  readonly adoptRemote: (next: T, etag: string | null) => void;
  readonly reconcileRemote: (
    remote: RemoteDraftSnapshot<T>,
  ) => ReconcileRemoteOutcome;
  readonly resolveConflict: (revision: number, etag: string) => void;
}

export interface UseEditorStateResult<T> extends LifecycleActions<T> {
  readonly pageState: T;
  readonly pending: readonly PendingInputEntry[];
  readonly status: EditorStatus;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly readOnly: boolean;
  readonly readOnlyReason: EditorReadOnlyReason | null;
  readonly saveFailed: boolean;
  readonly isHydrated: boolean;
  readonly revision: number;
  readonly confirmedRemoteRevision: number;
  readonly remoteEtag: string | null;
  readonly applyPageState: (next: T) => void;
  readonly applyTyping: (target: string, next: T) => void;
  readonly sealTyping: () => void;
  readonly stagePendingInput: (entry: PendingInputEntry) => void;
  readonly clearPendingInput: (blockId: string, field?: string) => void;
  readonly undo: () => void;
  readonly redo: () => void;
}

const PAGE_STATE_TARGET = "page";
const browserStorage = new BrowserWorkingCopyStorage();

interface EditorCore<T> {
  readonly pageState: T;
  readonly pending: readonly PendingInputEntry[];
  readonly status: EditorStatus;
  readonly readOnlyReason: EditorReadOnlyReason | null;
  readonly revision: number;
  readonly confirmedRemoteRevision: number;
  readonly remoteEtag: string | null;
  readonly saveFailed: boolean;
  readonly hydrated: boolean;
  readonly history: BoundedUndoHistory<T>;
}

interface WorkingCopyWindow {
  readonly storage: WorkingCopyStorage;
  readonly ownerId: string;
  readonly pageId: string;
}

interface ReconcileContext<T> {
  readonly initial: T;
  readonly initialRemoteEtag: string | null | undefined;
  readonly initialRemoteDocument: T | undefined;
  readonly isDocument: (value: unknown) => value is T;
}

interface EditActions<T> {
  readonly applyEdit: (target: string, next: T, typing: boolean) => void;
  readonly stagePendingInput: (entry: PendingInputEntry) => void;
  readonly clearPendingInput: (blockId: string, field?: string) => void;
  readonly stepHistory: (step: "undo" | "redo") => void;
  readonly sealTyping: () => void;
}

type CoreUpdater<T> = (updater: (core: EditorCore<T>) => EditorCore<T>) => void;

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function writeCore<T>(copy: WorkingCopyWindow, next: EditorCore<T>): boolean {
  const write = writeWorkingCopy(copy.storage, copy, {
    revision: next.revision,
    confirmedRemoteRevision: next.confirmedRemoteRevision,
    savedAt: new Date().toISOString(),
    document: next.pageState,
    pending: next.pending,
    ...(next.remoteEtag === null ? {} : { remoteEtag: next.remoteEtag }),
  });
  return write.ok;
}

/**
 * Writes the next core to the working copy; a failed write keeps the work in
 * memory and flags the save failure (D232). A conflict stays a conflict while
 * the creator edits locally until an explicit choice resolves it (D231).
 */
function persistCore<T>(
  copy: WorkingCopyWindow,
  core: EditorCore<T>,
  next: EditorCore<T>,
  markDirty: boolean,
): EditorCore<T> {
  if (!writeCore(copy, next)) {
    return { ...next, revision: core.revision, saveFailed: true };
  }
  const status =
    markDirty && next.status !== "conflict" ? "confirmed-local" : next.status;
  return { ...next, saveFailed: false, status };
}

function persistRemoteState<T>(
  copy: WorkingCopyWindow,
  next: EditorCore<T>,
): EditorCore<T> {
  return writeCore(copy, next)
    ? { ...next, saveFailed: false }
    : { ...next, saveFailed: true };
}

function createInitialCore<T>(
  initial: T,
  initialRemoteEtag: string | null | undefined,
): EditorCore<T> {
  return {
    pageState: initial,
    pending: [],
    status: initialRemoteEtag === null ? "confirmed-local" : "confirmed-remote",
    readOnlyReason: null,
    revision: 0,
    confirmedRemoteRevision: 0,
    remoteEtag: initialRemoteEtag ?? null,
    saveFailed: false,
    hydrated: false,
    history: new BoundedUndoHistory<T>(),
  };
}

function adoptEntry<T>(
  core: EditorCore<T>,
  entry: {
    readonly revision: number;
    readonly confirmedRemoteRevision: number;
    readonly document: T;
    readonly pending: readonly PendingInputEntry[];
    readonly remoteEtag?: string | undefined;
  },
  options: { readonly freshHistory: boolean; readonly conflict: boolean },
): EditorCore<T> {
  return {
    ...core,
    pageState: entry.document,
    pending: entry.pending,
    revision: entry.revision,
    confirmedRemoteRevision: entry.confirmedRemoteRevision,
    remoteEtag: entry.remoteEtag ?? core.remoteEtag,
    status: options.conflict ? "conflict" : "confirmed-local",
    readOnlyReason: null,
    saveFailed: false,
    hydrated: true,
    history: options.freshHistory ? new BoundedUndoHistory<T>() : core.history,
  };
}

function readStored<T>(
  copy: WorkingCopyWindow,
  isDocument: (value: unknown) => value is T,
) {
  return readWorkingCopy<T>(copy.storage, copy, isDocument);
}

/**
 * Reconciles a stored working copy with the server revision loaded for the
 * page (D231): a different base revision with a different document is a
 * conflict, while the last confirmed remote revision with local edits stays a
 * local-ahead draft. An unknown server read keeps the stored etag.
 */
function reconcileStored<T>(
  core: EditorCore<T>,
  entry: {
    readonly revision: number;
    readonly confirmedRemoteRevision: number;
    readonly document: T;
    readonly pending: readonly PendingInputEntry[];
    readonly remoteEtag?: string | undefined;
  },
  context: ReconcileContext<T>,
): EditorCore<T> {
  const remoteEtag = context.initialRemoteEtag;
  if (remoteEtag === undefined) {
    return adoptEntry(core, entry, { freshHistory: false, conflict: false });
  }
  const remoteDocument = context.initialRemoteDocument ?? context.initial;
  const sameDocument = sameJson(entry.document, remoteDocument);
  const storedEtag = entry.remoteEtag;
  if (remoteEtag === null) {
    const nextCore = adoptEntry({ ...core, remoteEtag: null }, entry, {
      freshHistory: false,
      conflict: false,
    });
    return sameDocument
      ? { ...nextCore, status: "confirmed-local", remoteEtag: null }
      : { ...nextCore, remoteEtag: null };
  }
  if (storedEtag === remoteEtag) {
    if (sameDocument) {
      return {
        ...adoptEntry(core, entry, { freshHistory: false, conflict: false }),
        status: "confirmed-remote",
        remoteEtag,
        confirmedRemoteRevision: Math.max(
          entry.confirmedRemoteRevision,
          entry.revision,
        ),
      };
    }
    return {
      ...adoptEntry(core, entry, { freshHistory: false, conflict: false }),
      remoteEtag,
    };
  }
  if (sameDocument) {
    return {
      ...adoptEntry(core, entry, { freshHistory: false, conflict: false }),
      status: "confirmed-remote",
      remoteEtag,
      confirmedRemoteRevision: entry.revision,
    };
  }
  const conflict = storedEtag !== undefined;
  return {
    ...adoptEntry(core, entry, { freshHistory: false, conflict }),
    remoteEtag: storedEtag ?? null,
  };
}

function pendingWithout(
  pending: readonly PendingInputEntry[],
  blockId: string,
  field?: string,
): readonly PendingInputEntry[] {
  return pending.filter(
    (entry) =>
      entry.blockId !== blockId ||
      (field !== undefined && entry.field !== field),
  );
}

function applyEdit<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  target: string,
  next: T,
  typing: boolean,
): void {
  update((core) => {
    const baseHistory = typing ? core.history : core.history.seal();
    const history = baseHistory.record(core.pageState, {
      target,
      at: Date.now(),
    });
    return persistCore(
      copy,
      core,
      {
        ...core,
        pageState: next,
        revision: core.revision + 1,
        history,
      },
      true,
    );
  });
}

function stagePendingInput<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  entry: PendingInputEntry,
): void {
  update((core) =>
    persistCore(
      copy,
      core,
      {
        ...core,
        pending: mergePendingInput(core.pending, entry),
        revision: core.revision + 1,
      },
      true,
    ),
  );
}

function clearPendingInput<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  blockId: string,
  field?: string,
): void {
  update((core) => {
    const nextPending = pendingWithout(core.pending, blockId, field);
    if (nextPending.length === core.pending.length) {
      return core;
    }
    return persistCore(
      copy,
      core,
      {
        ...core,
        pending: nextPending,
        revision: core.revision + 1,
      },
      true,
    );
  });
}

function stepHistory<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  step: "undo" | "redo",
): void {
  update((core) => {
    const stepped =
      step === "undo"
        ? core.history.undo(core.pageState)
        : core.history.redo(core.pageState);
    if (stepped.state === null) {
      return core;
    }
    return persistCore(
      copy,
      core,
      {
        ...core,
        pageState: stepped.state,
        revision: core.revision + 1,
        history: stepped.history,
      },
      true,
    );
  });
}

function sealTyping<T>(update: CoreUpdater<T>): void {
  update((core) => ({ ...core, history: core.history.seal() }));
}

function createEditActions<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
): EditActions<T> {
  return {
    applyEdit: (target, next, typing) =>
      applyEdit(copy, update, target, next, typing),
    stagePendingInput: (entry) => stagePendingInput(copy, update, entry),
    clearPendingInput: (blockId, field) =>
      clearPendingInput(copy, update, blockId, field),
    stepHistory: (step) => stepHistory(copy, update, step),
    sealTyping: () => sealTyping(update),
  };
}

function confirmRemoteRevision<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  revision: number,
  etag?: string,
): void {
  update((core) => {
    const latest = core.revision > revision;
    const next: EditorCore<T> = {
      ...core,
      status:
        core.status === "conflict"
          ? "conflict"
          : latest
            ? "confirmed-local"
            : "confirmed-remote",
      confirmedRemoteRevision: Math.max(core.confirmedRemoteRevision, revision),
      remoteEtag: etag ?? core.remoteEtag,
    };
    return persistRemoteState(copy, next);
  });
}

function reloadCore<T>(
  copy: WorkingCopyWindow,
  context: ReconcileContext<T>,
  core: EditorCore<T>,
): EditorCore<T> {
  const read = readStored(copy, context.isDocument);
  if (read.status === "present") {
    return reconcileStored(core, read.entry, context);
  }
  if (read.status === "unreadable") {
    return { ...core, readOnlyReason: "unreadable-store", saveFailed: true };
  }
  return { ...core, readOnlyReason: null, saveFailed: false };
}

function adoptRemoteCore<T>(
  core: EditorCore<T>,
  next: T,
  etag: string | null,
): EditorCore<T> {
  return {
    ...core,
    pageState: next,
    pending: [],
    revision: 0,
    confirmedRemoteRevision: 0,
    remoteEtag: etag,
    status: "confirmed-remote",
    readOnlyReason: null,
    saveFailed: false,
    hydrated: true,
    history: new BoundedUndoHistory<T>(),
  };
}

function reloadFromStorageAction<T>(
  copy: WorkingCopyWindow,
  context: ReconcileContext<T>,
  update: CoreUpdater<T>,
): boolean {
  const read = readStored(copy, context.isDocument);
  if (read.status === "unreadable") {
    update((current) => ({
      ...current,
      readOnlyReason: "unreadable-store",
      saveFailed: true,
    }));
    return false;
  }
  update((current) => reloadCore(copy, context, current));
  return true;
}

interface RemoteReconcileOutcome<T> {
  readonly core: EditorCore<T>;
  readonly outcome: ReconcileRemoteOutcome;
}

function reconcileRemoteCore<T>(
  copy: WorkingCopyWindow,
  core: EditorCore<T>,
  remote: RemoteDraftSnapshot<T>,
): RemoteReconcileOutcome<T> {
  if (remote.etag === null) {
    if (core.remoteEtag === null) {
      return { core, outcome: "unchanged" };
    }
    const next: EditorCore<T> = { ...core, remoteEtag: null };
    return { core: persistRemoteState(copy, next), outcome: "unchanged" };
  }
  if (remote.etag === core.remoteEtag) {
    return { core, outcome: "unchanged" };
  }
  if (
    remote.document !== undefined &&
    sameJson(remote.document, core.pageState)
  ) {
    const next: EditorCore<T> = {
      ...core,
      remoteEtag: remote.etag,
      confirmedRemoteRevision: Math.max(
        core.confirmedRemoteRevision,
        core.revision,
      ),
      status: "confirmed-remote",
    };
    return { core: persistRemoteState(copy, next), outcome: "matched" };
  }
  const unsynced =
    core.revision > core.confirmedRemoteRevision || core.pending.length > 0;
  if (unsynced) {
    const next: EditorCore<T> = { ...core, status: "conflict" };
    return { core: persistRemoteState(copy, next), outcome: "conflict" };
  }
  if (remote.document !== undefined) {
    const adopted = adoptRemoteCore(core, remote.document, remote.etag);
    const next: EditorCore<T> = { ...adopted, pending: core.pending };
    return { core: persistRemoteState(copy, next), outcome: "adopted" };
  }
  const next: EditorCore<T> = { ...core, remoteEtag: remote.etag };
  return { core: persistRemoteState(copy, next), outcome: "unchanged" };
}

function resolveConflictCore<T>(
  copy: WorkingCopyWindow,
  core: EditorCore<T>,
  revision: number,
  etag: string,
): EditorCore<T> {
  const latest = core.revision > revision;
  const next: EditorCore<T> = {
    ...core,
    status: latest ? "confirmed-local" : "confirmed-remote",
    confirmedRemoteRevision: Math.max(core.confirmedRemoteRevision, revision),
    remoteEtag: etag,
  };
  return persistRemoteState(copy, next);
}

function reconcileRemoteAction<T>(
  copy: WorkingCopyWindow,
  update: CoreUpdater<T>,
  remote: RemoteDraftSnapshot<T>,
): ReconcileRemoteOutcome {
  let outcome: ReconcileRemoteOutcome = "unchanged";
  update((core) => {
    const result = reconcileRemoteCore(copy, core, remote);
    outcome = result.outcome;
    return result.core;
  });
  return outcome;
}

function createLifecycleActions<T>(
  copy: WorkingCopyWindow,
  context: ReconcileContext<T>,
  update: CoreUpdater<T>,
): LifecycleActions<T> {
  return {
    confirmRemoteRevision: (revision, etag) =>
      confirmRemoteRevision(copy, update, revision, etag),
    reportConflict: () => update((core) => ({ ...core, status: "conflict" })),
    setReadOnly: (reason) =>
      update((core) => ({ ...core, readOnlyReason: reason })),
    reloadFromStorage: () => reloadFromStorageAction(copy, context, update),
    commitLocalSave: () => {
      let ok = false;
      update((core) => {
        ok = writeCore(copy, core);
        return { ...core, saveFailed: !ok };
      });
      return ok;
    },
    retryStoreRead: () => adoptStoredWorkingCopy(copy, context, update),
    adoptRemote: (next, etag) =>
      update((core) =>
        persistRemoteState(copy, adoptRemoteCore(core, next, etag)),
      ),
    reconcileRemote: (remote) => reconcileRemoteAction(copy, update, remote),
    resolveConflict: (revision, etag) =>
      update((core) => resolveConflictCore(copy, core, revision, etag)),
  };
}

/**
 * Adopts a stored working copy on mount; unreadable bytes make the session
 * read-only instead of silently discarding work (D231).
 */
function adoptStoredWorkingCopy<T>(
  copy: WorkingCopyWindow,
  context: ReconcileContext<T>,
  update: CoreUpdater<T>,
): void {
  const read = readStored(copy, context.isDocument);
  if (read.status === "present") {
    update((core) => reconcileStored(core, read.entry, context));
  } else if (read.status === "unreadable") {
    update((core) => ({
      ...core,
      readOnlyReason: "unreadable-store",
      hydrated: true,
    }));
  } else {
    update((core) => ({
      ...core,
      readOnlyReason: null,
      hydrated: true,
    }));
  }
}

function buildResult<T>(
  core: EditorCore<T>,
  edit: EditActions<T>,
  lifecycle: LifecycleActions<T>,
): UseEditorStateResult<T> {
  return {
    pageState: core.pageState,
    pending: core.pending,
    status: core.status,
    canUndo: core.history.canUndo(),
    canRedo: core.history.canRedo(),
    readOnly: core.readOnlyReason !== null,
    readOnlyReason: core.readOnlyReason,
    saveFailed: core.saveFailed,
    isHydrated: core.hydrated,
    revision: core.revision,
    confirmedRemoteRevision: core.confirmedRemoteRevision,
    remoteEtag: core.remoteEtag,
    applyPageState: (next) => edit.applyEdit(PAGE_STATE_TARGET, next, false),
    applyTyping: (target, next) => edit.applyEdit(target, next, true),
    sealTyping: edit.sealTyping,
    stagePendingInput: edit.stagePendingInput,
    clearPendingInput: edit.clearPendingInput,
    undo: () => edit.stepHistory("undo"),
    redo: () => edit.stepHistory("redo"),
    confirmRemoteRevision: lifecycle.confirmRemoteRevision,
    reportConflict: lifecycle.reportConflict,
    setReadOnly: lifecycle.setReadOnly,
    reloadFromStorage: lifecycle.reloadFromStorage,
    commitLocalSave: lifecycle.commitLocalSave,
    retryStoreRead: lifecycle.retryStoreRead,
    adoptRemote: lifecycle.adoptRemote,
    reconcileRemote: lifecycle.reconcileRemote,
    resolveConflict: lifecycle.resolveConflict,
  };
}

/**
 * Holds the editor core for one owner/page session. The core lives in a ref
 * updated synchronously (localStorage writes are synchronous, D232's
 * per-keystroke save) with an explicit render tick, so an action never observes
 * a stale page state.
 */
export function useEditorState<T>(
  options: UseEditorStateOptions<T>,
): UseEditorStateResult<T> {
  const coreRef = useRef<EditorCore<T> | null>(null);
  const copyRef = useRef<WorkingCopyWindow | null>(null);
  const [, setRenderTick] = useState(0);
  const { isDocument } = options;

  coreRef.current ??= createInitialCore(
    options.initial,
    options.initialRemoteEtag,
  );
  copyRef.current ??= {
    storage: options.storage ?? browserStorage,
    ownerId: options.ownerId,
    pageId: options.pageId,
  };
  const copy = copyRef.current;

  const update = useCallback<CoreUpdater<T>>((updater) => {
    const current = coreRef.current;
    if (current !== null) {
      coreRef.current = updater(current);
      setRenderTick((tick) => tick + 1);
    }
  }, []);

  const initialRef = useRef(options.initial);
  const remoteEtagRef = useRef(options.initialRemoteEtag);
  const remoteDocRef = useRef(options.initialRemoteDocument);
  const context = useMemo<ReconcileContext<T>>(
    () => ({
      initial: initialRef.current,
      initialRemoteEtag: remoteEtagRef.current,
      initialRemoteDocument: remoteDocRef.current,
      isDocument,
    }),
    [isDocument],
  );

  useEffect(() => {
    adoptStoredWorkingCopy(copy, context, update);
  }, [copy, context, update]);

  const editActions = useMemo(
    () => createEditActions<T>(copy, update),
    [copy, update],
  );
  const lifecycle = useMemo(
    () => createLifecycleActions<T>(copy, context, update),
    [copy, context, update],
  );

  return buildResult(coreRef.current, editActions, lifecycle);
}
