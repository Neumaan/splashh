// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
  type ThemeSnapshotDocument,
  type ThemeSnapshotView,
} from "@saas/api-contract";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditorWorkspace } from "../src/editor/editor-workspace";
import type { FontAssetsPort } from "../src/editor/font-assets-port";
import type { ThemeSnapshotsPort } from "../src/editor/theme-snapshots-port";
import {
  readWorkingCopy,
  type WorkingCopyStorage,
} from "../src/editor/working-copy";
import type { WriterLockManager } from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

/**
 * The T08.01 design panel through the real editor workspace: preset apply as
 * one undoable page-level replacement that preserves block overrides, the
 * resolution inspector with scoped resets, Reset all appearance, palette
 * editing per variant, and the private theme snapshot surface with explicit
 * Replace or Save as new (CUS-01).
 */

const OWNER_ID = "01950000-0000-7000-8000-000000000010";
const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const LINK_BLOCK_ID = "01950000-0000-7000-8000-000000000001";
const SECOND_LINK_BLOCK_ID = "01950000-0000-7000-8000-000000000003";
const DIVIDER_BLOCK_ID = "01950000-0000-7000-8000-000000000004";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

function openLockManager(): WriterLockManager {
  return {
    async request(_name, _opts, callback) {
      return callback({});
    },
  };
}

function themedDocument(): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks: [
      {
        id: LINK_BLOCK_ID,
        type: "link",
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: {
          title: "Album",
          destination: "https://asha.example/album",
        },
      },
      {
        id: SECOND_LINK_BLOCK_ID,
        type: "link",
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: {
          title: "Second link",
          destination: "https://asha.example/second",
        },
      },
      {
        id: DIVIDER_BLOCK_ID,
        type: "divider",
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: {},
      },
    ],
  };
}

function storedDocument(
  storage: WorkingCopyStorage,
): PageDocumentV1Draft | undefined {
  const read = readWorkingCopy(
    storage,
    { ownerId: OWNER_ID, pageId: PAGE_ID },
    (value): value is PageDocumentV1Draft =>
      pageDocumentV1DraftSchema.safeParse(value).success,
  );
  return read.status === "present" ? read.entry.document : undefined;
}

function snapshotPortDouble(): {
  readonly port: ThemeSnapshotsPort;
  readonly saveCalls: {
    operation: "create" | "replace";
    name: string;
    themeId?: string;
    theme?: ThemeSnapshotDocument;
  }[];
  readonly setSnapshots: (snapshots: ThemeSnapshotView[]) => void;
} {
  const saveCalls: {
    operation: "create" | "replace";
    name: string;
    themeId?: string;
    theme?: ThemeSnapshotDocument;
  }[] = [];
  let snapshots: ThemeSnapshotView[] = [];
  const port: ThemeSnapshotsPort = {
    list() {
      return Promise.resolve({ ok: true, snapshots });
    },
    save(input) {
      saveCalls.push({
        operation: input.operation,
        name: input.name,
        ...(input.themeId === undefined ? {} : { themeId: input.themeId }),
        theme: input.theme,
      });
      const taken = snapshots.find((entry) => entry.name === input.name);
      if (input.operation === "create" && taken !== undefined) {
        return Promise.resolve({
          ok: false,
          reason: "name_taken",
          themeId: taken.id,
        });
      }
      const view: ThemeSnapshotView = {
        id:
          input.operation === "replace" && input.themeId !== undefined
            ? input.themeId
            : "01950000-0000-7000-8000-0000000000aa",
        name: input.name,
        theme: input.theme,
        assets: [],
        updatedAt: "2026-12-28T10:00:00.000Z",
      };
      snapshots =
        input.operation === "replace"
          ? snapshots.map((entry) => (entry.id === view.id ? view : entry))
          : [...snapshots, view];
      return Promise.resolve({ ok: true, snapshot: view });
    },
    delete(themeId) {
      const before = snapshots.length;
      snapshots = snapshots.filter((entry) => entry.id !== themeId);
      return Promise.resolve(snapshots.length < before);
    },
  };
  return {
    port,
    saveCalls,
    setSnapshots: (next) => {
      snapshots = next;
    },
  };
}

