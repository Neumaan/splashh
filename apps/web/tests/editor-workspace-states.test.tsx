// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

import { EditorWorkspace } from "../src/editor/editor-workspace";
import type {
  RemoteDraftPort,
  RemoteLoadOutcome,
  RemoteSaveOutcome,
  SaveDraftInput,
} from "../src/editor/remote-draft";
import {
  readWorkingCopy,
  type WorkingCopyStorage,
} from "../src/editor/working-copy";
import type {
  WriterLockChannel,
  WriterLockManager,
} from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

const OWNER_ID = "01950000-0000-7000-8000-000000000010";
const PAGE_ID = "01950000-0000-7000-8000-000000000020";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function doc(displayName: string): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName },
    blocks: [],
  };
}

function openLockManager(): WriterLockManager {
  return {
    async request(_name, _opts, callback) {
      return callback({});
    },
  };
}

function createSharedStorage(): {
  readonly storage: WorkingCopyStorage;
  readonly setFailWrites: (fail: boolean) => void;
  readonly document: () => PageDocumentV1Draft | undefined;
} {
  const store = new Map<string, string>();
  let failWrites = false;
  const storage: WorkingCopyStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) {
        throw new Error("QuotaExceededError");
      }
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
  return {
    storage,
    setFailWrites: (fail) => {
      failWrites = fail;
    },
    document: () => {
      const read = readWorkingCopy(
        storage,
        { ownerId: OWNER_ID, pageId: PAGE_ID },
        (value): value is PageDocumentV1Draft =>
          pageDocumentV1DraftSchema.safeParse(value).success,
      );
      return read.status === "present" ? read.entry.document : undefined;
    },
  };
}

