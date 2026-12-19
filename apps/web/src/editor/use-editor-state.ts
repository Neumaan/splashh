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
 * The editor state hook (D231, D232, T06.04): wires the owner/page working
 * copy and the bounded undo history together. Every edit is written to
 * localStorage synchronously, undo/redo ride on the recorded history, and the
 * remote revision, conflict and read-only states are surfaced for the T06.03
 * editor wiring.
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
}

export interface UseEditorStateResult<T> {
  readonly pageState: T;
  readonly pending: readonly PendingInputEntry[];
  readonly status: EditorStatus;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly readOnly: boolean;
  readonly readOnlyReason: EditorReadOnlyReason | null;
  readonly applyPageState: (next: T) => void;
  readonly applyTyping: (target: string, next: T) => void;
  readonly stagePendingInput: (entry: PendingInputEntry) => void;
  readonly clearPendingInput: (blockId: string, field?: string) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly confirmRemoteRevision: (revision: number) => void;
  readonly reportConflict: () => void;
  readonly setReadOnly: (reason: EditorReadOnlyReason | null) => void;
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
  readonly history: BoundedUndoHistory<T>;
}

interface WorkingCopyWindow {
  readonly storage: WorkingCopyStorage;
  readonly ownerId: string;
  readonly pageId: string;
}

/** Writes the next core to the working copy; a failed write keeps the last
 * good local revision and preserves the work in memory (D232). */
function persistCore<T>(
  copy: WorkingCopyWindow,
  core: EditorCore<T>,
  next: EditorCore<T>,
): EditorCore<T> {
  const write = writeWorkingCopy(copy.storage, copy, {
    revision: next.revision,
    confirmedRemoteRevision: next.confirmedRemoteRevision,
    savedAt: new Date().toISOString(),
    document: next.pageState,
    pending: next.pending,
  });
  if (!write.ok) {
    return { ...next, revision: core.revision };
  }
  return { ...next, status: "confirmed-local" };
}

function createInitialCore<T>(initial: T): EditorCore<T> {
  return {
    pageState: initial,
    pending: [],
    status: "confirmed-remote",
    readOnlyReason: null,
    revision: 0,
    confirmedRemoteRevision: 0,
    history: new BoundedUndoHistory<T>(),
  };
}

/** Adopts a stored working copy on mount; unreadable bytes make the session
 * read-only instead of silently discarding work (D231). */
function adoptStoredWorkingCopy<T>(
  copy: WorkingCopyWindow,
  isDocument: (value: unknown) => value is T,
  update: (updater: (core: EditorCore<T>) => EditorCore<T>) => void,
): void {
  const read = readWorkingCopy<T>(copy.storage, copy, isDocument);
  if (read.status === "present") {
    const entry = read.entry;
    update((core) => ({
      ...core,
      pageState: entry.document,
      pending: entry.pending,
      revision: entry.revision,
      confirmedRemoteRevision: entry.confirmedRemoteRevision,
      status: "confirmed-local",
    }));
  } else if (read.status === "unreadable") {
    update((core) => ({ ...core, readOnlyReason: "unreadable-store" }));
  }
}

interface EditActions<T> {
  readonly applyEdit: (target: string, next: T) => void;
  readonly stagePendingInput: (entry: PendingInputEntry) => void;
  readonly clearPendingInput: (blockId: string, field?: string) => void;
  readonly stepHistory: (step: "undo" | "redo") => void;
}

interface StatusActions {
  readonly confirmRemoteRevision: (revision: number) => void;
  readonly reportConflict: () => void;
  readonly setReadOnly: (reason: EditorReadOnlyReason | null) => void;
}