interface RenderOptions {
  readonly storage?: WorkingCopyStorage;
  readonly snapshotsPort?: ThemeSnapshotsPort;
  readonly readyAssets?: readonly {
    readonly id: string;
    readonly label?: string | undefined;
  }[];
  readonly fontAssetsPort?: FontAssetsPort;
}

/** A font library double so panel tests never reach the real media RPC. */
function fontAssetsPortDouble(
  assets: readonly { assetId: string; filename: string }[] = [],
): FontAssetsPort {
  return {
    list() {
      return Promise.resolve(assets);
    },
  };
}

function renderWorkspace(options: RenderOptions = {}) {
  const storage = options.storage ?? memoryStorage();
  return {
    storage,
    ...render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <MemoryRouter>
            <EditorWorkspace
              ownerId={OWNER_ID}
              pageId={PAGE_ID}
              pageTitle="Main links"
              pageSlug="ada"
              initialDocument={themedDocument()}
              storage={storage}
              lockManager={openLockManager()}
              timeZone="UTC"
              now="2026-12-28T12:00:00.000Z"
              themeSnapshotsPort={
                options.snapshotsPort ?? snapshotPortDouble().port
              }
              readyAssets={options.readyAssets}
              fontAssetsPort={options.fontAssetsPort ?? fontAssetsPortDouble()}
            />
          </MemoryRouter>
        </DirtyWorkProvider>
      </WebI18nProvider>,
    ),
  };
}

async function waitForReady(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Sage" })).not.toBeDisabled();
  });
}

async function applyPreset(name: string): Promise<void> {
  const user = userEvent.setup();
  await waitForReady();
  await user.click(screen.getByRole("button", { name }));
}

describe("design panel - presets (T08.01)", () => {
  it("applies a preset as one undoable page-level replacement", async () => {
    const { storage } = renderWorkspace();
    await applyPreset("Sage");
    const afterApply = storedDocument(storage)?.theme;
    expect(afterApply?.presetId).toBe("sage");
    expect(afterApply?.mode).toBe("fixed-light");

    await applyPreset("Ink");
    const afterInk = storedDocument(storage)?.theme;
    expect(afterInk?.presetId).toBe("ink");
    expect(afterInk?.mode).toBe("fixed-dark");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Undo (Ctrl+Z)" }));
    const afterUndo = storedDocument(storage)?.theme;
    expect(afterUndo?.presetId).toBe("sage");
    expect(afterUndo?.mode).toBe("fixed-light");
  });

  it("preserves explicit block overrides when applying a preset", async () => {
    const { storage } = renderWorkspace();
    await applyPreset("Sage");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = await within(
      screen.getByTestId("theme-block-override"),
    ).findByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");
    const withOverride = storedDocument(storage)?.theme;
    expect(withOverride?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });

    await applyPreset("Ink");
    const afterPreset = storedDocument(storage)?.theme;
    expect(afterPreset?.presetId).toBe("ink");
    expect(afterPreset?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });
  });
});