function createChannelHub(): { readonly create: () => WriterLockChannel } {
  const entries: {
    readonly listeners: Set<(message: unknown) => void>;
    readonly channel: WriterLockChannel;
  }[] = [];
  return {
    create() {
      const listeners = new Set<(message: unknown) => void>();
      const channel: WriterLockChannel = {
        post(message) {
          for (const entry of entries) {
            if (entry.channel === channel) continue;
            for (const listener of entry.listeners) {
              listener(message);
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
      entries.push({ listeners, channel });
      return channel;
    },
  };
}

function createSharedLockManager(): WriterLockManager {
  let held = false;
  return {
    async request(_name, _opts, callback) {
      if (held) {
        return callback(null);
      }
      held = true;
      try {
        return await callback({});
      } finally {
        held = false;
      }
    },
  };
}

interface WorkspaceRenderProps {
  readonly storage: WorkingCopyStorage;
  readonly lockManager: WriterLockManager;
  readonly lockChannel?: WriterLockChannel;
  readonly initialDocument?: PageDocumentV1Draft;
  readonly initialRemoteEtag?: string;
  readonly initialRemoteDocument?: PageDocumentV1Draft;
  readonly port?: RemoteDraftPort;
  readonly backupIntervalMs?: number;
}

function renderWorkspace(props: WorkspaceRenderProps) {
  return render(
    <WebI18nProvider>
      <DirtyWorkProvider>
        <MemoryRouter>
          <EditorWorkspace
            ownerId={OWNER_ID}
            pageId={PAGE_ID}
            pageTitle="Main links"
            pageSlug="ada"
            initialDocument={props.initialDocument ?? doc("Ada Lovelace")}
            initialRemoteEtag={props.initialRemoteEtag}
            initialRemoteDocument={props.initialRemoteDocument}
            storage={props.storage}
            lockManager={props.lockManager}
            lockChannel={props.lockChannel}
            port={props.port}
            backupIntervalMs={props.backupIntervalMs ?? 600_000}
            timeZone="UTC"
            now="2026-07-15T12:00:00.000Z"
          />
        </MemoryRouter>
      </DirtyWorkProvider>
    </WebI18nProvider>,
  );
}

async function waitForReady(container: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(
      within(container).getByRole("button", { name: "Link" }),
    ).not.toBeDisabled();
  });
}

interface ConflictPortSpy {
  readonly port: RemoteDraftPort;
  readonly load: Mock<() => Promise<RemoteLoadOutcome>>;
  readonly save: Mock<(input: SaveDraftInput) => Promise<RemoteSaveOutcome>>;
}

function createConflictPort(): ConflictPortSpy {
  const load = vi.fn((): Promise<RemoteLoadOutcome> =>
    Promise.resolve({
      status: "present",
      etag: "etag-remote",
      document: doc("Remote change"),
    }),
  );
  const save = vi.fn((_input: SaveDraftInput): Promise<RemoteSaveOutcome> =>
    Promise.resolve({
      status: "conflict",
    }),
  );
  return {
    port: { load, save, recheckSession: () => Promise.resolve(true) },
    load,
    save,
  };
}

async function setupConflict(): Promise<
  ConflictPortSpy & {
    readonly container: HTMLElement;
    readonly user: ReturnType<typeof userEvent.setup>;
    readonly displayName: HTMLElement;
  }
> {
  const conflictPort = createConflictPort();
  const container = renderWorkspace({
    storage: createSharedStorage().storage,
    lockManager: openLockManager(),
    initialRemoteEtag: "etag-1",
    initialRemoteDocument: doc("Ada Lovelace"),
    port: conflictPort.port,
    backupIntervalMs: 20,
  }).container;
  await waitForReady(container);
  const user = userEvent.setup();
  const displayName = within(container).getByLabelText(/Display name/);
  await user.type(displayName, " local");
  await waitFor(() => {
    expect(screen.getByText("Draft revision conflict")).toBeInTheDocument();
  });
  expect(conflictPort.save).toHaveBeenCalled();
  return { ...conflictPort, container, user, displayName };
}

describe("EditorWorkspace — single responsive DOM", () => {
  it("renders one set of profile, picker, list, inspector, and preview controls without duplicated tabs", () => {
    const container = renderWorkspace({
      storage: createSharedStorage().storage,
      lockManager: openLockManager(),
      initialDocument: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: { displayName: "Ada Lovelace" },
        blocks: [
          {
            id: "01950000-0000-7000-8000-0000000000e1",
            type: "header",
            placement: {},
            visibility: { hidden: false, pinned: false },
            data: { text: "Heading" },
          },
        ],
      },
    }).container;
    expect(
      within(container).getAllByRole("group", { name: "Add a block" }),
    ).toHaveLength(1);
    expect(
      within(container).getAllByRole("list", { name: "Blocks" }),
    ).toHaveLength(1);
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(within(container).getAllByLabelText(/Display name/)).toHaveLength(1);
    expect(
      within(container).getAllByRole("heading", { name: "Public profile" }),
    ).toHaveLength(1);
    expect(
      within(container).getAllByRole("button", { name: "Phone" }),
    ).toHaveLength(1);
    expect(
      within(container).getAllByRole("button", { name: "Desktop" }),
    ).toHaveLength(1);
  });
});

describe("EditorWorkspace — conflict comparison and resolution (D231, T06.03)", () => {
  it("pauses remote writes, keeps local editable, and resolves keep-local after review", async () => {
    const { save, user, displayName } = await setupConflict();

    // Local remains editable while conflicted; remote writes are paused.
    await user.type(displayName, " still typing");
    expect(displayName).toHaveValue("Ada Lovelace local still typing");
    const callsAtConflict = save.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Compare drafts" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Your local draft")).toBeInTheDocument();
    expect(within(dialog).getByText("Backed-up draft")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/"Ada Lovelace local still typing"/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/"Remote change"/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    save.mockResolvedValue({
      status: "saved",
      etag: "etag-local",
      verified: false,
    });
    await user.click(screen.getByRole("button", { name: "Keep local draft" }));
    await waitFor(() => {
      expect(
        screen.queryByText("Draft revision conflict"),
      ).not.toBeInTheDocument();
    });
    expect(save).toHaveBeenCalledTimes(callsAtConflict + 1);
    expect(save.mock.calls.at(-1)?.[0]).toStrictEqual({
      document: expect.objectContaining({
        profile: { displayName: "Ada Lovelace local still typing" },
      }),
      baseEtag: "etag-remote",
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Local draft kept and backed up.",
    );
    expect(screen.getByText("Backed up")).toBeInTheDocument();
  });

  it("uses the backed-up draft only after explicit confirmation and discards local input", async () => {
    const { user, displayName } = await setupConflict();

    await user.click(
      screen.getByRole("button", { name: "Use backed-up draft" }),
    );
    const confirm = screen.getByRole("dialog", {
      name: "Discard local changes?",
    });
    expect(displayName).toHaveValue("Ada Lovelace local");

    await user.click(
      within(confirm).getByRole("button", {
        name: "Discard local and use backup",
      }),
    );
    await waitFor(() => {
      expect(displayName).toHaveValue("Remote change");
    });
    expect(
      screen.queryByText("Draft revision conflict"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loaded the backed-up draft.",
    );
    expect(screen.getByText("Backed up")).toBeInTheDocument();
  });
});

describe("EditorWorkspace — handoff and local save protection (D232, T06.03)", () => {
  it("hands off the lock after the current writer saves locally and reloads the new writer", async () => {
    const shared = createSharedStorage();
    const lockManager = createSharedLockManager();
    const hub = createChannelHub();
    const first = renderWorkspace({
      storage: shared.storage,
      lockManager,
      lockChannel: hub.create(),
    }).container;
    await waitForReady(first);

    const second = renderWorkspace({
      storage: shared.storage,
      lockManager,
      lockChannel: hub.create(),
    }).container;
    await waitFor(() => {
      expect(
        within(second).getByText("Open in another tab"),
      ).toBeInTheDocument();
    });
    expect(within(second).getByRole("button", { name: "Link" })).toBeDisabled();

    const user = userEvent.setup();
    const firstName = within(first).getByLabelText(/Display name/);
    await user.clear(firstName);
    await user.type(firstName, "Edited in first tab");
    expect(shared.document()?.profile?.displayName).toBe("Edited in first tab");

    await user.click(
      within(second).getByRole("button", { name: "Edit in this tab" }),
    );
    await waitFor(() => {
      expect(
        within(second).getByRole("button", { name: "Link" }),
      ).not.toBeDisabled();
    });
    expect(within(first).getByText("Open in another tab")).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Link" })).toBeDisabled();
    expect(within(second).getByLabelText(/Display name/)).toHaveValue(
      "Edited in first tab",
    );

    const secondName = within(second).getByLabelText(/Display name/);
    await user.clear(secondName);
    await user.type(secondName, "Edited in second tab");
    expect(shared.document()?.profile?.displayName).toBe(
      "Edited in second tab",
    );
  });

  it("keeps the lock and retains unsaved input when a handoff save fails", async () => {
    const shared = createSharedStorage();
    const lockManager = createSharedLockManager();
    const hub = createChannelHub();
    const first = renderWorkspace({
      storage: shared.storage,
      lockManager,
      lockChannel: hub.create(),
    }).container;
    await waitForReady(first);
    const user = userEvent.setup();
    const firstName = within(first).getByLabelText(/Display name/);
    await user.clear(firstName);
    await user.type(firstName, "Unsaved in first");
    shared.setFailWrites(true);

    const second = renderWorkspace({
      storage: shared.storage,
      lockManager,
      lockChannel: hub.create(),
    }).container;
    await waitFor(() => {
      expect(
        within(second).getByText("Open in another tab"),
      ).toBeInTheDocument();
    });
    await user.click(
      within(second).getByRole("button", { name: "Edit in this tab" }),
    );

    await waitFor(() => {
      expect(within(first).getByText("Handoff failed")).toBeInTheDocument();
      expect(
        within(second).getByText(
          "The other tab could not hand off the edit lock. This tab stays read-only.",
        ),
      ).toBeInTheDocument();
    });
    expect(firstName).toHaveValue("Unsaved in first");
    expect(
      within(first).getByRole("button", { name: "Link" }),
    ).not.toBeDisabled();
    expect(within(second).getByRole("button", { name: "Link" })).toBeDisabled();
    expect(
      within(first).getByText(
        "Your latest changes could not be saved locally, so this tab keeps the editing lock. Copy your draft before leaving.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the local save failure banner and keeps the in-memory edit", async () => {
    const shared = createSharedStorage();
    shared.setFailWrites(true);
    const container = renderWorkspace({
      storage: shared.storage,
      lockManager: openLockManager(),
    }).container;
    await waitForReady(container);
    const user = userEvent.setup();
    const displayName = within(container).getByLabelText(/Display name/);
    await user.clear(displayName);
    await user.type(displayName, "Kept in memory");
    expect(displayName).toHaveValue("Kept in memory");
    await waitFor(() => {
      expect(screen.getByText("Local save failed")).toBeInTheDocument();
    });
    expect(
      screen.getByText(
        "Your changes are safe in this tab but could not be written to local storage. Copy the draft before leaving.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy draft" }),
    ).toBeInTheDocument();
  });
});
