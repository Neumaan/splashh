// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — the editor state hook (D231, D232, T06.04):
 *
 * - Status transitions `confirmed-remote` → `confirmed-local` →
 *   `confirmed-remote` → `conflict` as edits, confirmations and conflicts
 *   arrive.
 * - Every edit writes the owner/page working copy through the storage port;
 *   undo/redo ride on the bounded history.
 * - Pending unfinished field input is staged bounded and merged per field.
 * - Typing in one target coalesces inside the one-second window and splits
 *   after it (fake timers drive the session clock; the harness is driven
 *   imperatively through `act` because the coalescing needs a frozen clock).
 * - `readOnly`/`readOnlyReason` surface the unavailable-capability states,
 *   and a stored working copy is adopted — or reported unreadable — on mount.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { act, cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  useEditorState,
  type UseEditorStateOptions,
  type UseEditorStateResult,
} from "../src/editor/use-editor-state";
import {
  readWorkingCopy,
  workingCopyKey,
  writeWorkingCopy,
  type WorkingCopyEntry,
  type WorkingCopyStorage,
} from "../src/editor/working-copy";

expect.extend(jestDomMatchers);

interface PageState {
  readonly title: string;
}

const PAGE_ID = "page-1";
const OWNER_ID = "owner-1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const isPageState = (value: unknown): value is PageState =>
  isRecord(value) && typeof value["title"] === "string";

/** Builds a fresh in-memory storage port for one test. */
function memoryStorage(): WorkingCopyStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

let editor: UseEditorStateResult<PageState> | undefined;

function EditorHarness({
  options,
}: {
  readonly options: UseEditorStateOptions<PageState>;
}): null {
  const state = useEditorState(options);
  editor = state;
  return null;
}

function renderEditor(
  options: UseEditorStateOptions<PageState>,
): UseEditorStateResult<PageState> {
  render(createElement(EditorHarness, { options }));
  if (editor === undefined) {
    throw new Error("harness did not report the editor state");
  }
  return editor;
}

function current(): UseEditorStateResult<PageState> {
  if (editor === undefined) {
    throw new Error("harness did not report the editor state");
  }
  return editor;
}

