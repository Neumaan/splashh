import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { DirtyLeaveDialog } from "../components/feedback";

export interface DirtyWorkEntry {
  readonly id: string;
  readonly isDirty?: boolean | undefined;
  readonly isPendingSave?: boolean | undefined;
  readonly hasSaveFailed?: boolean | undefined;
  readonly isPublishedDraft?: boolean | undefined;
}

interface NormalizedDirtyEntry {
  readonly isDirty: boolean;
  readonly isPendingSave: boolean;
  readonly hasSaveFailed: boolean;
  readonly isPublishedDraft: boolean;
}

export interface DirtyWorkSnapshot {
  readonly hasDirty: boolean;
  readonly hasPendingSave: boolean;
  readonly hasFailedSave: boolean;
  readonly hasUnresolvedWork: boolean;
}

export interface DirtyWorkContextValue {
  readonly snapshot: DirtyWorkSnapshot;
  readonly getSnapshot: () => DirtyWorkSnapshot;
  readonly setEntry: (entry: DirtyWorkEntry) => void;
  readonly removeEntry: (id: string) => void;
  readonly requestNavigation: (onProceed: () => void) => boolean;
}

const EMPTY_SNAPSHOT: DirtyWorkSnapshot = {
  hasDirty: false,
  hasPendingSave: false,
  hasFailedSave: false,
  hasUnresolvedWork: false,
};

const DirtyWorkContext = createContext<DirtyWorkContextValue | null>(null);

function computeSnapshot(
  entries: ReadonlyMap<string, NormalizedDirtyEntry>,
): DirtyWorkSnapshot {
  let hasDirty = false;
  let hasPendingSave = false;
  let hasFailedSave = false;

  for (const entry of entries.values()) {
    if (entry.isDirty) {
      hasDirty = true;
    }
    if (entry.isPendingSave) {
      hasPendingSave = true;
    }
    if (entry.hasSaveFailed) {
      hasFailedSave = true;
    }
  }

  // Saved unpublished drafts (`isPublishedDraft`) are safe to leave (`D214`).
  return {
    hasDirty,
    hasPendingSave,
    hasFailedSave,
    hasUnresolvedWork: hasDirty || hasPendingSave || hasFailedSave,
  };
}

function entriesEqual(
  prev: NormalizedDirtyEntry | undefined,
  next: NormalizedDirtyEntry,
): boolean {
  if (prev === undefined) {
    return false;
  }
  return (
    prev.isDirty === next.isDirty &&
    prev.isPendingSave === next.isPendingSave &&
    prev.hasSaveFailed === next.hasSaveFailed &&
    prev.isPublishedDraft === next.isPublishedDraft
  );
}

function useBeforeUnloadWarning(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [enabled]);
}

function useDirtyWorkRegistry() {
  const entriesRef = useRef<Map<string, NormalizedDirtyEntry>>(new Map());
  const [snapshot, setSnapshot] = useState<DirtyWorkSnapshot>(EMPTY_SNAPSHOT);
  const snapshotRef = useRef<DirtyWorkSnapshot>(EMPTY_SNAPSHOT);

  const syncSnapshot = useCallback(() => {
    const next = computeSnapshot(entriesRef.current);
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const setEntry = useCallback(
    (entry: DirtyWorkEntry) => {
      const normalized: NormalizedDirtyEntry = {
        isDirty: entry.isDirty === true,
        isPendingSave: entry.isPendingSave === true,
        hasSaveFailed: entry.hasSaveFailed === true,
        isPublishedDraft: entry.isPublishedDraft === true,
      };
      if (entriesEqual(entriesRef.current.get(entry.id), normalized)) {
        return;
      }
      entriesRef.current.set(entry.id, normalized);
      syncSnapshot();
    },
    [syncSnapshot],
  );

  const removeEntry = useCallback(
    (id: string) => {
      if (entriesRef.current.delete(id)) {
        syncSnapshot();
      }
    },
    [syncSnapshot],
  );

  const getSnapshot = useCallback(
    (): DirtyWorkSnapshot => snapshotRef.current,
    [],
  );

  return { snapshot, getSnapshot, setEntry, removeEntry };
}

/**
 * Coordinates dirty-work tracking, conditional `beforeunload` registration,
 * and accessible leave confirmation dialogs across editors and forms (`D214`).
 */
export function DirtyWorkProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { snapshot, getSnapshot, setEntry, removeEntry } =
    useDirtyWorkRegistry();
  const [pendingProceed, setPendingProceed] = useState<(() => void) | null>(
    null,
  );

  useBeforeUnloadWarning(snapshot.hasUnresolvedWork);

  const requestNavigation = useCallback(
    (onProceed: () => void): boolean => {
      if (!getSnapshot().hasUnresolvedWork) {
        onProceed();
        return true;
      }
      setPendingProceed(() => onProceed);
      return false;
    },
    [getSnapshot],
  );

  const value = useMemo<DirtyWorkContextValue>(
    () => ({ snapshot, getSnapshot, setEntry, removeEntry, requestNavigation }),
    [snapshot, getSnapshot, setEntry, removeEntry, requestNavigation],
  );

  return (
    <DirtyWorkContext.Provider value={value}>
      {children}
      <DirtyLeaveDialog
        open={pendingProceed !== null}
        onKeepEditing={() => setPendingProceed(null)}
        onDiscardAndLeave={() => {
          const proceed = pendingProceed;
          setPendingProceed(null);
          proceed?.();
        }}
      />
    </DirtyWorkContext.Provider>
  );
}

/**
 * Reads the active `DirtyWorkProvider` coordinator, or `null` outside one.
 */
export function useOptionalDirtyWork(): DirtyWorkContextValue | null {
  return useContext(DirtyWorkContext);
}

/**
 * Reads the active `DirtyWorkProvider` coordinator.
 */
export function useDirtyWork(): DirtyWorkContextValue {
  const context = useOptionalDirtyWork();
  if (context === null) {
    throw new Error("useDirtyWork must be used within a DirtyWorkProvider.");
  }
  return context;
}

/**
 * Registers a single editor/form entry with `DirtyWorkProvider` and updates
 * its state reactively without marking saved unpublished drafts as dirty (`D214`).
 */
export function useDirtyWorkEntry(entry: DirtyWorkEntry): void {
  const { setEntry, removeEntry } = useDirtyWork();
  const { id, isDirty, isPendingSave, hasSaveFailed, isPublishedDraft } = entry;

  useEffect(() => {
    setEntry({
      id,
      isDirty,
      isPendingSave,
      hasSaveFailed,
      isPublishedDraft,
    });
  }, [id, isDirty, isPendingSave, hasSaveFailed, isPublishedDraft, setEntry]);

  useEffect(() => {
    return () => {
      removeEntry(id);
    };
  }, [id, removeEntry]);
}