describe("design panel - resolution and resets (T08.01)", () => {
  it("identifies the winning source and resets to inherited", async () => {
    const { storage } = renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = await within(
      screen.getByTestId("theme-block-override"),
    ).findByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");

    const resolution = screen.getByTestId("theme-resolution");
    expect(
      within(resolution).getAllByText("Block override").length,
    ).toBeGreaterThan(0);
    expect(within(resolution).getAllByText("Theme").length).toBeGreaterThan(0);

    await user.selectOptions(corners, "");
    const afterReset = storedDocument(storage)?.theme;
    expect(afterReset?.overrides?.blocks).toBeUndefined();
    expect(
      within(resolution).getAllByText("Theme").length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("reset all appearance returns the complete Peach starter", async () => {
    const { storage } = renderWorkspace();
    await applyPreset("Ink");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = await within(
      screen.getByTestId("theme-block-override"),
    ).findByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");

    await user.click(
      screen.getByRole("button", { name: /Reset all appearance/ }),
    );
    await user.click(screen.getByRole("button", { name: "Reset appearance" }));
    const theme = storedDocument(storage)?.theme;
    expect(theme?.presetId).toBe("peach");
    expect(theme?.mode).toBe("fixed-light");
    expect(theme?.overrides).toBeUndefined();
    expect(theme?.typeDefaults).toBeUndefined();
  });
});

describe("design panel - per-target styling controls (T08.05)", () => {
  it("offers only the meaningful controls for the selected block type", async () => {
    renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();

    // A link block is the button-like target: five controls.
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const linkOverrides = screen.getByTestId("theme-block-override");
    expect(within(linkOverrides).getAllByRole("combobox").length).toBe(5);
    expect(
      within(linkOverrides).getByLabelText("Corners", { selector: "select" }),
    ).toBeInTheDocument();
    expect(
      within(linkOverrides).getByLabelText("Links", { selector: "select" }),
    ).toBeInTheDocument();
    expect(
      within(linkOverrides).getByLabelText("Button height", {
        selector: "select",
      }),
    ).toBeInTheDocument();
    expect(
      within(linkOverrides).queryByLabelText("Body text size", {
        selector: "select",
      }),
    ).toBeNull();

    // A divider has no card surface: entrance only.
    await user.click(screen.getByRole("button", { name: "Edit Divider" }));
    const dividerOverrides = screen.getByTestId("theme-block-override");
    expect(within(dividerOverrides).getAllByRole("combobox").length).toBe(1);
    expect(
      within(dividerOverrides).getByLabelText("Entrance", {
        selector: "select",
      }),
    ).toBeInTheDocument();
  });

  it("applies a block override and a type default as separate levels", async () => {
    const { storage } = renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));

    // The block override writes this block's entry.
    const corners = within(
      screen.getByTestId("theme-block-override"),
    ).getByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");

    // The type default writes the shared entry for every Link block.
    const typeLinks = within(
      screen.getByTestId("theme-type-defaults"),
    ).getByLabelText("Links", { selector: "select" });
    await user.selectOptions(typeLinks, "outline");

    const theme = storedDocument(storage)?.theme;
    expect(theme?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });
    expect(theme?.typeDefaults?.link).toStrictEqual({
      controls: { linkStyle: "outline" },
    });
    expect(screen.getByText("Defaults for Link blocks")).toBeInTheDocument();
  });

  it("resets one type-default property to inherited", async () => {
    const { storage } = renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const typeLinks = within(
      screen.getByTestId("theme-type-defaults"),
    ).getByLabelText("Links", { selector: "select" });
    await user.selectOptions(typeLinks, "outline");
    expect(storedDocument(storage)?.theme?.typeDefaults?.link).toStrictEqual({
      controls: { linkStyle: "outline" },
    });

    await user.selectOptions(typeLinks, "");
    expect(storedDocument(storage)?.theme?.typeDefaults).toBeUndefined();
  });
});

describe("design panel - flat look and decorations (T08.05)", () => {
  it("flat removes the decorations only, keeping colors and fonts", async () => {
    const { storage } = renderWorkspace();
    await applyPreset("Sage");
    const user = userEvent.setup();

    // Opt all three decorations in together (reviewed as a set).
    for (const label of ["Paper surface", "Tape decoration", "Hard shadow"]) {
      await user.click(screen.getByRole("checkbox", { name: label }));
    }
    const decorated = storedDocument(storage)?.theme;
    expect(decorated?.light.surface).toStrictEqual({
      paper: true,
      tape: true,
      hardShadow: true,
    });
    const decoratedPalette = decorated?.light.palette;

    await user.click(screen.getByRole("button", { name: "Flat look" }));
    const flat = storedDocument(storage)?.theme;
    expect(flat?.light.surface).toStrictEqual({
      paper: false,
      tape: false,
      hardShadow: false,
    });
    expect(flat?.dark.surface).toStrictEqual({
      paper: false,
      tape: false,
      hardShadow: false,
    });
    expect(flat?.light.palette).toStrictEqual(decoratedPalette);
    expect(flat?.light.typography).toStrictEqual(decorated?.light.typography);
    expect(flat?.light.controls).toStrictEqual(decorated?.light.controls);
  });
});