function buildOptions(
  overrides: Partial<UseEditorStateOptions<PageState>> = {},
): UseEditorStateOptions<PageState> {
  return {
    ownerId: OWNER_ID,
    pageId: PAGE_ID,
    initial: { title: "initial" },
    isDocument: isPageState,
    storage: memoryStorage(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  editor = undefined;
});

describe("useEditorState — status and read-only states", () => {
  it("starts confirmed-remote with the initial state", () => {
    const state = renderEditor(buildOptions());
    expect(state.pageState).toStrictEqual({ title: "initial" });
    expect(state.status).toBe("confirmed-remote");
    expect(state.pending).toEqual([]);
    expect(state.canUndo).toBe(false);
    expect(state.canRedo).toBe(false);
    expect(state.readOnly).toBe(false);
    expect(state.readOnlyReason).toBeNull();
  });

  it("moves confirmed-local on edit, then remote, then conflict", () => {
    renderEditor(buildOptions());
    act(() => {
      current().applyPageState({ title: "edited" });
    });
    expect(current().status).toBe("confirmed-local");
    act(() => {
      current().confirmRemoteRevision(1);
    });
    expect(current().status).toBe("confirmed-remote");
    act(() => {
      current().reportConflict();
    });
    expect(current().status).toBe("conflict");
  });

  it("surfaces the read-only reason while the capability is unavailable", () => {
    renderEditor(buildOptions());
    act(() => {
      current().setReadOnly("lock-unavailable");
    });
    expect(current().readOnly).toBe(true);
    expect(current().readOnlyReason).toBe("lock-unavailable");
    act(() => {
      current().setReadOnly(null);
    });
    expect(current().readOnly).toBe(false);
    expect(current().readOnlyReason).toBeNull();
  });
});

describe("useEditorState — edits, undo/redo and persistence", () => {
  it("applies page state, persists the copy, and undoes and redoes it", () => {
    const storage = memoryStorage();
    renderEditor(buildOptions({ storage }));
    act(() => {
      current().applyPageState({ title: "edited" });
    });
    expect(current().pageState).toStrictEqual({ title: "edited" });
    expect(current().canUndo).toBe(true);

    const read = readWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      isPageState,
    );
    expect(read.status).toBe("present");
    expect(read.status === "present" ? read.entry.document.title : "").toBe(
      "edited",
    );

    act(() => {
      current().undo();
    });
    expect(current().pageState).toStrictEqual({ title: "initial" });
    expect(current().canRedo).toBe(true);
    act(() => {
      current().redo();
    });
    expect(current().pageState).toStrictEqual({ title: "edited" });
  });

  it("stages bounded pending input merged by block and field", () => {
    renderEditor(buildOptions());
    act(() => {
      current().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "half",
      });
    });
    expect(current().pending).toStrictEqual([
      { blockId: "b1", field: "title", value: "half" },
    ]);
    act(() => {
      current().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "retyped",
      });
    });
    expect(current().pending).toStrictEqual([
      { blockId: "b1", field: "title", value: "retyped" },
    ]);
    expect(current().status).toBe("confirmed-local");
  });

  it("clears one pending field or a whole block and persists the change", () => {
    const storage = memoryStorage();
    renderEditor(buildOptions({ storage }));
    act(() => {
      current().stagePendingInput({ blockId: "b1", field: "title", value: "" });
      current().stagePendingInput({ blockId: "b1", field: "alt", value: "x" });
      current().stagePendingInput({
        blockId: "b2",
        field: "title",
        value: "y",
      });
    });
    expect(current().pending).toHaveLength(3);

    act(() => {
      current().clearPendingInput("b1", "title");
    });
    expect(current().pending).toStrictEqual([
      { blockId: "b1", field: "alt", value: "x" },
      { blockId: "b2", field: "title", value: "y" },
    ]);
    const afterField = readWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      isPageState,
    );
    expect(afterField.status).toBe("present");
    expect(
      afterField.status === "present" ? afterField.entry.pending : [],
    ).toStrictEqual([
      { blockId: "b1", field: "alt", value: "x" },
      { blockId: "b2", field: "title", value: "y" },
    ]);

    act(() => {
      current().clearPendingInput("b1");
    });
    expect(current().pending).toStrictEqual([
      { blockId: "b2", field: "title", value: "y" },
    ]);
  });

  it("leaves state untouched when no pending entry matches", () => {
    const storage = memoryStorage();
    renderEditor(buildOptions({ storage }));
    act(() => {
      current().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "x",
      });
    });
    const before = readWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      isPageState,
    );
    expect(before.status).toBe("present");
    act(() => {
      current().clearPendingInput("missing", "field");
      current().clearPendingInput("b1", "missing");
    });
    expect(current().pending).toStrictEqual([
      { blockId: "b1", field: "title", value: "x" },
    ]);
    const after = readWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      isPageState,
    );
    expect(after.status).toBe("present");
    expect(after.status === "present" ? after.entry.revision : -1).toBe(
      before.status === "present" ? before.entry.revision : -2,
    );
  });
});

describe("useEditorState — typing coalescing (D232)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000_000_000);
  });

  it("groups a burst in one target and splits after the window", () => {
    renderEditor(buildOptions());
    act(() => {
      current().applyTyping("field", { title: "typed-a" });
    });
    act(() => {
      current().applyTyping("field", { title: "typed-b" });
    });
    vi.advanceTimersByTime(2_000);
    act(() => {
      current().applyTyping("field", { title: "typed-c" });
    });
    act(() => {
      current().undo();
    });
    expect(current().pageState).toStrictEqual({ title: "typed-b" });
    act(() => {
      current().undo();
    });
    expect(current().pageState).toStrictEqual({ title: "initial" });
  });
});

