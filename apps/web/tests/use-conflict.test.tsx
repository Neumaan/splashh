// @vitest-environment jsdom
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ConflictController } from "../src/editor/use-conflict";
import { useConflict } from "../src/editor/use-conflict";
import type {
  RemoteDraftPort,
  RemoteLoadOutcome,
  RemoteSaveOutcome,
  SaveDraftInput,
} from "../src/editor/remote-draft";
import {
  useEditorState,
  type UseEditorStateResult,
} from "../src/editor/use-editor-state";
import { WebI18nProvider, useWebTranslator } from "../src/lib/i18n";

/**
 * Behaviors under test — conflict comparison and resolution (D231, T06.03):
 *
 * - A conflict review loads the backed-up remote revision while local stays
 *   editable and remote writes pause.
 * - Keep-local writes conditionally against the reviewed remote etag and
 *   resolves only when the save succeeds.
 * - Use-remote requires the caller's explicit confirmation, reloads the
 *   backed-up draft and discards local pending input only after confirmation.
 * - A changed remote revision during review renews the conflict message.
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

function createPort() {
  const load = vi.fn((): Promise<RemoteLoadOutcome> =>
    Promise.resolve({
      status: "present",
      etag: "etag-remote",
      document: doc("Remote new"),
    }),
  );
  const save = vi.fn((_input: SaveDraftInput): Promise<RemoteSaveOutcome> =>
    Promise.resolve({
      status: "saved",
      etag: "etag-local",
      verified: false,
    }),
  );
  const port: RemoteDraftPort = {
    load,
    save,
    recheckSession: () => Promise.resolve(true),
  };
  return { port, load, save };
}

interface HarnessProps {
  readonly port: RemoteDraftPort;
  readonly initialRemoteEtag?: string | null;
  readonly initialRemoteDocument?: PageDocumentV1Draft;
  readonly onAnnounce?: (message: string) => void;
  readonly onRemoteUnavailable?: (unavailable: boolean) => void;
}

let editor: UseEditorStateResult<PageDocumentV1Draft> | undefined;
let conflict: ConflictController | undefined;

function Harness(props: HarnessProps): null {
  const translator = useWebTranslator();
  const editorState = useEditorState<PageDocumentV1Draft>({
    ownerId: "owner-1",
    pageId: "page-1",
    initial: doc("Remote base"),
    isDocument,
    initialRemoteEtag: props.initialRemoteEtag ?? "etag-1",
    initialRemoteDocument: props.initialRemoteDocument ?? doc("Remote base"),
  });
  const controller = useConflict({
    editor: editorState,
    port: props.port,
    initialRemoteEtag: props.initialRemoteEtag ?? "etag-1",
    initialRemoteDocument: props.initialRemoteDocument ?? doc("Remote base"),
    translator,
    announce: props.onAnnounce ?? (() => undefined),
    setRemoteUnavailable: props.onRemoteUnavailable ?? (() => undefined),
  });
  editor = editorState;
  conflict = controller;
  return null;
}

function renderHarness(props: HarnessProps): void {
  render(createElement(WebI18nProvider, null, createElement(Harness, props)));
}

function currentEditor(): UseEditorStateResult<PageDocumentV1Draft> {
  if (editor === undefined) throw new Error("editor not rendered");
  return editor;
}

function currentConflict(): ConflictController {
  if (conflict === undefined) throw new Error("conflict not rendered");
  return conflict;
}

async function enterConflict(port: RemoteDraftPort): Promise<void> {
  renderHarness({ port });
  act(() => {
    currentEditor().applyPageState(doc("Local edit"));
    currentEditor().stagePendingInput({
      blockId: "b1",
      field: "title",
      value: "unfinished",
      error: "required",
    });
    currentEditor().reportConflict();
  });
  await waitFor(() => {
    expect(currentConflict().review).not.toBeNull();
  });
}

afterEach(() => {
  cleanup();
  editor = undefined;
  conflict = undefined;
});

describe("useConflict (D231, T06.03)", () => {
  it("loads the remote review when a conflict starts and leaves local editable", async () => {
    const { port } = createPort();
    await enterConflict(port);

    expect(currentConflict().review).toStrictEqual({
      etag: "etag-remote",
      document: doc("Remote new"),
    });
    expect(currentEditor().pageState).toStrictEqual(doc("Local edit"));
    expect(currentEditor().pending).toHaveLength(1);
    expect(currentEditor().readOnly).toBe(false);

    act(() => {
      currentConflict().setCompareOpen(true);
    });
    expect(currentConflict().compareOpen).toBe(true);
  });

  it("keeps the local draft with a conditional write against the reviewed etag", async () => {
    const { port, save } = createPort();
    const announce = vi.fn();
    renderHarness({ port, onAnnounce: announce });
    act(() => {
      currentEditor().applyPageState(doc("Local edit"));
      currentEditor().reportConflict();
    });
    await waitFor(() => {
      expect(currentConflict().review).not.toBeNull();
    });

    await act(async () => {
      await currentConflict().keepLocal();
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0]).toStrictEqual({
      document: doc("Local edit"),
      baseEtag: "etag-remote",
    });
    expect(currentEditor().status).toBe("confirmed-remote");
    expect(currentEditor().remoteEtag).toBe("etag-local");
    expect(currentConflict().review).toBeNull();
    expect(currentConflict().message).toBe("Local draft kept and backed up.");
    expect(announce).toHaveBeenCalledWith("Local draft kept and backed up.");
  });

  it("keeps the conflict active and reports a failed keep-local write", async () => {
    const { port, save } = createPort();
    save.mockResolvedValue({ status: "unavailable", reason: "ambiguous" });
    await enterConflict(port);

    await act(async () => {
      await currentConflict().keepLocal();
    });
    expect(currentEditor().status).toBe("conflict");
    expect(currentConflict().review).not.toBeNull();
    expect(currentConflict().message).toBe(
      "The local draft could not be backed up. Check your connection and try again.",
    );
  });

  it("renews the conflict when the remote changed again during keep-local", async () => {
    const { port, save, load } = createPort();
    await enterConflict(port);

    save.mockResolvedValue({ status: "conflict" });
    load.mockResolvedValueOnce({
      status: "present",
      etag: "etag-newer",
      document: doc("Remote newer"),
    });
    await act(async () => {
      await currentConflict().keepLocal();
    });

    expect(currentEditor().status).toBe("conflict");
    expect(currentConflict().review?.etag).toBe("etag-newer");
    expect(currentConflict().message).toBe(
      "The backed-up draft changed again. Review the latest revision before choosing.",
    );
  });

  it("uses the backed-up draft only on explicit call, discarding local input", async () => {
    const { port, load } = createPort();
    const announce = vi.fn();
    renderHarness({ port, onAnnounce: announce });
    act(() => {
      currentEditor().applyPageState(doc("Local edit"));
      currentEditor().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "unfinished",
        error: "required",
      });
      currentEditor().reportConflict();
    });
    await waitFor(() => {
      expect(currentConflict().review).not.toBeNull();
    });
    act(() => {
      currentConflict().setCompareOpen(true);
    });

    let done = false;
    await act(async () => {
      done = await currentConflict().useRemote();
    });

    expect(done).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(currentEditor().pageState).toStrictEqual(doc("Remote new"));
    expect(currentEditor().pending).toStrictEqual([]);
    expect(currentEditor().status).toBe("confirmed-remote");
    expect(currentConflict().compareOpen).toBe(false);
    expect(currentConflict().message).toBe("Loaded the backed-up draft.");
    expect(announce).toHaveBeenCalledWith("Loaded the backed-up draft.");
  });

  it("retains local work when the backed-up draft cannot be loaded", async () => {
    const { port, load } = createPort();
    const onRemoteUnavailable = vi.fn();
    renderHarness({
      port,
      onRemoteUnavailable,
      initialRemoteDocument: doc("Remote base"),
    });
    act(() => {
      currentEditor().applyPageState(doc("Local edit"));
      currentEditor().stagePendingInput({
        blockId: "b1",
        field: "title",
        value: "unfinished",
        error: "required",
      });
      currentEditor().reportConflict();
    });
    await waitFor(() => {
      expect(currentConflict().review).not.toBeNull();
    });
    load.mockResolvedValueOnce({
      status: "unavailable",
      reason: "read-failed",
    });

    let done = true;
    await act(async () => {
      done = await currentConflict().useRemote();
    });

    expect(done).toBe(false);
    expect(currentEditor().pageState).toStrictEqual(doc("Local edit"));
    expect(currentEditor().pending).toHaveLength(1);
    expect(onRemoteUnavailable).toHaveBeenLastCalledWith(true);
  });
});