describe("design panel - scoped resets (T08.05)", () => {
  it("reset this override affects the individual block only", async () => {
    const { storage } = renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = within(
      screen.getByTestId("theme-block-override"),
    ).getByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");
    await user.click(screen.getByRole("button", { name: "Edit Second link" }));
    const secondCorners = within(
      screen.getByTestId("theme-block-override"),
    ).getByLabelText("Corners", { selector: "select" });
    await user.selectOptions(secondCorners, "rounded");

    await user.click(
      screen.getByRole("button", { name: "Reset this override" }),
    );
    const theme = storedDocument(storage)?.theme;
    expect(theme?.overrides?.blocks?.[SECOND_LINK_BLOCK_ID]).toBeUndefined();
    expect(theme?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });
  });

  it("reset block overrides is bulk, identified, confirmed and scoped", async () => {
    const { storage } = renderWorkspace();
    const user = userEvent.setup();
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = within(
      screen.getByTestId("theme-block-override"),
    ).getByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");
    await user.click(screen.getByRole("button", { name: "Edit Second link" }));
    const secondCorners = within(
      screen.getByTestId("theme-block-override"),
    ).getByLabelText("Corners", { selector: "select" });
    await user.selectOptions(secondCorners, "rounded");

    // The bulk button asks for confirmation identifying its scope.
    await user.click(
      screen.getByRole("button", { name: "Reset block overrides" }),
    );
    expect(screen.getByText("Reset every block override?")).toBeInTheDocument();

    // Cancelling leaves both overrides in place.
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const untouched = storedDocument(storage)?.theme;
    expect(untouched?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });

    // Confirming clears every block override as one undoable edit.
    await user.click(
      screen.getByRole("button", { name: "Reset block overrides" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Reset every block override" }),
    );
    const theme = storedDocument(storage)?.theme;
    expect(theme?.overrides?.blocks).toBeUndefined();
  });
});

describe("design panel - palette and modes (T08.01)", () => {
  it("edits the active palette variant and switches modes", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Fixed dark" }));
    expect(storedDocument(storage)?.theme?.mode).toBe("fixed-dark");

    const page = screen.getByLabelText("Page", { selector: "input" });
    fireEvent.input(page, { target: { value: "#123456" } });
    expect(storedDocument(storage)?.theme?.dark.palette.page).toBe("#123456");
    expect(storedDocument(storage)?.theme?.light.palette.page).not.toBe(
      "#123456",
    );
  });

  it("keeps finite controls identical across both variants", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    const controls = screen.getByTestId("theme-controls");
    const shadow = within(controls).getByLabelText("Shadows", {
      selector: "select",
    });
    await user.selectOptions(shadow, "lifted");
    const theme = storedDocument(storage)?.theme;
    expect(theme?.light.controls.shadow).toBe("lifted");
    expect(theme?.dark.controls.shadow).toBe("lifted");
  });

  it("stores numeric controls as numbers, keeping the theme schema-valid (T08.04 regression)", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    const controls = screen.getByTestId("theme-controls");
    const contentWidth = within(controls).getByLabelText("Content width", {
      selector: "select",
    });
    await user.selectOptions(contentWidth, "680");
    const document = storedDocument(storage);
    expect(document?.theme?.light.controls.contentWidth).toBe(680);
    expect(document?.theme?.dark.controls.contentWidth).toBe(680);
    // The document with the numeric control stays schema-valid so the
    // sandboxed preview keeps rendering it.
    expect(pageDocumentV1DraftSchema.safeParse(document).success).toBe(true);
  });
});