describe("useEditorState — working-copy adoption (D231)", () => {
  it("adopts a stored working copy on mount", () => {
    const storage = memoryStorage();
    const entry: WorkingCopyEntry<PageState> = {
      revision: 3,
      confirmedRemoteRevision: 2,
      savedAt: "2027-01-15T12:00:00Z",
      document: { title: "recovered" },
      pending: [{ blockId: "b1", field: "title", value: "unfinished" }],
    };
    writeWorkingCopy(storage, { ownerId: OWNER_ID, pageId: PAGE_ID }, entry);
    const state = renderEditor(buildOptions({ storage }));
    expect(state.pageState).toStrictEqual({ title: "recovered" });
    expect(state.pending).toStrictEqual(entry.pending);
    expect(state.status).toBe("confirmed-local");
  });

  it("reports an unreadable store as read-only instead of discarding work", () => {
    const storage = memoryStorage();
    storage.setItem(workingCopyKey(OWNER_ID, PAGE_ID), "{not-json");
    const state = renderEditor(buildOptions({ storage }));
    expect(state.readOnly).toBe(true);
    expect(state.readOnlyReason).toBe("unreadable-store");
    expect(state.pageState).toStrictEqual({ title: "initial" });
  });

  it("adopts a stored working copy matching the remote revision as confirmed-remote", () => {
    const storage = memoryStorage();
    const entry: WorkingCopyEntry<PageState> = {
      revision: 2,
      confirmedRemoteRevision: 0,
      savedAt: "2027-01-15T12:00:00Z",
      document: { title: "synced" },
      pending: [],
      remoteEtag: "etag-1",
    };
    writeWorkingCopy(storage, { ownerId: OWNER_ID, pageId: PAGE_ID }, entry);
    const state = renderEditor(
      buildOptions({
        storage,
        initialRemoteEtag: "etag-1",
        initialRemoteDocument: { title: "synced" },
      }),
    );
    expect(state.status).toBe("confirmed-remote");
    expect(state.confirmedRemoteRevision).toBe(2);
  });

  it("surfaces a conflict when the remote moved past stored local edits", () => {
    const storage = memoryStorage();
    const entry: WorkingCopyEntry<PageState> = {
      revision: 2,
      confirmedRemoteRevision: 0,
      savedAt: "2027-01-15T12:00:00Z",
      document: { title: "local-edit" },
      pending: [],
      remoteEtag: "etag-1",
    };
    writeWorkingCopy(storage, { ownerId: OWNER_ID, pageId: PAGE_ID }, entry);
    const state = renderEditor(
      buildOptions({
        storage,
        initialRemoteEtag: "etag-2",
        initialRemoteDocument: { title: "remote-edit" },
      }),
    );
    expect(state.status).toBe("conflict");
    expect(state.pageState).toStrictEqual({ title: "local-edit" });
  });

  it("treats a confirmed-absent remote as a local-only draft", () => {
    const state = renderEditor(buildOptions({ initialRemoteEtag: null }));
    expect(state.status).toBe("confirmed-local");
    expect(state.remoteEtag).toBeNull();
  });

  it("retries reading the store after the unreadable bytes are cleared", () => {
    const storage = memoryStorage();
    const key = workingCopyKey(OWNER_ID, PAGE_ID);
    storage.setItem(key, "{not-json");
    renderEditor(buildOptions({ storage }));
    expect(current().readOnlyReason).toBe("unreadable-store");
    storage.removeItem(key);
    act(() => {
      current().retryStoreRead();
    });
    expect(current().readOnly).toBe(false);
    expect(current().readOnlyReason).toBeNull();
  });
});

