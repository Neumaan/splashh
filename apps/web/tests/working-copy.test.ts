// @vitest-environment jsdom
/**
 * Behaviors under test — the working-copy seam (D231, D232, T06.04):
 *
 * - read/write/discard round trip through the storage port, namespaced by
 *   owner and page in localStorage.
 * - Unreadable bytes and a document that fails the caller's guard are
 *   reported as unreadable, never treated as an absent draft (D231).
 * - A failed write reports `unavailable` so work stays in memory (D232).
 * - Bounded pending-input merge: same block+field replaced in place, new
 *   entries appended, the list kept at `limits.editor.pendingInputEntries`.
 * - Explicit-discard requirement and the four reconcile outcomes.
 */
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  BrowserWorkingCopyStorage,
  discardWorkingCopy,
  mergePendingInput,
  readWorkingCopy,
  reconcileWorkingCopy,
  requiresExplicitDiscard,
  workingCopyKey,
  writeWorkingCopy,
  type PendingInputEntry,
  type WorkingCopyEntry,
  type WorkingCopyRef,
} from "../src/editor/working-copy";

interface PageState {
  readonly title: string;
}

const OWNER: WorkingCopyRef = { ownerId: "owner-1", pageId: "page-1" };
const OTHER_PAGE: WorkingCopyRef = { ownerId: "owner-1", pageId: "page-2" };
const OTHER_OWNER: WorkingCopyRef = { ownerId: "owner-2", pageId: "page-1" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const isPageState = (value: unknown): value is PageState =>
  isRecord(value) && typeof value["title"] === "string";

/** A guard for a different document shape, for the unreadable-document case. */
const isOtherState = (value: unknown): value is { level: number } =>
  isRecord(value) && typeof value["level"] === "number";

/** In-memory port double for the localStorage seam. */
class MemoryStorage {
  readonly #map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.#map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.#map.set(key, value);
  }

  removeItem(key: string): void {
    this.#map.delete(key);
  }
}

/** A port whose writes always fail, as a disabled store would. */
class FailingWritesStorage {
  getItem(): string | null {
    return null;
  }

  setItem(): void {
    throw new Error("quota");
  }

  removeItem(): void {
    return;
  }
}

function buildEntry(
  overrides: Partial<WorkingCopyEntry<PageState>> = {},
): WorkingCopyEntry<PageState> {
  return {
    revision: 2,
    confirmedRemoteRevision: 1,
    savedAt: "2027-01-15T12:00:00Z",
    document: { title: "Draft" },
    pending: [{ blockId: "b1", field: "title", value: "half-typed" }],
    ...overrides,
  };
}

describe("workingCopyKey", () => {
  it("namespaces the key by owner and page", () => {
    expect(workingCopyKey("owner-1", "page-1")).not.toBe(
      workingCopyKey("owner-1", "page-2"),
    );
    expect(workingCopyKey("owner-1", "page-1")).not.toBe(
      workingCopyKey("owner-2", "page-1"),
    );
    expect(workingCopyKey("owner-1", "page-1")).toContain(
      `${site.name.toLowerCase()}:working-copy:v1:owner-1:page-1`,
    );
  });
});

describe("read/write/discard round trip", () => {
  it("writes and reads the same entry back through the port", () => {
    const storage = new MemoryStorage();
    const entry = buildEntry();
    const write = writeWorkingCopy(storage, OWNER, entry);
    expect(write).toStrictEqual({ ok: true });
    expect(readWorkingCopy(storage, OWNER, isPageState)).toStrictEqual({
      status: "present",
      entry,
    });
  });

  it("discards the copy after an explicit choice", () => {
    const storage = new MemoryStorage();
    writeWorkingCopy(storage, OWNER, buildEntry());
    discardWorkingCopy(storage, OWNER);
    expect(readWorkingCopy(storage, OWNER, isPageState)).toStrictEqual({
      status: "absent",
    });
  });

  it("keeps owner/page copies apart in localStorage", () => {
    const storage = new BrowserWorkingCopyStorage();
    writeWorkingCopy(
      storage,
      OWNER,
      buildEntry({ document: { title: "One" } }),
    );
    writeWorkingCopy(
      storage,
      OTHER_PAGE,
      buildEntry({ document: { title: "Two" } }),
    );
    writeWorkingCopy(
      storage,
      OTHER_OWNER,
      buildEntry({ document: { title: "Three" } }),
    );
    const read = readWorkingCopy(storage, OWNER, isPageState);
    expect(read.status === "present" ? read.entry.document.title : "").toBe(
      "One",
    );
  });

  it("reports unreadable bytes instead of treating them as absent", () => {
    const storage = new MemoryStorage();
    storage.setItem(workingCopyKey(OWNER.ownerId, OWNER.pageId), "{not-json");
    expect(readWorkingCopy(storage, OWNER, isPageState)).toStrictEqual({
      status: "unreadable",
    });
  });

  it("reports a malformed envelope as unreadable", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      workingCopyKey(OWNER.ownerId, OWNER.pageId),
      JSON.stringify({ revision: "two" }),
    );
    expect(readWorkingCopy(storage, OWNER, isPageState)).toStrictEqual({
      status: "unreadable",
    });
  });

  it("reports a document that fails the caller's guard as unreadable", () => {
    const storage = new MemoryStorage();
    writeWorkingCopy(storage, OWNER, buildEntry());
    expect(readWorkingCopy(storage, OWNER, isOtherState)).toStrictEqual({
      status: "unreadable",
    });
  });

  it("reports a failed write so the caller keeps the work in memory", () => {
    const write = writeWorkingCopy(
      new FailingWritesStorage(),
      OWNER,
      buildEntry(),
    );
    expect(write).toStrictEqual({ ok: false, reason: "unavailable" });
  });
});