describe("design panel - private theme snapshots (T08.01)", () => {
  it("saves a snapshot, offers Replace on a taken name and applies it", async () => {
    const double = snapshotPortDouble();
    const { storage } = renderWorkspace({ snapshotsPort: double.port });
    await waitForReady();
    const user = userEvent.setup();

    const nameField = screen.getByLabelText("Theme name");
    await user.type(nameField, "Studio warm");
    await user.click(screen.getByRole("button", { name: "Save theme" }));
    await waitFor(() => {
      expect(double.saveCalls).toHaveLength(1);
    });
    expect(double.saveCalls[0]?.operation).toBe("create");
    expect(double.saveCalls[0]?.name).toBe("Studio warm");

    // Saving the same name again offers the explicit Replace choice.
    await user.type(nameField, "Studio warm");
    await user.click(screen.getByRole("button", { name: "Save theme" }));
    await waitFor(() => {
      expect(double.saveCalls[0]?.name).toBe("Studio warm");
    });
    expect(
      await screen.findByText("A saved theme with this name exists."),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Replace Studio warm" }),
    );
    await waitFor(() => {
      expect(double.saveCalls).toHaveLength(3);
    });
    expect(double.saveCalls[2]?.operation).toBe("replace");

    // Applying the saved snapshot copies appearance and type defaults only.
    await applyPreset("Dusk");
    const apply = await screen.findByRole("button", { name: "Apply" });
    await user.click(apply);
    const theme = storedDocument(storage)?.theme;
    expect(theme?.sourceThemeId).toBe("01950000-0000-7000-8000-0000000000aa");
    expect(theme?.presetId).toBeUndefined();
    expect(theme?.mode).toBe("fixed-light");
  });

  it("extracts appearance and type defaults without local overrides", async () => {
    const double = snapshotPortDouble();
    renderWorkspace({ snapshotsPort: double.port });
    await waitForReady();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit Album" }));
    const corners = await within(
      screen.getByTestId("theme-block-override"),
    ).findByLabelText("Corners", { selector: "select" });
    await user.selectOptions(corners, "square");
    const nameField = screen.getByLabelText("Theme name");
    await user.type(nameField, "With override");
    await user.click(screen.getByRole("button", { name: "Save theme" }));
    await waitFor(() => {
      expect(double.saveCalls).toHaveLength(1);
    });
    const saved = double.saveCalls[0]?.theme;
    expect(saved?.mode).toBe("fixed-light");
    expect(saved?.light.palette.page).toBe("#fbeee4");
    expect(saved?.dark.palette.page).toBe("#221410");
    expect(saved !== undefined && "overrides" in saved).toBe(false);
  });
});

describe("design panel - scene timing (T08.02)", () => {
  it("creates, replaces and removes the page-level scene", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: "Match visitor's time" }),
    );
    expect(storedDocument(storage)?.scene).toStrictEqual({
      timing: "visitor-local",
    });

    await user.click(screen.getByRole("button", { name: "Locked to Night" }));
    expect(storedDocument(storage)?.scene).toStrictEqual({
      timing: "locked",
      phase: "night",
    });

    await user.click(screen.getByRole("button", { name: "Follow theme" }));
    expect(storedDocument(storage)?.scene).toBeUndefined();
  });

  it("keeps the scene while applying a preset, then clears it on reset all", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Match visitor's time" }),
    );
    await applyPreset("Dusk");
    expect(storedDocument(storage)?.scene).toStrictEqual({
      timing: "visitor-local",
    });

    await user.click(
      screen.getByRole("button", { name: "Reset all appearance" }),
    );
    await user.click(screen.getByRole("button", { name: "Reset appearance" }));
    expect(storedDocument(storage)?.scene).toBeUndefined();
  });
});

