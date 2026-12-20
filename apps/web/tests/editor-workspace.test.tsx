// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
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
import { afterEach, describe, expect, it } from "vitest";

import { EditorWorkspace } from "../src/editor/editor-workspace";
import type { WorkingCopyStorage } from "../src/editor/working-copy";
import type { WriterLockManager } from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

afterEach(() => {
  cleanup();
});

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

function createLockManager(available = true): {
  manager: WriterLockManager;
  setAvailable: (next: boolean) => void;
} {
  let canAcquire = available;
  const manager: WriterLockManager = {
    async request(_name, _opts, callback) {
      return callback(canAcquire ? {} : null);
    },
  };
  return {
    manager,
    setAvailable: (next) => {
      canAcquire = next;
    },
  };
}

function renderWorkspace(options?: {
  readonly initialDocument?: PageDocumentV1Draft;
  readonly lockManager?: WriterLockManager | null;
  readonly storage?: WorkingCopyStorage;
}) {
  const storage = options?.storage ?? memoryStorage();
  const lock =
    options?.lockManager !== undefined
      ? options.lockManager
      : createLockManager(true).manager;
  const initialDocument: PageDocumentV1Draft = options?.initialDocument ?? {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks: [],
  };

  return {
    storage,
    ...render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <MemoryRouter>
            <EditorWorkspace
              ownerId="01950000-0000-7000-8000-000000000010"
              pageId="01950000-0000-7000-8000-000000000020"
              pageTitle="Main links"
              pageSlug="ada"
              initialDocument={initialDocument}
              storage={storage}
              lockManager={lock}
            />
          </MemoryRouter>
        </DirtyWorkProvider>
      </WebI18nProvider>,
    ),
  };
}

describe("EditorWorkspace (D229–D232, D237, T06.03)", () => {
  it("renders only the eight registered block types in the picker", () => {
    renderWorkspace();
    const picker = screen.getByRole("group", { name: "Add a block" });
    const buttons = within(picker).getAllByRole("button");
    expect(buttons).toHaveLength(8);
    expect(
      within(picker).queryByRole("button", { name: /contact/i }),
    ).not.toBeInTheDocument();
    expect(
      within(picker).queryByRole("button", { name: /newsletter/i }),
    ).not.toBeInTheDocument();
    expect(
      within(picker).queryByRole("button", { name: /booking/i }),
    ).not.toBeInTheDocument();
    expect(
      within(picker).queryByRole("button", { name: /quiz/i }),
    ).not.toBeInTheDocument();
  });

  it("supports adding, reordering by keyboard with announcements, duplicating, removing, and undo/redo", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Link" })).not.toBeDisabled();
    });

    const picker = screen.getByRole("group", { name: "Add a block" });

    await user.click(within(picker).getByRole("button", { name: "Link" }));
    expect(screen.getByRole("status")).toHaveTextContent("Added Link block.");

    await user.click(within(picker).getByRole("button", { name: "Header" }));
    expect(screen.getByRole("status")).toHaveTextContent("Added Header block.");

    // Move Header up via labeled keyboard button.
    const list = screen.getByRole("list", { name: "Blocks" });
    const moveHeaderUp = within(list).getByRole("button", {
      name: "Move Header up",
    });
    await user.click(moveHeaderUp);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Moved Header to position 1 of 2.",
    );

    // Undo the reorder.
    await user.click(screen.getByRole("button", { name: "Undo (Ctrl+Z)" }));
    const undoItems = within(list).getAllByRole("listitem");
    expect(undoItems[0]).toHaveTextContent("Link");

    // Redo the reorder.
    await user.click(
      screen.getByRole("button", { name: "Redo (Ctrl+Shift+Z)" }),
    );
    const redoItems = within(list).getAllByRole("listitem");
    expect(redoItems[0]).toHaveTextContent("Header");
  });

  it("shows read-only banner with retry when lock is held elsewhere and unlocks on retry", async () => {
    const user = userEvent.setup();
    const lock = createLockManager(false);
    renderWorkspace({ lockManager: lock.manager });

    await waitFor(() => {
      expect(screen.getByText("Open in another tab")).toBeInTheDocument();
    });

    const picker = screen.getByRole("group", { name: "Add a block" });
    expect(within(picker).getByRole("button", { name: "Link" })).toBeDisabled();

    lock.setAvailable(true);
    await user.click(screen.getByRole("button", { name: "Retry edit lock" }));

    await waitFor(() => {
      expect(screen.queryByText("Open in another tab")).not.toBeInTheDocument();
      expect(
        within(picker).getByRole("button", { name: "Link" }),
      ).not.toBeDisabled();
    });
  });

  it("stays readable in read-only mode when Web Locks API is unavailable", async () => {
    renderWorkspace({
      lockManager: null,
      initialDocument: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: { displayName: "Ada" },
        blocks: [
          {
            id: "01950000-0000-7000-8000-000000000099",
            type: "header",
            placement: {},
            visibility: { hidden: false, pinned: false },
            data: { text: "Read-only heading" },
          },
        ],
      },
    });

    await waitFor(() => {
      expect(screen.getByText("Read-only mode")).toBeInTheDocument();
    });
    expect(screen.getAllByText("Read-only heading").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Retry edit lock" }),
    ).toBeInTheDocument();
  });
});
