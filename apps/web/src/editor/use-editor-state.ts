import { useCallback, useEffect, useRef, useState } from "react";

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
export type EditorStatus =
  | "confirmed-local"
  | "confirmed-remote"
  | "conflict";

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
  applyPageState(next: T): void;
  applyTyping(target: string, next: T): void;
  stagePendingInput(entry: PendingInputEntry): void;
  undo(): void;
  redo(): void;
  confirmRemoteRevision(revision: number): void;
  reportConflict(): void;
  setReadOnly(reason: EditorReadOnlyReason | null): void;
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

  coreRef.current ??= {
    pageState: options.initial,
    pending: [],
    status: "confirmed-remote",
    readOnlyReason: null,
    revision: 0,
    confirmedRemoteRevision: 0,
    history: new BoundedUndoHistory<T>(),
  };
  copyRef.current ??= {
    storage: options.storage ?? browserStorage,
    ownerId: options.ownerId,
    pageId: options.pageId,
  };
  const copy = copyRef.current;

  const update = useCallback((updater: (core: EditorCore<T>) => EditorCore<T>) => {
    const current = coreRef.current;
    if (current !== null) {
      coreRef.current = updater(current);
      setRenderTick((tick) => tick + 1);
    }
  }, []);

  useEffect(() => {
    const read = readWorkingCopy<T>(copy.storage, copy);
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
  }, [copy, update]);

  const applyEdit = useCallback(
    (target: string, next: T) => {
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
    },
    [copy, update],
  );

  const stagePendingInput = useCallback(
    (entry: PendingInputEntry) => {
      update((core) =>
        persistCore(copy, core, {
          ...core,
          pending: mergePendingInput(core.pending, entry),
          revision: core.revision + 1,
        }),
      );
    },
    [copy, update],
  );

  const stepHistory = useCallback(
    (step: "undo" | "redo") => {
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
    },
    [copy, update],
  );

  const confirmRemoteRevision = useCallback(
    (revision: number) => {
      update((core) => ({
        ...core,
        status: "confirmed-remote",
        confirmedRemoteRevision: revision,
      }));
    },
    [update],
  );

  const reportConflict = useCallback(() => {
    update((core) => ({ ...core, status: "conflict" }));
  }, [update]);

  const setReadOnly = useCallback(
    (reason: EditorReadOnlyReason | null) => {
      update((core) => ({ ...core, readOnlyReason: reason }));
    },
    [update],
  );

  const core = coreRef.current;
  return {
    pageState: core.pageState,
    pending: core.pending,
    status: core.status,
    canUndo: core.history.canUndo(),
    canRedo: core.history.canRedo(),
    readOnly: core.readOnlyReason !== null,
    readOnlyReason: core.readOnlyReason,
    applyPageState: (next: T) => applyEdit(PAGE_STATE_TARGET, next),
    applyTyping: applyEdit,
    stagePendingInput,
    undo: () => stepHistory("undo"),
    redo: () => stepHistory("redo"),
    confirmRemoteRevision,
    reportConflict,
    setReadOnly,
  };
}
