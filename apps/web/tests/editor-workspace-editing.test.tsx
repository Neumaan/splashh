// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  act,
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
import type { MediaPickerRenderer } from "../src/editor/media-picker";
import {
  readWorkingCopy,
  workingCopyKey,
  type WorkingCopyStorage,
} from "../src/editor/working-copy";
import type { WriterLockManager } from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";
import { PREVIEW_SELECT_PROFILE_MESSAGE_TYPE } from "../src/preview/preview-protocol";

expect.extend(jestDomMatchers);

const OWNER_ID = "01950000-0000-7000-8000-000000000010";
const PAGE_ID = "01950000-0000-7000-8000-000000000020";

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

function doc(blocks: PageDocumentV1Draft["blocks"] = []): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks,
  };
}

function headerBlock(
  id: string,
  text: string,
  visibility: { hidden?: boolean; pinned?: boolean } = {},
) {
  return {
    id,
    type: "header" as const,
    placement: {},
    visibility: {
      hidden: visibility.hidden ?? false,
      pinned: visibility.pinned ?? false,
    },
    data: { text },
  };
}

const SOCIAL_ICONS_BLOCK_ID = "01950000-0000-7000-8000-0000000000e1";

function socialIconsBlock(
  items: readonly { readonly network: "github"; readonly url: string }[],
) {
  return {
    id: SOCIAL_ICONS_BLOCK_ID,
    type: "social-icons" as const,
    placement: {},
    visibility: { hidden: false, pinned: false },
    data: { items: [...items] },
  };
}

function profileLinksDocument(
  items: readonly { readonly network: "github"; readonly url: string }[],
): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: {
      displayName: "Ada Lovelace",
      links: [{ network: "instagram", url: "https://instagram.com/ada" }],
    },
    blocks: [socialIconsBlock(items)],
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

function storedPending(storage: WorkingCopyStorage) {
  const read = readWorkingCopy(
    storage,
    { ownerId: OWNER_ID, pageId: PAGE_ID },
    (value): value is PageDocumentV1Draft =>
      pageDocumentV1DraftSchema.safeParse(value).success,
  );
  return read.status === "present" ? read.entry.pending : [];
}

function storedProfile(storage: WorkingCopyStorage) {
  return storedDocument(storage)?.profile;
}

function storedFirstBlockData(storage: WorkingCopyStorage) {
  const first = storedDocument(storage)?.blocks?.[0];
  return first !== undefined && first.type !== "section"
    ? first.data
    : undefined;
}

interface RenderOptions {
  readonly initialDocument?: PageDocumentV1Draft;
  readonly storage?: WorkingCopyStorage;
  readonly timeZone?: string;
  readonly now?: string;
  readonly mediaPicker?: MediaPickerRenderer;
  readonly lockManager?: WriterLockManager | null;
}

function renderWorkspace(options: RenderOptions = {}) {
  const storage = options.storage ?? memoryStorage();
  const initialDocument = options.initialDocument ?? doc();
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
              initialDocument={initialDocument}
              storage={storage}
              lockManager={
                options.lockManager !== undefined
                  ? options.lockManager
                  : openLockManager()
              }
              timeZone={options.timeZone ?? "UTC"}
              now={options.now ?? "2026-07-15T12:00:00.000Z"}
              mediaPicker={options.mediaPicker}
            />
          </MemoryRouter>
        </DirtyWorkProvider>
      </WebI18nProvider>,
    ),
  };
}

function picker(): HTMLElement {
  return screen.getByRole("group", { name: "Add a block" });
}

async function waitForReady(): Promise<void> {
  await waitFor(() => {
    expect(
      within(picker()).getByRole("button", { name: "Link" }),
    ).not.toBeDisabled();
  });
}

async function addBlock(label: string): Promise<void> {
  const button = within(picker()).getByRole("button", { name: label });
  await waitFor(() => {
    expect(button).not.toBeDisabled();
  });
  await userEvent.setup().click(button);
}