describe("design panel - backdrop editor (T08.02)", () => {
  it("edits the day and night variant backdrops independently", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    const editor = screen.getByTestId("backdrop-editor");

    // The day slot starts at the Peach solid backdrop.
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "gradient",
    );
    const angle = within(editor).getByLabelText("Gradient angle");
    await user.clear(angle);
    await user.type(angle, "300");
    fireEvent.change(within(editor).getByLabelText("Gradient start"), {
      target: { value: "#0d1017" },
    });
    fireEvent.change(within(editor).getByLabelText("Gradient end"), {
      target: { value: "#10151d" },
    });
    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "gradient",
      angle: 300,
      from: "#0d1017",
      to: "#10151d",
    });

    // The night slot is untouched by day edits.
    expect(storedDocument(storage)?.theme?.dark.backdrop).toStrictEqual({
      kind: "solid",
      color: "#221410",
    });

    // Switching to the night slot edits the dark variant instead.
    await user.click(within(editor).getByRole("button", { name: "Night" }));
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "dot-grid",
    );
    fireEvent.change(within(editor).getByLabelText("Dot color"), {
      target: { value: "#33453a" },
    });
    expect(storedDocument(storage)?.theme?.dark.backdrop).toStrictEqual({
      kind: "dot-grid",
      color: "#221410",
      dotColor: "#33453a",
    });
  });

  it("keeps invalid finite input out of the document", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    const editor = screen.getByTestId("backdrop-editor");
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "gradient",
    );
    const angle = within(editor).getByLabelText("Gradient angle");
    await user.clear(angle);
    await user.type(angle, "999");
    // Incremental typing commits 9 and 99 on the way; the out-of-bounds 999
    // is refused, so the stored angle is the last valid prefix.
    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "gradient",
      angle: 99,
      from: "#fbeee4",
      to: "#fbeee4",
    });
    await user.clear(angle);
    await user.type(angle, "42");
    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "gradient",
      angle: 42,
      from: "#fbeee4",
      to: "#fbeee4",
    });
  });

  it("stages an image backdrop from a ready asset with fit, focal point, fallback and overlay", async () => {
    const { storage } = renderWorkspace({
      readyAssets: [
        { id: "01980300-0000-7000-8000-0000000000ff", label: "Studio wall" },
      ],
    });
    await waitForReady();
    const user = userEvent.setup();
    const editor = screen.getByTestId("backdrop-editor");

    // The kind switch alone changes nothing: an image backdrop needs its asset.
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "gradient",
    );
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "image",
    );
    expect(storedDocument(storage)?.theme?.light.backdrop.kind).toBe(
      "gradient",
    );

    await user.selectOptions(
      within(editor).getByLabelText("Backdrop image"),
      "01980300-0000-7000-8000-0000000000ff",
    );
    await user.selectOptions(
      within(editor).getByLabelText("Image fit"),
      "contain",
    );
    const focalX = within(editor).getByLabelText("Focus point X (%)");
    await user.clear(focalX);
    await user.type(focalX, "25");
    const focalY = within(editor).getByLabelText("Focus point Y (%)");
    await user.clear(focalY);
    await user.type(focalY, "80");
    fireEvent.change(within(editor).getByLabelText("Overlay color"), {
      target: { value: "#221410" },
    });
    const overlay = within(editor).getByLabelText("Overlay strength (%)");
    await user.clear(overlay);
    await user.type(overlay, "15");

    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "image",
      assetId: "01980300-0000-7000-8000-0000000000ff",
      fit: "contain",
      focalPoint: { x: 0.25, y: 0.8 },
      fallbackColor: "#fbeee4",
      overlayColor: "#221410",
      overlayOpacityPercent: 15,
    });
  });

  it("refuses overlay strengths outside the five-point steps", async () => {
    const { storage } = renderWorkspace({
      readyAssets: [{ id: "01980300-0000-7000-8000-0000000000ff" }],
    });
    await waitForReady();
    const user = userEvent.setup();
    const editor = screen.getByTestId("backdrop-editor");
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop type"),
      "image",
    );
    await user.selectOptions(
      within(editor).getByLabelText("Backdrop image"),
      "01980300-0000-7000-8000-0000000000ff",
    );
    const overlay = within(editor).getByLabelText("Overlay strength (%)");
    await user.clear(overlay);
    await user.type(overlay, "12");
    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "image",
      assetId: "01980300-0000-7000-8000-0000000000ff",
      fit: "cover",
      fallbackColor: "#fbeee4",
      overlayColor: "#fbeee4",
      overlayOpacityPercent: 0,
    });
    await user.clear(overlay);
    await user.type(overlay, "45");
    expect(storedDocument(storage)?.theme?.light.backdrop).toStrictEqual({
      kind: "image",
      assetId: "01980300-0000-7000-8000-0000000000ff",
      fit: "cover",
      fallbackColor: "#fbeee4",
      overlayColor: "#fbeee4",
      overlayOpacityPercent: 45,
    });
  });
});