describe("useEditorState — lifecycle and remote reconciliation (D231, D232)", () => {
  it("keeps work in memory and flags saveFailed when the store write throws", () => {
    const storage: WorkingCopyStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => undefined,
    };
    renderEditor(buildOptions({ storage }));
    act(() => {
      current().applyPageState({ title: "in-memory" });
    });
    expect(current().pageState).toStrictEqual({ title: "in-memory" });
    expect(current().saveFailed).toBe(true);
  });

  it("reloads saved state from storage for a new writer after handoff", () => {
    const storage = memoryStorage();
    const state = renderEditor(buildOptions({ storage }));
    expect(state.pageState).toStrictEqual({ title: "initial" });
    writeWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      {
        revision: 4,
        confirmedRemoteRevision: 0,
        savedAt: "2027-01-15T12:00:00Z",
        document: { title: "from-other-tab" },
        pending: [],
      },
    );
    let reloaded = false;
    act(() => {
      reloaded = current().reloadFromStorage();
    });
    expect(reloaded).toBe(true);
    expect(current().pageState).toStrictEqual({ title: "from-other-tab" });
    expect(current().revision).toBe(4);
  });

  it("commits the current local state on demand for handoff", () => {
    const storage = memoryStorage();
    renderEditor(buildOptions({ storage }));
    act(() => {
      current().applyPageState({ title: "saved" });
    });
    let saved = false;
    act(() => {
      saved = current().commitLocalSave();
    });
    expect(saved).toBe(true);
    const read = readWorkingCopy(
      storage,
      { ownerId: OWNER_ID, pageId: PAGE_ID },
      isPageState,
    );
    expect(
      read.status === "present" ? read.entry.document : null,
    ).toStrictEqual({ title: "saved" });
  });

  it("adopts a remote draft and clears pending input after confirmation", () => {
    renderEditor(buildOptions({ initialRemoteEtag: "etag-1" }));
    act(() => {
      current().applyPageState({ title: "local" });
      current().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "half",
        error: "bad",
      });
    });
    act(() => {
      current().adoptRemote({ title: "remote" }, "etag-2");
    });
    expect(current().pageState).toStrictEqual({ title: "remote" });
    expect(current().pending).toStrictEqual([]);
    expect(current().remoteEtag).toBe("etag-2");
    expect(current().status).toBe("confirmed-remote");
  });

  it("reconciles unchanged, matched, adopted and conflicting remote revisions", () => {
    renderEditor(buildOptions({ initialRemoteEtag: "etag-1" }));
    let outcome = "";
    act(() => {
      outcome = current().reconcileRemote({ etag: "etag-1" });
    });
    expect(outcome).toBe("unchanged");

    act(() => {
      current().applyPageState({ title: "local" });
    });
    act(() => {
      outcome = current().reconcileRemote({
        etag: "etag-2",
        document: { title: "local" },
      });
    });
    expect(outcome).toBe("matched");
    expect(current().status).toBe("confirmed-remote");
    expect(current().remoteEtag).toBe("etag-2");

    act(() => {
      outcome = current().reconcileRemote({
        etag: "etag-3",
        document: { title: "remote-new" },
      });
    });
    expect(outcome).toBe("adopted");
    expect(current().pageState).toStrictEqual({ title: "remote-new" });

    act(() => {
      current().applyPageState({ title: "local-new" });
    });
    act(() => {
      outcome = current().reconcileRemote({
        etag: "etag-4",
        document: { title: "remote-conflict" },
      });
    });
    expect(outcome).toBe("conflict");
    expect(current().status).toBe("conflict");
    expect(current().pageState).toStrictEqual({ title: "local-new" });
  });

  it("resolves a conflict against the reviewed remote revision", () => {
    const storage = memoryStorage();
    renderEditor(buildOptions({ storage, initialRemoteEtag: "etag-1" }));
    act(() => {
      current().applyPageState({ title: "local" });
      current().reportConflict();
    });
    expect(current().status).toBe("conflict");
    act(() => {
      current().resolveConflict(1, "etag-2");
    });
    expect(current().status).toBe("confirmed-remote");
    expect(current().remoteEtag).toBe("etag-2");
    expect(current().confirmedRemoteRevision).toBe(1);
  });
});