function createPendingActions<T>(
  copy: WorkingCopyWindow,
  update: (updater: (core: EditorCore<T>) => EditorCore<T>) => void,
): Pick<EditActions<T>, "stagePendingInput" | "clearPendingInput"> {
  const stagePendingInput = (entry: PendingInputEntry): void => {
    update((core) =>
      persistCore(copy, core, {
        ...core,
        pending: mergePendingInput(core.pending, entry),
        revision: core.revision + 1,
      }),
    );
  };
  const clearPendingInput = (blockId: string, field?: string): void => {
    update((core) => {
      const nextPending =
        field === undefined
          ? core.pending.filter((entry) => entry.blockId !== blockId)
          : core.pending.filter(
              (entry) => entry.blockId !== blockId || entry.field !== field,
            );
      if (nextPending.length === core.pending.length) {
        return core;
      }
      return persistCore(copy, core, {
        ...core,
        pending: nextPending,
        revision: core.revision + 1,
      });
    });
  };
  return { stagePendingInput, clearPendingInput };
}

function createHistoryAction<T>(
  copy: WorkingCopyWindow,
  update: (updater: (core: EditorCore<T>) => EditorCore<T>) => void,
): EditActions<T>["stepHistory"] {
  return (step) => {
    update((core) => {
      const stepped =
        step === "undo"
          ? core.history.undo(core.pageState)
          : core.history.redo(core.pageState);
      if (stepped.state === null) {
        return core;
      }
      return persistCore(copy, core, {
        ...core,
        pageState: stepped.state,
        revision: core.revision + 1,
        history: stepped.history,
      });
    });
  };
}

function createEditActions<T>(
  copy: WorkingCopyWindow,
  update: (updater: (core: EditorCore<T>) => EditorCore<T>) => void,
): EditActions<T> {
  const applyEdit = (target: string, next: T): void => {
    update((core) => {
      const history = core.history.record(core.pageState, {
        target,
        at: Date.now(),
      });
      return persistCore(copy, core, {
        ...core,
        pageState: next,
        revision: core.revision + 1,
        history,
      });
    });
  };
  return {
    applyEdit,
    ...createPendingActions(copy, update),
    stepHistory: createHistoryAction(copy, update),
  };
}

function createStatusActions<T>(
  update: (updater: (core: EditorCore<T>) => EditorCore<T>) => void,
): StatusActions {
  const confirmRemoteRevision = (revision: number): void => {
    update((core) => ({
      ...core,
      status: "confirmed-remote",
      confirmedRemoteRevision: revision,
    }));
  };
  const reportConflict = (): void => {
    update((core) => ({ ...core, status: "conflict" }));
  };
  const setReadOnly = (reason: EditorReadOnlyReason | null): void => {
    update((core) => ({ ...core, readOnlyReason: reason }));
  };
  return { confirmRemoteRevision, reportConflict, setReadOnly };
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

  coreRef.current ??= createInitialCore(options.initial);
  copyRef.current ??= {
    storage: options.storage ?? browserStorage,
    ownerId: options.ownerId,
    pageId: options.pageId,
  };
  const copy = copyRef.current;

  const update = useCallback(
    (updater: (core: EditorCore<T>) => EditorCore<T>) => {
      const current = coreRef.current;
      if (current !== null) {
        coreRef.current = updater(current);
        setRenderTick((tick) => tick + 1);
      }
    },
    [],
  );

  useEffect(() => {
    // Mount-only adoption: the stored copy belongs to the session, and the
    // caller's document guard is stable for the editing session's lifetime.
    adoptStoredWorkingCopy(copy, options.isDocument, update);
  }, [copy, update]);

  const editActions = useMemo(
    () => createEditActions<T>(copy, update),
    [copy, update],
  );
  const statusActions = useMemo(() => createStatusActions<T>(update), [update]);

  const core = coreRef.current;
  return {
    pageState: core.pageState,
    pending: core.pending,
    status: core.status,
    canUndo: core.history.canUndo(),
    canRedo: core.history.canRedo(),
    readOnly: core.readOnlyReason !== null,
    readOnlyReason: core.readOnlyReason,
    applyPageState: (next: T) => editActions.applyEdit(PAGE_STATE_TARGET, next),
    applyTyping: editActions.applyEdit,
    stagePendingInput: editActions.stagePendingInput,
    clearPendingInput: editActions.clearPendingInput,
    undo: () => editActions.stepHistory("undo"),
    redo: () => editActions.stepHistory("redo"),
    confirmRemoteRevision: statusActions.confirmRemoteRevision,
    reportConflict: statusActions.reportConflict,
    setReadOnly: statusActions.setReadOnly,
  };
}