describe("design panel - fonts (T08.03)", () => {
  it("lists the six curated families with undelivered ones disabled, not hidden", async () => {
    renderWorkspace();
    await waitForReady();
    const fonts = screen.getByTestId("theme-fonts");
    const heading = within(fonts).getByLabelText("Heading font", {
      selector: "select",
    });
    const options = within(heading).getAllByRole("option");
    // All six families stay visible; the four whose files have not shipped
    // (O-S8-06) are offered disabled with the coming-soon label instead of
    // silently substituting a delivered family.
    expect(options.map((option) => option.textContent)).toStrictEqual([
      "Bricolage Grotesque",
      "DM Sans",
      "Playfair Display (coming soon)",
      "Lora (coming soon)",
      "Space Mono (coming soon)",
      "Noto Sans Devanagari (coming soon)",
    ]);
    const pending = [
      "playfair-display",
      "lora",
      "space-mono",
      "noto-sans-devanagari",
    ];
    for (const option of options) {
      const key = option.getAttribute("value") ?? "";
      if (pending.includes(key)) {
        expect(
          option,
          `${key} must be disabled until its files ship`,
        ).toBeDisabled();
      } else {
        expect(option, `${key} is delivered and selectable`).toBeEnabled();
      }
    }
  });

  it("selects the heading and body family on both variants as separate edits", async () => {
    const { storage } = renderWorkspace();
    await waitForReady();
    const user = userEvent.setup();
    const fonts = screen.getByTestId("theme-fonts");
    await user.selectOptions(
      within(fonts).getByLabelText("Heading font", { selector: "select" }),
      "dm-sans",
    );
    const afterHeading = storedDocument(storage)?.theme;
    expect(afterHeading?.light.typography.headingFont).toBe("dm-sans");
    expect(afterHeading?.dark.typography.headingFont).toBe("dm-sans");
    expect(afterHeading?.light.typography.bodyFont).toBe("dm-sans");

    await user.selectOptions(
      within(fonts).getByLabelText("Body font", { selector: "select" }),
      "bricolage-grotesque",
    );
    const afterBody = storedDocument(storage)?.theme;
    expect(afterBody?.light.typography.bodyFont).toBe("bricolage-grotesque");
    expect(afterBody?.dark.typography.bodyFont).toBe("bricolage-grotesque");
    expect(afterBody?.light.typography.headingFont).toBe("dm-sans");
  });

  it("stages an uploaded font over the curated fallback stack", async () => {
    const uploadedAssetId = "01950000-0000-7000-8000-0000000000f7";
    const { storage } = renderWorkspace({
      fontAssetsPort: fontAssetsPortDouble([
        { assetId: uploadedAssetId, filename: "grotesk-book.woff2" },
      ]),
    });
    await waitForReady();
    const user = userEvent.setup();
    const fonts = screen.getByTestId("theme-fonts");
    const heading = within(fonts).getByLabelText("Heading font", {
      selector: "select",
    });
    await waitFor(() => {
      expect(
        within(heading).getByRole("option", {
          name: "grotesk-book.woff2",
        }),
      ).toBeInTheDocument();
    });
    await user.selectOptions(heading, `asset:${uploadedAssetId}`);
    const theme = storedDocument(storage)?.theme;
    expect(theme?.light.typography.headingFontAssetId).toBe(uploadedAssetId);
    expect(theme?.dark.typography.headingFontAssetId).toBe(uploadedAssetId);
    // The uploaded face rides over the curated family, which stays the stack.
    expect(theme?.light.typography.headingFont).toBe("bricolage-grotesque");
  });
});