describe("mergePendingInput", () => {
  it("replaces an entry for the same block and field in place", () => {
    const first: PendingInputEntry = {
      blockId: "b1",
      field: "title",
      value: "old",
    };
    const second: PendingInputEntry = {
      blockId: "b2",
      field: "caption",
      value: "kept",
    };
    const merged = mergePendingInput([first, second], {
      blockId: "b1",
      field: "title",
      value: "new",
    });
    expect(merged).toStrictEqual([
      { blockId: "b1", field: "title", value: "new" },
      second,
    ]);
  });

  it("appends a new block/field entry", () => {
    const merged = mergePendingInput(
      [{ blockId: "b1", field: "title", value: "a" }],
      { blockId: "b1", field: "caption", value: "b" },
    );
    expect(merged).toHaveLength(2);
    expect(merged[merged.length - 1]).toStrictEqual({
      blockId: "b1",
      field: "caption",
      value: "b",
    });
  });

  it("keeps the most recent entries within the configured bound", () => {
    const bound = limits.editor.pendingInputEntries;
    const entries: PendingInputEntry[] = Array.from(
      { length: bound + 5 },
      (unused, index) => ({
        blockId: `b${index}`,
        field: "title",
        value: `v${index}`,
      }),
    );
    const merged = mergePendingInput(entries, {
      blockId: "extra",
      field: "title",
      value: "extra",
    });
    expect(merged).toHaveLength(bound);
    expect(merged[0]).toStrictEqual({
      blockId: "b6",
      field: "title",
      value: "v6",
    });
    expect(merged[merged.length - 1]).toStrictEqual({
      blockId: "extra",
      field: "title",
      value: "extra",
    });
  });
});

describe("requiresExplicitDiscard", () => {
  it("requires an explicit choice for unfinished field input", () => {
    expect(requiresExplicitDiscard(buildEntry())).toBe(true);
    expect(
      requiresExplicitDiscard(
        buildEntry({ pending: [], revision: 2, confirmedRemoteRevision: 2 }),
      ),
    ).toBe(false);
  });

  it("requires an explicit choice for local saves no remote revision covers", () => {
    expect(
      requiresExplicitDiscard(
        buildEntry({ pending: [], revision: 5, confirmedRemoteRevision: 2 }),
      ),
    ).toBe(true);
    expect(
      requiresExplicitDiscard(
        buildEntry({ pending: [], revision: 5, confirmedRemoteRevision: 5 }),
      ),
    ).toBe(false);
  });
});

describe("reconcileWorkingCopy", () => {
  it("returns in-sync when neither side holds work", () => {
    expect(
      reconcileWorkingCopy<PageState>({
        local: undefined,
        remoteRevision: undefined,
        remote: undefined,
      }),
    ).toBe("in-sync");
  });

  it("returns local-behind when only the remote exists", () => {
    expect(
      reconcileWorkingCopy<PageState>({
        local: undefined,
        remoteRevision: 3,
        remote: { title: "Remote" },
      }),
    ).toBe("local-behind");
  });

  it("returns local-ahead when no confirmed remote revision exists yet", () => {
    expect(
      reconcileWorkingCopy<PageState>({
        local: buildEntry(),
        remoteRevision: undefined,
        remote: undefined,
      }),
    ).toBe("local-ahead");
  });

  it("compares local saves against the confirmed remote revision", () => {
    const local = buildEntry({ revision: 4, confirmedRemoteRevision: 2 });
    expect(
      reconcileWorkingCopy<PageState>({
        local,
        remoteRevision: 3,
        remote: { title: "Remote" },
      }),
    ).toBe("local-ahead");
    expect(
      reconcileWorkingCopy<PageState>({
        local,
        remoteRevision: 9,
        remote: { title: "Remote" },
      }),
    ).toBe("local-behind");
  });

  it("returns in-sync when the same revision holds equal documents", () => {
    const local = buildEntry({
      revision: 4,
      confirmedRemoteRevision: 4,
      document: { title: "Same" },
    });
    expect(
      reconcileWorkingCopy<PageState>({
        local,
        remoteRevision: 4,
        remote: { title: "Same" },
      }),
    ).toBe("in-sync");
    expect(
      reconcileWorkingCopy<PageState>({
        local,
        remoteRevision: 4,
        remote: undefined,
      }),
    ).toBe("in-sync");
  });

  it("returns conflict when the same revision holds different documents", () => {
    const local = buildEntry({
      revision: 4,
      confirmedRemoteRevision: 4,
      document: { title: "Local" },
    });
    expect(
      reconcileWorkingCopy<PageState>({
        local,
        remoteRevision: 4,
        remote: { title: "Remote" },
      }),
    ).toBe("conflict");
  });
});
