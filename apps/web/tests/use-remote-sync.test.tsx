// @vitest-environment jsdom
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { act, cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  RemoteDraftPort,
  RemoteLoadOutcome,
  RemoteSaveOutcome,
  SaveDraftInput,
} from "../src/editor/remote-draft";
import type { RemoteSyncController } from "../src/editor/use-remote-sync";
import { useRemoteSync } from "../src/editor/use-remote-sync";
import {
  useEditorState,
  type UseEditorStateResult,
} from "../src/editor/use-editor-state";

/**
 * Behaviors under test — remote draft lifecycle (D231, D232, T06.03):
 *
 * - Backups run only when locked/writable, online, conflict-free and a
 *   validated JSON draft has unsynced local changes.
 * - Writes are conditional against the last known etag and confirm the exact
 *   revision only after the save outcome returns.
 * - Conflict outcomes pause remote writes and report conflict.
 * - Reconnect rechecks the session and server revision; session loss makes
 *   the editor read-only for sync while local editing stays in memory.
 */

function isDocument(value: unknown): value is PageDocumentV1Draft {
  return (
    typeof value === "object" &&
    value !== null &&
    "schemaVersion" in value &&
    (value as { readonly schemaVersion?: unknown }).schemaVersion ===
      PAGE_DOCUMENT_SCHEMA_VERSION
  );
}

function doc(text: string): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: text },
    blocks: [],
  };
}

function createPort(overrides: Partial<RemoteDraftPort> = {}) {
  const load = vi.fn((): Promise<RemoteLoadOutcome> =>
    Promise.resolve({
      status: "absent",
    }),
  );
  const save = vi.fn((_input: SaveDraftInput): Promise<RemoteSaveOutcome> =>
    Promise.resolve({
      status: "saved",
      etag: "etag-2",
      verified: false,
    }),
  );
  const recheckSession = vi.fn((): Promise<boolean> => Promise.resolve(true));
  const port: RemoteDraftPort = {
    load,
    save,
    recheckSession,
    ...overrides,
  };
  return { port, load, save, recheckSession };
}

interface HarnessProps {
  readonly port: RemoteDraftPort;
  readonly initialRemoteEtag: string | null | undefined;
  readonly enabled?: boolean;
  readonly backupIntervalMs?: number;
  readonly refreshConflict?: () => Promise<unknown>;
  readonly setRemoteUnavailable?: (unavailable: boolean) => void;
  readonly initialDocument?: PageDocumentV1Draft;
  readonly storage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
}

let editor: UseEditorStateResult<PageDocumentV1Draft> | undefined;
let sync: RemoteSyncController | undefined;

function Harness(props: HarnessProps): null {
  const storageRef = { current: props.storage };
  const editorState = useEditorState<PageDocumentV1Draft>({
    ownerId: "owner-1",
    pageId: "page-1",
    initial: props.initialDocument ?? doc("Asha"),
    isDocument,
    storage: storageRef.current,
    initialRemoteEtag: props.initialRemoteEtag,
    initialRemoteDocument:
      typeof props.initialRemoteEtag === "string" ? doc("Asha") : undefined,
  });
  const controller = useRemoteSync({
    editor: editorState,
    port: props.port,
    initialRemoteEtag: props.initialRemoteEtag,
    enabled: props.enabled ?? true,
    backupIntervalMs: props.backupIntervalMs ?? 1_000,
    refreshConflict: props.refreshConflict ?? (() => Promise.resolve(null)),
    setRemoteUnavailable: props.setRemoteUnavailable ?? (() => undefined),
  });
  editor = editorState;
  sync = controller;
  return null;
}

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function currentEditor(): UseEditorStateResult<PageDocumentV1Draft> {
  if (editor === undefined) throw new Error("editor not rendered");
  return editor;
}

function currentSync(): RemoteSyncController {
  if (sync === undefined) throw new Error("sync not rendered");
  return sync;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-19T10:00:00.000Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  editor = undefined;
  sync = undefined;
});