/** Sets a complete value in one React-compatible input event (D236 provider URLs are validated as a whole). */
function setInputValue(element: HTMLElement, value: string): void {
  if (!(element instanceof HTMLInputElement)) {
    throw new Error("Expected a text input");
  }
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  );
  // oxlint-disable-next-line typescript/unbound-method -- invoked with the input as `this` via Reflect.apply
  const setter = descriptor?.set;
  if (setter === undefined) {
    throw new Error("Missing native input value setter");
  }
  Reflect.apply(setter, element, [value]);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function blockList(): HTMLElement {
  return screen.getByRole("list", { name: "Blocks" });
}

function expectStoredBlock(
  storage: WorkingCopyStorage,
  index: number,
  expected: Readonly<Record<string, unknown>>,
): void {
  expect(storedDocument(storage)?.blocks?.[index]).toMatchObject(expected);
}

const TEST_MEDIA_PICKER: MediaPickerRenderer = ({ onSelect }) => (
  <button
    type="button"
    onClick={() =>
      onSelect({
        assetId: "01980100-0000-7000-8000-000000000010",
        alt: "Chosen alt",
      })
    }
  >
    Pick from library
  </button>
);

describe("EditorWorkspace — all eight blocks and field validation (D229, T06.03)", () => {
  it("adds and edits every supported block type with per-field validation", async () => {
    const user = userEvent.setup();
    const { storage } = renderWorkspace();
    await waitForReady();

    // 1. Link
    await addBlock("Link");
    await user.type(screen.getByLabelText(/Title/), "Portfolio");
    await user.type(
      screen.getByLabelText("Destination URL"),
      "https://example.com",
    );
    expectStoredBlock(storage, 0, {
      type: "link",
      data: { title: "Portfolio", destination: "https://example.com" },
    });

    // 2. Header
    await addBlock("Header");
    await user.type(screen.getByLabelText(/Heading text/), "About me");
    expectStoredBlock(storage, 1, {
      type: "header",
      data: { text: "About me" },
    });

    // 3. Text
    await addBlock("Text");
    await user.type(screen.getByLabelText(/Paragraph text/), "Hello world");
    expectStoredBlock(storage, 2, {
      type: "text",
      data: {
        nodes: [
          {
            type: "paragraph",
            children: [{ type: "text", value: "Hello world" }],
          },
        ],
      },
    });

    // 4. Divider
    await addBlock("Divider");
    expect(
      screen.getByText(
        "Divider renders a horizontal rule with no additional settings.",
      ),
    ).toBeInTheDocument();
    expectStoredBlock(storage, 3, { type: "divider" });

    // 5. Image — invalid UUID is staged as pending input, a valid one saves.
    await addBlock("Image");
    const assetInput = screen.getByLabelText(/Asset ID/);
    await user.type(assetInput, "nope");
    expect(screen.getByText("Enter a valid UUID.")).toBeInTheDocument();
    expect(
      screen.getByText("Fix unfinished field input before publishing."),
    ).toBeInTheDocument();
    await user.clear(assetInput);
    await user.type(assetInput, "01980100-0000-7000-8000-000000000001");
    await user.type(screen.getByLabelText(/Alt text/), "Portrait");
    await user.type(screen.getByLabelText(/Caption/), "Studio");
    expectStoredBlock(storage, 4, {
      type: "image",
      data: {
        assetId: "01980100-0000-7000-8000-000000000001",
        alt: "Portrait",
        caption: "Studio",
      },
    });

    // 6. Social icons — new row requires a valid destination before saving.
    await addBlock("Social icons");
    await user.click(screen.getByRole("button", { name: "Add social link" }));
    expect(screen.getByText("This field is required.")).toBeInTheDocument();
    const networkSelect = screen.getByLabelText(/Network/);
    await user.selectOptions(networkSelect, "instagram");
    const socialUrl = screen.getByLabelText(/Profile link/);
    await user.type(socialUrl, "not-a-url");
    expect(
      screen.getByText("Enter a valid http(s), mailto:, or tel:+ destination."),
    ).toBeInTheDocument();
    await user.clear(socialUrl);
    await user.type(socialUrl, "https://instagram.com/ada");
    await user.keyboard("{Enter}");
    expectStoredBlock(storage, 5, {
      type: "social-icons",
      data: {
        items: [{ network: "instagram", url: "https://instagram.com/ada" }],
      },
    });

    // 7. Video — a D236-approved provider share URL, with invalid input pending
    await addBlock("Video");
    const videoInput = screen.getByLabelText(/Video link/);
    await user.type(videoInput, "http://insecure.example");
    expect(
      screen.getByText("Enter a supported YouTube or Vimeo share link."),
    ).toBeInTheDocument();
    setInputValue(
      screen.getByLabelText(/Video link/),
      "https://www.youtube.com/watch?v=01980200abc",
    );
    expectStoredBlock(storage, 6, {
      type: "video",
      data: { url: "https://www.youtube.com/watch?v=01980200abc" },
    });

    // 8. Music
    await addBlock("Music");
    setInputValue(
      screen.getByLabelText(/Music link/),
      "https://open.spotify.com/track/0198020012345678901234",
    );
    expectStoredBlock(storage, 7, {
      type: "music",
      data: { url: "https://open.spotify.com/track/0198020012345678901234" },
    });

    expect(within(blockList()).getAllByRole("listitem")).toHaveLength(8);
    expect(storedPending(storage)).toStrictEqual([]);
    expect(
      screen.queryByText("Fix unfinished field input before publishing."),
    ).not.toBeInTheDocument();
  });

  it("restores exact invalid input and its field error after reload", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const first = renderWorkspace({
      storage,
      initialDocument: doc([
        {
          id: "01950000-0000-7000-8000-000000000099",
          type: "link",
          placement: {},
          visibility: { hidden: false, pinned: false },
          data: { title: "Portfolio", destination: "https://example.com" },
        },
      ]),
    });
    await waitForReady();
    const destination = screen.getByLabelText("Destination URL");
    await user.clear(destination);
    await user.type(destination, "not-a-url");
    expect(
      screen.getByText("Enter a valid http(s), mailto:, or tel:+ destination."),
    ).toBeInTheDocument();
    expect(storedPending(storage)).toStrictEqual([
      expect.objectContaining({
        blockId: "01950000-0000-7000-8000-000000000099",
        field: "destination",
        value: "not-a-url",
      }),
    ]);
    first.unmount();

    renderWorkspace({
      storage,
      initialDocument: doc([
        {
          id: "01950000-0000-7000-8000-000000000099",
          type: "link",
          placement: {},
          visibility: { hidden: false, pinned: false },
          data: { title: "Portfolio" },
        },
      ]),
    });
    await waitForReady();
    const restored = screen.getByLabelText("Destination URL");
    expect(restored).toHaveValue("not-a-url");
    expect(
      screen.getByText("Enter a valid http(s), mailto:, or tel:+ destination."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Fix unfinished field input before publishing."),
    ).toBeInTheDocument();

    await user.clear(restored);
    await user.type(restored, "https://example.com");
    expect(
      screen.queryByText("Fix unfinished field input before publishing."),
    ).not.toBeInTheDocument();
    expect(storedPending(storage)).toStrictEqual([]);
    const head = storedDocument(storage)?.blocks?.[0];
    expect(
      head !== undefined && head.type !== "section" ? head.data : undefined,
    ).toMatchObject({
      destination: "https://example.com",
    });
  });

  it("validates and persists over-limit profile input verbatim until fixed", async () => {
    const storage = memoryStorage();
    const first = renderWorkspace({ storage });
    await waitForReady();
    const displayName = screen.getByLabelText(/Display name/);
    const tooLong = "a".repeat(81);
    fireEvent.change(displayName, { target: { value: tooLong } });
    expect(screen.getByText("Use at most 80 characters.")).toBeInTheDocument();
    expect(storedDocument(storage)?.profile?.displayName).toBe("Ada Lovelace");
    expect(storedPending(storage)).toStrictEqual([
      expect.objectContaining({
        blockId: "profile",
        field: "displayName",
        value: tooLong,
      }),
    ]);
    first.unmount();

    renderWorkspace({ storage });
    await waitForReady();
    expect(screen.getByLabelText(/Display name/)).toHaveValue(tooLong);
    expect(screen.getByText("Use at most 80 characters.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Display name/), {
      target: { value: "Ada" },
    });
    expect(
      screen.queryByText("Use at most 80 characters."),
    ).not.toBeInTheDocument();
    expect(storedDocument(storage)?.profile?.displayName).toBe("Ada");
  });

  it("edits the profile avatar through validation, reload and the media picker", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const first = renderWorkspace({ storage });
    await waitForReady();
    const avatarInput = screen.getByLabelText("Avatar image asset ID");
    fireEvent.change(avatarInput, { target: { value: "not-an-asset" } });
    expect(
      screen.getByText("Enter a valid image asset ID."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Fix unfinished field input before publishing."),
    ).toBeInTheDocument();
    expect(storedDocument(storage)?.profile?.avatarAssetId).toBeUndefined();
    expect(storedPending(storage)).toStrictEqual([
      expect.objectContaining({
        blockId: "profile",
        field: "avatarAssetId",
        value: "not-an-asset",
      }),
    ]);
    first.unmount();

    const second = renderWorkspace({ storage });
    await waitForReady();
    const restored = screen.getByLabelText("Avatar image asset ID");
    expect(restored).toHaveValue("not-an-asset");
    expect(
      screen.getByText("Enter a valid image asset ID."),
    ).toBeInTheDocument();
    fireEvent.change(restored, {
      target: { value: "01980100-0000-7000-8000-000000000001" },
    });
    expect(storedDocument(storage)?.profile?.avatarAssetId).toBe(
      "01980100-0000-7000-8000-000000000001",
    );
    expect(storedPending(storage)).toStrictEqual([]);
    fireEvent.change(restored, { target: { value: "" } });
    expect(storedDocument(storage)?.profile?.avatarAssetId).toBeUndefined();
    second.unmount();

    const pickerStorage = memoryStorage();
    renderWorkspace({
      storage: pickerStorage,
      mediaPicker: TEST_MEDIA_PICKER,
    });
    await waitForReady();
    await user.click(screen.getByRole("button", { name: "Pick from library" }));
    expect(storedDocument(pickerStorage)?.profile).toStrictEqual({
      displayName: "Ada Lovelace",
      avatarAssetId: "01980100-0000-7000-8000-000000000010",
    });
  });

  it("edits independent profile links with public-contact disclosure and validation", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const blockItems = [
      { network: "github" as const, url: "https://github.com/ada-block" },
    ];
    renderWorkspace({
      storage,
      initialDocument: profileLinksDocument(blockItems),
    });
    await waitForReady();
    expect(
      screen.getByRole("heading", { name: "Profile links" }),
    ).toBeInTheDocument();
    const firstGroup = screen.getByRole("group", { name: "Profile link 1" });
    expect(within(firstGroup).getByLabelText("Network")).toHaveValue(
      "instagram",
    );
    expect(
      within(firstGroup).getByLabelText("Instagram profile link"),
    ).toHaveValue("https://instagram.com/ada");

    await user.click(screen.getByRole("button", { name: "Add profile link" }));
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "instagram", url: "https://instagram.com/ada" },
      { network: "website" },
    ]);
    const secondGroup = screen.getByRole("group", { name: "Profile link 2" });
    expect(within(secondGroup).getByLabelText("Website link")).toHaveValue("");
    expect(
      within(secondGroup).getByText("This field is required."),
    ).toBeInTheDocument();

    await user.selectOptions(
      within(secondGroup).getByLabelText("Network"),
      "email",
    );
    expect(
      screen.getByText(
        "Email and phone links are public. Anyone can see and use them to contact you.",
      ),
    ).toBeInTheDocument();
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "instagram", url: "https://instagram.com/ada" },
      { network: "email" },
    ]);
    const emailInput = within(secondGroup).getByLabelText(
      "Public email address",
    );
    fireEvent.change(emailInput, { target: { value: "not-an-email" } });
    expect(
      within(secondGroup).getByText(
        "Enter one email address without extra recipients or parameters.",
      ),
    ).toBeInTheDocument();
    expect(storedPending(storage)).toStrictEqual([
      expect.objectContaining({
        blockId: "profile",
        field: "links.1.url",
        value: "not-an-email",
      }),
    ]);
    expect(storedFirstBlockData(storage)).toStrictEqual({ items: blockItems });
    fireEvent.change(emailInput, {
      target: { value: "public@example.org" },
    });
    expect(storedPending(storage)).toStrictEqual([]);
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "instagram", url: "https://instagram.com/ada" },
      { network: "email", url: "mailto:public@example.org" },
    ]);
  });

  it("reorders and removes profile links independently of block social lists", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const blockItems = [
      { network: "github" as const, url: "https://github.com/ada-block" },
    ];
    renderWorkspace({
      storage,
      initialDocument: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: {
          displayName: "Ada Lovelace",
          links: [
            { network: "instagram", url: "https://instagram.com/ada" },
            { network: "email", url: "mailto:public@example.org" },
          ],
        },
        blocks: [socialIconsBlock(blockItems)],
      },
    });
    await waitForReady();
    await user.click(
      screen.getByRole("button", { name: "Move profile link 2 up" }),
    );
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "email", url: "mailto:public@example.org" },
      { network: "instagram", url: "https://instagram.com/ada" },
    ]);
    await user.click(
      screen.getByRole("button", { name: "Remove profile link 1" }),
    );
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "instagram", url: "https://instagram.com/ada" },
    ]);
    expect(storedFirstBlockData(storage)).toStrictEqual({ items: blockItems });

    // Editing the block social list never alters the profile links.
    await user.click(
      within(blockList()).getByRole("button", { name: "Edit Social icons" }),
    );
    fireEvent.change(screen.getByLabelText("Profile link"), {
      target: { value: "https://github.com/ada-block-updated" },
    });
    expect(storedFirstBlockData(storage)).toStrictEqual({
      items: [
        {
          network: "github",
          url: "https://github.com/ada-block-updated",
        },
      ],
    });
    expect(storedProfile(storage)?.links).toStrictEqual([
      { network: "instagram", url: "https://instagram.com/ada" },
    ]);
  });

  it("disables adding profile links beyond the placement cap", () => {
    const links = Array.from(
      { length: limits.content.linksPerPlacement },
      (_, index) => ({
        network: "website" as const,
        url: `https://ada.example/${String(index)}`,
      }),
    );
    renderWorkspace({
      storage: memoryStorage(),
      initialDocument: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: { displayName: "Ada Lovelace", links },
        blocks: [],
      },
    });
    expect(
      screen.getByRole("button", { name: "Add profile link" }),
    ).toBeDisabled();
    expect(
      screen.getByText("Your profile has reached the maximum number of links."),
    ).toBeInTheDocument();
  });

  it("selects and focuses the profile card from the preview selection message", async () => {
    renderWorkspace();
    await waitForReady();
    const frame = screen.getByTitle<HTMLIFrameElement>("Page preview");
    const frameWindow = frame.contentWindow;
    if (frameWindow === null) {
      throw new Error("the jsdom frame has no content window");
    }
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
          source: frameWindow,
        }),
      );
    });
    expect(
      screen.getByRole("region", { name: "Public profile" }),
    ).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Editing public profile.",
    );
  });

  it("enters schedules in the creator time zone and rejects DST gaps and overlaps", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const { unmount } = renderWorkspace({
      storage,
      timeZone: "America/New_York",
      initialDocument: doc([
        headerBlock("01950000-0000-7000-8000-000000000091", "Hours"),
      ]),
    });
    await waitForReady();
    const start = screen.getByLabelText(/Start showing \(America\/New_York\)/);
    await user.type(start, "2026-03-08T02:30");
    expect(
      screen.getByText(
        "That local time does not exist in your time zone. Choose another time.",
      ),
    ).toBeInTheDocument();
    await user.clear(start);
    await user.type(start, "2026-07-15T09:30");
    expect(storedDocument(storage)?.blocks?.[0]?.visibility.startsAt).toBe(
      "2026-07-15T13:30:00.000Z",
    );
    expect(within(blockList()).getByText("Scheduled")).toBeInTheDocument();

    const end = screen.getByLabelText(/Stop showing \(America\/New_York\)/);
    await user.type(end, "2026-07-15T08:00");
    expect(
      screen.getByText("End time must be after start time."),
    ).toBeInTheDocument();
    await user.clear(end);
    await user.type(end, "2026-07-15T12:00");
    expect(storedDocument(storage)?.blocks?.[0]?.visibility.endsAt).toBe(
      "2026-07-15T16:00:00.000Z",
    );
    expect(storedPending(storage)).toStrictEqual([]);

    // Ambiguous fall-back local time asks for an offset.
    const freshStart = screen.getByLabelText(
      /Start showing \(America\/New_York\)/,
    );
    await user.clear(freshStart);
    await user.type(freshStart, "2026-11-01T01:30");
    expect(
      screen.getByText(
        "That local time occurs twice in your time zone. Include a UTC offset to choose one.",
      ),
    ).toBeInTheDocument();

    unmount();
    renderWorkspace({
      storage: memoryStorage(),
      timeZone: "America/New_York",
      initialDocument: doc([
        {
          ...headerBlock("01950000-0000-7000-8000-000000000091", "Hours"),
          visibility: {
            hidden: false,
            pinned: false,
            startsAt: "2026-07-15T13:30:00.000Z",
          },
        },
      ]),
    });
    await waitForReady();
    expect(
      screen.getByLabelText(/Start showing \(America\/New_York\)/),
    ).toHaveValue("2026-07-15T09:30");
  });

  it("enforces the pin limit, hides/shows, duplicates, removes, and undoes by keyboard", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    renderWorkspace({
      storage,
      initialDocument: doc([
        headerBlock("01950000-0000-7000-8000-0000000000a1", "H1"),
        headerBlock("01950000-0000-7000-8000-0000000000a2", "H2"),
        headerBlock("01950000-0000-7000-8000-0000000000a3", "H3"),
        headerBlock("01950000-0000-7000-8000-0000000000a4", "H4"),
      ]),
    });
    await waitForReady();
    const list = blockList();
    for (const label of ["H1", "H2", "H3"]) {
      await user.click(
        within(list).getByRole("button", { name: `Edit ${label}` }),
      );
      await user.click(screen.getByRole("switch", { name: "Pin block" }));
    }
    expect(within(list).getAllByText("Pinned")).toHaveLength(3);

    await user.click(within(list).getByRole("button", { name: "Edit H4" }));
    await user.click(screen.getByRole("switch", { name: "Pin block" }));
    expect(
      screen.getByText("You can pin at most 3 blocks."),
    ).toBeInTheDocument();
    expect(storedDocument(storage)?.blocks?.[3]?.visibility.pinned).toBe(false);

    await user.click(within(list).getByRole("button", { name: "Edit H1" }));
    await user.click(screen.getByRole("switch", { name: "Hide block" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Hidden Header block.",
    );
    expect(within(list).getByText("Hidden")).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Hide block" }));
    expect(screen.getByRole("status")).toHaveTextContent("Shown Header block.");

    await user.click(screen.getByRole("button", { name: "Duplicate block" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Duplicated Header block.",
    );
    expect(storedDocument(storage)?.blocks?.[1]?.visibility.pinned).toBe(false);

    await user.click(screen.getByRole("button", { name: "Remove block" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Removed Header block.",
    );

    const focusTarget = within(picker()).getByRole("button", { name: "Link" });
    focusTarget.focus();
    await user.keyboard("{Control>}z{/Control}");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Undid the last change.",
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(screen.getByRole("status")).toHaveTextContent("Redid the change.");
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
  });

  it("reorders by pointer drag and labeled move buttons with focus recovery", async () => {
    const storage = memoryStorage();
    renderWorkspace({
      storage,
      initialDocument: doc([
        headerBlock("01950000-0000-7000-8000-0000000000b1", "A"),
        headerBlock("01950000-0000-7000-8000-0000000000b2", "B"),
      ]),
    });
    await waitForReady();
    const list = blockList();
    const rows = within(list).getAllByRole("listitem");
    const targetRow = rows[1];
    if (targetRow === undefined) throw new Error("missing second row");
    const elementFromPoint = vi.fn(() => targetRow);
    document.elementFromPoint = elementFromPoint;

    const dragA = screen.getByRole("button", { name: "Drag A to reorder" });
    fireEvent.pointerDown(dragA, { clientX: 1, clientY: 1 });
    fireEvent.pointerMove(window, { clientX: 5, clientY: 5 });
    fireEvent.pointerUp(window);

    await waitFor(() => {
      const items = within(blockList()).getAllByRole("listitem");
      expect(items[0]).toHaveTextContent("B");
      expect(items[1]).toHaveTextContent("A");
    });
    expect(elementFromPoint).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Moved Header to position 2 of 2.",
    );
    expect(
      within(blockList()).getByRole("button", { name: "Edit A" }),
    ).toHaveFocus();
    expect(storedDocument(storage)?.blocks?.[0]?.type).toBe("header");

    await userEvent
      .setup()
      .click(within(blockList()).getByRole("button", { name: "Move B down" }));
    await waitFor(() => {
      const items = within(blockList()).getAllByRole("listitem");
      expect(items[0]).toHaveTextContent("A");
      expect(items[1]).toHaveTextContent("B");
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Moved Header to position 2 of 2.",
    );
    expect(
      within(blockList()).getByRole("button", { name: "Edit B" }),
    ).toHaveFocus();
  });

  it("shows the media picker seam for images and applies the chosen asset", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    renderWorkspace({
      storage,
      mediaPicker: TEST_MEDIA_PICKER,
      initialDocument: doc([
        {
          id: "01950000-0000-7000-8000-0000000000c1",
          type: "image",
          placement: {},
          visibility: { hidden: false, pinned: false },
          data: {},
        },
      ]),
    });
    await waitForReady();
    const pickButtons = screen.getAllByRole("button", {
      name: "Pick from library",
    });
    expect(pickButtons).toHaveLength(2);
    const imagePickButton = pickButtons[1];
    if (imagePickButton === undefined) {
      throw new Error("missing image picker button");
    }
    await user.click(imagePickButton);
    const head = storedDocument(storage)?.blocks?.[0];
    expect(
      head !== undefined && head.type !== "section" ? head.data : undefined,
    ).toMatchObject({
      assetId: "01980100-0000-7000-8000-000000000010",
      alt: "Chosen alt",
    });
    expect(screen.getByLabelText(/Alt text/)).toHaveValue("Chosen alt");
  });

  it("keeps an unreadable store readable in read-only mode and unlocks on retry", async () => {
    const user = userEvent.setup();
    const storage = memoryStorage();
    const key = workingCopyKey(OWNER_ID, PAGE_ID);
    storage.setItem(key, "{not-json");
    renderWorkspace({
      storage,
      initialDocument: doc([
        headerBlock("01950000-0000-7000-8000-0000000000d1", "Readable draft"),
      ]),
    });
    await waitFor(() => {
      expect(
        screen.getByText("Local draft could not be read"),
      ).toBeInTheDocument();
    });
    expect(
      within(picker()).getByRole("button", { name: "Link" }),
    ).toBeDisabled();
    expect(screen.getAllByText("Readable draft").length).toBeGreaterThan(0);

    storage.removeItem(key);
    await user.click(
      screen.getByRole("button", { name: "Retry reading local draft" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("Local draft could not be read"),
      ).not.toBeInTheDocument();
      expect(
        within(picker()).getByRole("button", { name: "Link" }),
      ).not.toBeDisabled();
    });
  });
});
