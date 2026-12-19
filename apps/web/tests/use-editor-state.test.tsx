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
});