describe("useRemoteSync (D231, T06.03)", () => {
  it("writes validated draft JSON after the backup interval and confirms the exact revision", async () => {
    const { port, save } = createPort();
    const storage = memoryStorage();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        storage,
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(save).not.toHaveBeenCalled();

    act(() => {
      currentEditor().applyPageState(doc("Edited"));
    });
    expect(currentEditor().status).toBe("confirmed-local");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0]).toStrictEqual({
      document: doc("Edited"),
      baseEtag: "etag-1",
    });
    expect(currentEditor().status).toBe("confirmed-remote");
    expect(currentEditor().remoteEtag).toBe("etag-2");
    expect(currentSync().backup.backupStatus).toBe("backed-up");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not backup while disabled", async () => {
    const { port, save } = createPort();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        enabled: false,
        storage: memoryStorage(),
      }),
    );
    act(() => {
      currentEditor().applyPageState(doc("Edited"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("does not backup invalid draft state and respects offline state", async () => {
    const { port, save } = createPort();
    const forbidden: unknown = {
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      blocks: "not-an-array",
    };
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        storage: memoryStorage(),
      }),
    );
    act(() => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deliberately invalid saved state to prove the backup seam rejects it before any write
      currentEditor().applyPageState(forbidden as PageDocumentV1Draft);
    });
    await act(async () => {
      await currentSync().backup.triggerBackup();
    });
    expect(save).not.toHaveBeenCalled();
    expect(currentSync().backup.backupStatus).toBe("failed");

    act(() => {
      currentEditor().applyPageState(doc("Valid edit"));
      window.dispatchEvent(new Event("offline"));
    });
    expect(currentSync().backup.isOnline).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("pauses remote writes and reports conflict when a conditional write conflicts", async () => {
    const { port, save, load } = createPort();
    save.mockResolvedValue({ status: "conflict" });
    load.mockResolvedValue({
      status: "present",
      etag: "etag-server",
      document: doc("Remote"),
    });
    const refreshConflict = vi.fn((): Promise<null> => Promise.resolve(null));
    const storage = memoryStorage();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        refreshConflict,
        storage,
      }),
    );
    act(() => {
      currentEditor().applyPageState(doc("Local"));
    });
    expect(currentEditor().status).toBe("confirmed-local");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(currentEditor().status).toBe("conflict");
    expect(currentSync().backup.backupStatus).toBe("paused-conflict");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("surfaces a failed backup state when the save seam is unavailable", async () => {
    const { port, save } = createPort();
    save.mockResolvedValue({
      status: "unavailable",
      reason: "request-failed",
    });
    const setRemoteUnavailable = vi.fn();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        setRemoteUnavailable,
        storage: memoryStorage(),
      }),
    );
    act(() => {
      currentEditor().applyPageState(doc("Local"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(currentSync().backup.backupStatus).toBe("failed");
    expect(currentEditor().status).toBe("confirmed-local");
  });

  it("re-verifies session and server revisions on reconnect, adopting or flagging conflicts", async () => {
    const { port, load, recheckSession } = createPort();
    const refreshConflict = vi.fn((): Promise<null> => Promise.resolve(null));
    const setRemoteUnavailable = vi.fn();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        refreshConflict,
        setRemoteUnavailable,
        storage: memoryStorage(),
      }),
    );

    // Session expired: surface session loss and do not load.
    recheckSession.mockResolvedValueOnce(false);
    await act(async () => {
      await currentSync().reconnect();
    });
    expect(currentSync().sessionLost).toBe(true);
    expect(load).not.toHaveBeenCalled();

    // Session restored with remote unchanged since last sync: clear loss.
    recheckSession.mockResolvedValueOnce(true);
    load.mockResolvedValueOnce({
      status: "present",
      etag: "etag-1",
      document: doc("Asha"),
    });
    await act(async () => {
      await currentSync().reconnect();
    });
    expect(currentSync().sessionLost).toBe(false);
    expect(currentEditor().status).toBe("confirmed-remote");

    // Remote changed while local has unsynced edits: conflict + refresh.
    act(() => {
      currentEditor().applyPageState(doc("Local edit"));
    });
    recheckSession.mockResolvedValueOnce(true);
    load.mockResolvedValueOnce({
      status: "present",
      etag: "etag-2",
      document: doc("Remote edit"),
    });
    await act(async () => {
      await currentSync().reconnect();
    });
    expect(currentEditor().status).toBe("conflict");
    expect(refreshConflict).toHaveBeenCalled();

    // Remote unavailable: flag unavailable without discarding local work.
    recheckSession.mockResolvedValueOnce(true);
    load.mockResolvedValueOnce({
      status: "unavailable",
      reason: "read-failed",
    });
    await act(async () => {
      await currentSync().reconnect();
    });
    expect(setRemoteUnavailable).toHaveBeenLastCalledWith(true);
    expect(currentEditor().pageState).toStrictEqual(doc("Local edit"));
  });

  it("adopts a changed remote revision when local has no unsynced work", async () => {
    const { port, load, recheckSession } = createPort();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        storage: memoryStorage(),
      }),
    );
    expect(currentEditor().status).toBe("confirmed-remote");
    recheckSession.mockResolvedValueOnce(true);
    load.mockResolvedValueOnce({
      status: "present",
      etag: "etag-2",
      document: doc("Remote new"),
    });
    await act(async () => {
      await currentSync().reconnect();
    });
    expect(currentEditor().pageState).toStrictEqual(doc("Remote new"));
    expect(currentEditor().remoteEtag).toBe("etag-2");
    expect(currentEditor().status).toBe("confirmed-remote");
  });

  it("re-verifies when the browser reconnects", async () => {
    const { port, recheckSession, load } = createPort();
    render(
      createElement(Harness, {
        port,
        initialRemoteEtag: "etag-1",
        storage: memoryStorage(),
      }),
    );
    expect(currentSync()).toBeDefined();
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(currentSync().backup.isOnline).toBe(false);
    recheckSession.mockResolvedValue(true);
    load.mockResolvedValue({ status: "absent" });
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(currentSync().backup.isOnline).toBe(true);
    expect(recheckSession).toHaveBeenCalled();
  });
});
