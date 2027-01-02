// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — T06.06 content and social block forms:
 *
 * - Header, Text, Divider, Image and Social icons add, edit, recover pending
 *   input after a reload and keep invalid fields identifiable (D232-D235).
 * - Pending input blocks publish; a meaningful Image without alt autosaves as
 *   a draft and fails publish readiness; decorative stores `alt: ""`.
 * - Social icons keep independent ordered placements, normalize email/phone,
 *   validate named network hosts and show the public-contact disclosure.
 * - Every content block renders through `PageRenderer` at both frame widths.
 */
import {
  blockDraftSchema,
  pageDocumentV1DraftSchema,
  type BlockDraft,
  type BlockPlacement,
  type PageDocumentV1Draft,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { PageRenderer, type RendererLabels } from "@saas/page-renderer";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import {
  CONTENT_BLOCK_TYPES,
  createContentBlockDraft,
  evaluateBlockPublishReadiness,
  evaluateDocumentPublishReadiness,
  isContentBlockType,
  isDocumentPublishReady,
  normalizeImageDestination,
  normalizeSocialDestination,
  publishableDocument,
  type ContentBlockDraft,
  type ImageBlockDraft,
} from "../src/editor/content-blocks";
import {
  ContentFields,
  type ContentFieldsProps,
  type ImageAssetOption,
} from "../src/editor/content-fields";
import {
  useEditorState,
  type UseEditorStateResult,
} from "../src/editor/use-editor-state";
import type { WorkingCopyStorage } from "../src/editor/working-copy";

expect.extend(jestDomMatchers);

const OWNER_ID = "owner-content";
const PAGE_ID = "page-content";
const BLOCK_ID = "01980200-0000-7000-8000-000000000101";
const ASSET_ID = "01980200-0000-7000-8000-0000000000ff";
const SECOND_ASSET_ID = "01980200-0000-7000-8000-0000000000fe";
const NOW = new Date("2027-01-15T12:00:00Z");

const NETWORK_LABELS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  x: "X",
  facebook: "Facebook",
  threads: "Threads",
  github: "GitHub",
  spotify: "Spotify",
  website: "Website",
  email: "Email",
  phone: "Phone",
};

const LABELS: RendererLabels = {
  socialNetworks: NETWORK_LABELS,
  video: "Video placeholder",
  music: "Music placeholder",
  embedTitles: {
    youtube: "YouTube video",
    vimeo: "Vimeo video",
    spotify: "Spotify track",
    "apple-music": "Apple Music track",
    soundcloud: "SoundCloud track",
  },
  opensInNewTab: "Opens in a new tab",
  selectProfile: "Select public profile",
  carouselGroup: "Carousel",
  carouselPrevious: "Previous",
  carouselNext: "Next",
  carouselPosition: "Item {position} of {count}",
};

const MEDIA = {
  imageSource: (assetId: string) => ({
    src: `https://media.example/${assetId}.webp`,
    width: 960,
    height: 640,
  }),
};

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

function isDraftDocument(value: unknown): value is PageDocumentV1Draft {
  return pageDocumentV1DraftSchema.safeParse(value).success;
}

function isBlockDraft(value: unknown): value is BlockDraft {
  return blockDraftSchema.safeParse(value).success;
}

function isContentBlockDraft(block: BlockDraft): block is ContentBlockDraft {
  return isContentBlockType(block.type);
}

const ENVELOPE = {
  id: BLOCK_ID,
  placement: {},
  visibility: { hidden: false, pinned: false },
} as const;

function layoutDocument(block: ContentBlockDraft): PageDocumentV1Draft {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [block],
  };
}

interface HarnessProps {
  readonly initial: PageDocumentV1Draft;
  readonly storage: WorkingCopyStorage;
  readonly blockId: string;
  readonly readyAssets?: readonly ImageAssetOption[] | undefined;
  readonly includePlacementUpdate?: boolean | undefined;
}

let editor: UseEditorStateResult<PageDocumentV1Draft> | undefined;
let renderedBlock: ContentBlockDraft | undefined;

function Harness({
  initial,
  storage,
  blockId,
  readyAssets,
  includePlacementUpdate = true,
}: HarnessProps): ReactElement | null {
  const state = useEditorState<PageDocumentV1Draft>({
    ownerId: OWNER_ID,
    pageId: PAGE_ID,
    initial,
    isDocument: isDraftDocument,
    storage,
  });
  const block = state.pageState.blocks?.find(
    (item): item is BlockDraft =>
      item.id === blockId && item.type !== "section",
  );
  const contentBlock =
    block !== undefined && isContentBlockDraft(block) ? block : undefined;
  editor = state;
  renderedBlock = contentBlock;

  const replaceBlock = (
    id: string,
    updater: (current: BlockDraft) => BlockDraft,
  ): void => {
    const blocks = (state.pageState.blocks ?? []).map((item) =>
      item.id === id && item.type !== "section" ? updater(item) : item,
    );
    state.applyTyping(`${id}:block`, { ...state.pageState, blocks });
  };
  const onUpdateData: ContentFieldsProps["onUpdateData"] = (
    id,
    _target,
    nextData,
  ) => {
    replaceBlock(id, (current) => {
      const next = { ...current, data: nextData };
      return isBlockDraft(next) ? next : current;
    });
  };
  const onUpdatePlacement: ContentFieldsProps["onUpdatePlacement"] =
    includePlacementUpdate
      ? (id: string, patch: Partial<BlockPlacement>) => {
          replaceBlock(id, (current) =>
            blockDraftSchema.parse({
              ...current,
              placement: { ...current.placement, ...patch },
            }),
          );
        }
      : undefined;

  if (contentBlock === undefined) {
    return null;
  }
  return (
    <ContentFields
      block={contentBlock}
      pending={state.pending}
      readOnly={state.readOnly}
      onUpdateData={onUpdateData}
      onStagePending={state.stagePendingInput}
      onClearPending={state.clearPendingInput}
      readyAssets={readyAssets}
      onUpdatePlacement={onUpdatePlacement}
    />
  );
}

function renderFields(
  block: ContentBlockDraft,
  options: {
    readonly readyAssets?: readonly ImageAssetOption[] | undefined;
    readonly includePlacementUpdate?: boolean | undefined;
    readonly storage?: WorkingCopyStorage | undefined;
  } = {},
): {
  readonly view: ReturnType<typeof render>;
  readonly storage: WorkingCopyStorage;
  reload: () => void;
} {
  const storage = options.storage ?? memoryStorage();
  const props: HarnessProps = {
    initial: layoutDocument(block),
    storage,
    blockId: BLOCK_ID,
    readyAssets: options.readyAssets,
    includePlacementUpdate: options.includePlacementUpdate,
  };
  let view = render(<Harness {...props} />);
  return {
    view,
    storage,
    reload: () => {
      view.unmount();
      view = render(<Harness {...props} />);
    },
  };
}

function currentEditor(): UseEditorStateResult<PageDocumentV1Draft> {
  if (editor === undefined) {
    throw new Error("the harness did not report editor state");
  }
  return editor;
}

function currentBlock(): ContentBlockDraft {
  if (renderedBlock === undefined) {
    throw new Error("the harness did not render a content block");
  }
  return renderedBlock;
}

function currentImageData(): ImageBlockDraft["data"] {
  const block = currentBlock();
  if (block.type !== "image") {
    throw new Error("expected an image block");
  }
  return block.data;
}

function renderPage(
  document: PageDocumentV1Draft,
  width: "phone" | "desktop",
): string {
  const view = render(
    <PageRenderer
      document={document}
      now={NOW}
      width={width}
      links="enabled"
      media={MEDIA}
      labels={LABELS}
    />,
  );
  const markup = view.container.innerHTML;
  view.unmount();
  return markup;
}

afterEach(() => {
  cleanup();
  editor = undefined;
  renderedBlock = undefined;
});

describe("content block model helpers", () => {
  it("creates a contract-valid empty draft for every content type", () => {
    for (const type of CONTENT_BLOCK_TYPES) {
      const block = createContentBlockDraft(type, BLOCK_ID);
      expect(block.type).toBe(type);
      expect(blockDraftSchema.safeParse(block).success).toBe(true);
      expect(isContentBlockType(block.type)).toBe(true);
    }
    expect(isContentBlockType("link")).toBe(false);
  });

  it("normalizes explicit social destinations and optional image links", () => {
    expect(normalizeSocialDestination("email", "  asha@example.org ")).toBe(
      "mailto:asha@example.org",
    );
    expect(
      normalizeSocialDestination("email", "a@b.co, c@d.co"),
    ).toBeUndefined();
    expect(normalizeSocialDestination("phone", "+1 (555) 010-0100")).toBe(
      "tel:+15550100100",
    );
    expect(normalizeSocialDestination("phone", "5550100")).toBeUndefined();
    expect(
      normalizeSocialDestination("instagram", "https://instagram.com/asha"),
    ).toBe("https://instagram.com/asha");
    expect(
      normalizeSocialDestination("instagram", "https://example.com/asha"),
    ).toBeUndefined();
    expect(normalizeImageDestination("")).toBeUndefined();
    expect(normalizeImageDestination("not a link")).toBeNull();
    expect(normalizeImageDestination("https://asha.example/live")).toBe(
      "https://asha.example/live",
    );
  });
});

describe("Header and Divider fields", () => {
  it("edits header text, stages invalid input across reload and updates alignment", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields({
      ...ENVELOPE,
      type: "header",
      data: {},
    });
    const input = screen.getByLabelText("Header text");
    await user.type(input, "Selected work");
    expect(currentBlock().data).toStrictEqual({ text: "Selected work" });
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);

    fireEvent.change(input, { target: { value: "   " } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This field is required.",
    );
    expect(currentEditor().pending).toStrictEqual([
      { blockId: BLOCK_ID, field: "text", value: "   " },
    ]);
    expect(
      evaluateBlockPublishReadiness(currentBlock(), currentEditor().pending)
        .ready,
    ).toBe(false);

    reload();
    expect(screen.getByLabelText("Header text")).toHaveValue("   ");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This field is required.",
    );

    const reloadedInput = screen.getByLabelText("Header text");
    fireEvent.change(reloadedInput, { target: { value: "Selected work" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(currentBlock().data).toStrictEqual({ text: "Selected work" });
    expect(currentEditor().pending).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Center" }));
    expect(currentBlock().placement.alignment).toBe("center");
    expect(
      evaluateBlockPublishReadiness(currentBlock(), currentEditor().pending)
        .ready,
    ).toBe(true);
  });

  it("disables header alignment when no placement update seam is supplied", () => {
    renderFields(
      { ...ENVELOPE, type: "header", data: { text: "Title" } },
      { includePlacementUpdate: false },
    );
    expect(screen.getByRole("button", { name: "Center" })).toBeDisabled();
  });

  it("renders the Divider note without content fields", () => {
    renderFields({ ...ENVELOPE, type: "divider", data: {} });
    expect(
      screen.getByText("Dividers separate sections of your page."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
  });
});

describe("Text fields", () => {
  it("adds runs, edits marks, validates links and recovers pending input", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields({
      ...ENVELOPE,
      type: "text",
      data: {},
    });
    expect(
      screen.getByText("No text yet. Add a paragraph or a list."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add paragraph" }));
    const paragraph = screen.getByRole("group", { name: "Paragraph 1" });

    await user.click(
      within(paragraph).getByRole("button", { name: "Add text" }),
    );
    await user.type(within(paragraph).getByLabelText("Text"), "Hello");
    await user.click(
      within(paragraph).getByRole("button", { name: "Add text" }),
    );
    expect(currentBlock().data).toStrictEqual({
      nodes: [
        { type: "paragraph", children: [{ type: "text", value: "Hello" }] },
      ],
    });

    await user.click(within(paragraph).getByRole("button", { name: "Bold" }));
    await user.click(within(paragraph).getByRole("button", { name: "Italic" }));
    expect(currentBlock().data).toStrictEqual({
      nodes: [
        {
          type: "paragraph",
          children: [
            { type: "text", value: "Hello", bold: true, italic: true },
          ],
        },
      ],
    });

    await user.click(
      within(paragraph).getByRole("button", { name: "Add link" }),
    );
    await user.type(within(paragraph).getByLabelText("Link label"), "Site");
    await user.type(
      within(paragraph).getByLabelText("Link destination"),
      "not a link",
    );
    expect(within(paragraph).getByRole("alert")).toHaveTextContent(
      "Enter a valid link or contact address.",
    );
    expect(
      evaluateBlockPublishReadiness(currentBlock(), currentEditor().pending)
        .ready,
    ).toBe(false);

    reload();
    const reloadedParagraph = screen.getByRole("group", {
      name: "Paragraph 1",
    });
    expect(
      within(reloadedParagraph).getByLabelText("Link destination"),
    ).toHaveValue("not a link");
    expect(within(reloadedParagraph).getByRole("alert")).toHaveTextContent(
      "Enter a valid link or contact address.",
    );
    fireEvent.change(
      within(reloadedParagraph).getByLabelText("Link destination"),
      { target: { value: "https://asha.example" } },
    );
    await user.click(
      within(reloadedParagraph).getByRole("button", { name: "Add link" }),
    );
    expect(currentEditor().pending).toEqual([]);
    expect(currentBlock().data).toStrictEqual({
      nodes: [
        {
          type: "paragraph",
          children: [
            { type: "text", value: "Hello", bold: true, italic: true },
            {
              type: "link",
              label: "Site",
              destination: "https://asha.example",
            },
          ],
        },
      ],
    });
    expect(
      evaluateBlockPublishReadiness(currentBlock(), currentEditor().pending)
        .ready,
    ).toBe(true);

    const runInputs = within(reloadedParagraph).getAllByLabelText("Text");
    const firstRunInput = runInputs[0];
    if (firstRunInput === undefined) {
      throw new Error("expected a text run input");
    }
    fireEvent.change(firstRunInput, { target: { value: "" } });
    expect(within(reloadedParagraph).getByRole("alert")).toHaveTextContent(
      "Enter text or a link label.",
    );
    reload();
    expect(screen.getByLabelText("Text")).toHaveValue("");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter text or a link label.",
    );
    fireEvent.change(screen.getByLabelText("Text"), {
      target: { value: "Hello again" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("adds nested lists up to three levels and edits list order", async () => {
    const user = userEvent.setup();
    renderFields({ ...ENVELOPE, type: "text", data: {} });
    await user.click(screen.getByRole("button", { name: "Add bulleted list" }));
    await user.click(screen.getByRole("button", { name: "Numbered" }));
    expect(currentBlock().data).toStrictEqual({
      nodes: [
        {
          type: "list",
          ordered: true,
          items: [{ children: [] }],
        },
      ],
    });

    await user.click(screen.getByRole("button", { name: "Add nested list" }));
    await user.click(screen.getByRole("button", { name: "Add nested list" }));
    const addNested = screen.getByRole("button", { name: "Add nested list" });
    expect(addNested).toBeDisabled();
    expect(
      screen.getByText("Lists can nest up to 3 levels."),
    ).toBeInTheDocument();
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);

    const list = screen.getByRole("group", { name: "List 1" });
    const addItems = within(list).getAllByRole("button", { name: "Add item" });
    const lastAddItem = addItems.at(-1);
    if (lastAddItem === undefined) {
      throw new Error("expected an add-item control");
    }
    await user.click(lastAddItem);
    expect(currentBlock().data).toMatchObject({
      nodes: [
        {
          type: "list",
          items: [
            { children: [], sublist: { type: "list" } },
            { children: [] },
          ],
        },
      ],
    });
    await user.click(
      within(list).getByRole("button", { name: "Remove item 2" }),
    );
    expect(currentBlock().data).toMatchObject({
      nodes: [
        { type: "list", items: [{ children: [], sublist: { type: "list" } }] },
      ],
    });
  });
});

describe("Image fields", () => {
  const READY_ASSETS: readonly ImageAssetOption[] = [
    { id: ASSET_ID, label: "Portrait", alt: "A portrait" },
    { id: SECOND_ASSET_ID, label: "Unlabelled" },
  ];

  it("keeps missing meaningful alt draftable but not publishable and switches to decorative", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields(
      { ...ENVELOPE, type: "image", data: {} },
      { readyAssets: READY_ASSETS },
    );
    expect(screen.getByText("Choose a ready image.")).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText("Ready image asset"),
      SECOND_ASSET_ID,
    );
    expect(currentBlock().data).toStrictEqual({ assetId: SECOND_ASSET_ID });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Meaningful images need alt text before publishing.",
    );
    expect(blockDraftSchema.safeParse(currentBlock()).success).toBe(true);
    expect(
      pageDocumentV1DraftSchema.safeParse(currentEditor().pageState).success,
    ).toBe(true);
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(false);
    expect(isDocumentPublishReady(currentEditor().pageState, [])).toBe(false);
    expect(publishableDocument(currentEditor().pageState, [])).toBeUndefined();

    await user.type(screen.getByLabelText("Alt text"), "A microphone");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
    expect(publishableDocument(currentEditor().pageState, [])).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Decorative image" }));
    expect(currentBlock().data).toStrictEqual({
      assetId: SECOND_ASSET_ID,
      role: "decorative",
      alt: "",
    });
    expect(screen.queryByLabelText("Alt text")).toBeNull();
    expect(
      screen.getByText(/Decorative images render with empty alt text/),
    ).toBeInTheDocument();
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);

    await user.click(screen.getByRole("button", { name: "Meaningful image" }));
    expect(currentBlock().data).toStrictEqual({
      assetId: SECOND_ASSET_ID,
      role: "meaningful",
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Meaningful images need alt text before publishing.",
    );
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(false);

    await user.selectOptions(
      screen.getByLabelText("Ready image asset"),
      ASSET_ID,
    );
    expect(screen.getByLabelText("Alt text")).toHaveValue("A portrait");
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
    reload();
    expect(screen.getByLabelText("Alt text")).toHaveValue("A portrait");
  });

  it("stages invalid alt, caption, crop focal point and destination across reload", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields(
      {
        ...ENVELOPE,
        type: "image",
        data: { assetId: ASSET_ID, alt: "A microphone" },
      },
      { readyAssets: READY_ASSETS },
    );
    const altInput = screen.getByLabelText("Alt text");
    fireEvent.change(altInput, {
      target: { value: "a".repeat(limits.content.imageAlt + 1) },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Use at most ${limits.content.imageAlt} characters.`,
    );
    expect(currentEditor().pending).toHaveLength(1);
    expect(
      evaluateBlockPublishReadiness(currentBlock(), currentEditor().pending)
        .ready,
    ).toBe(false);

    reload();
    expect(screen.getByLabelText("Alt text")).toHaveValue(
      "a".repeat(limits.content.imageAlt + 1),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Use at most ${limits.content.imageAlt} characters.`,
    );
    fireEvent.change(screen.getByLabelText("Alt text"), {
      target: { value: "A microphone" },
    });
    expect(currentEditor().pending).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Landscape (16:9)" }));
    expect(currentImageData().crop).toStrictEqual({ ratio: "16:9" });
    fireEvent.change(screen.getByLabelText("Focal point horizontal (0 to 1)"), {
      target: { value: "0.25" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter both focal point values or leave both blank.",
    );
    fireEvent.change(screen.getByLabelText("Focal point vertical (0 to 1)"), {
      target: { value: "0.75" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(currentImageData().crop).toStrictEqual({
      ratio: "16:9",
      focalPoint: { x: 0.25, y: 0.75 },
    });

    fireEvent.change(screen.getByLabelText("Focal point horizontal (0 to 1)"), {
      target: { value: "2" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a number from 0 to 1.",
    );
    reload();
    expect(
      screen.getByLabelText("Focal point horizontal (0 to 1)"),
    ).toHaveValue(2);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a number from 0 to 1.",
    );
    fireEvent.change(screen.getByLabelText("Focal point horizontal (0 to 1)"), {
      target: { value: "0.5" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(currentImageData().crop).toStrictEqual({
      ratio: "16:9",
      focalPoint: { x: 0.5, y: 0.75 },
    });

    await user.type(screen.getByLabelText("Caption"), "Live at the hall");
    expect(currentImageData().caption).toBe("Live at the hall");
    fireEvent.change(screen.getByLabelText("Caption"), {
      target: { value: "c".repeat(limits.content.imageCaption + 1) },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Use at most ${limits.content.imageCaption} characters.`,
    );
    reload();
    expect(screen.getByRole("alert")).toHaveTextContent(
      `Use at most ${limits.content.imageCaption} characters.`,
    );
    fireEvent.change(screen.getByLabelText("Caption"), {
      target: { value: "Live at the hall" },
    });
    expect(currentEditor().pending).toEqual([]);

    await user.type(
      screen.getByLabelText("Image link destination"),
      "javascript:alert(1)",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid link or contact address.",
    );
    reload();
    expect(screen.getByLabelText("Image link destination")).toHaveValue(
      "javascript:alert(1)",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid link or contact address.",
    );
    fireEvent.change(screen.getByLabelText("Image link destination"), {
      target: { value: "https://asha.example/live" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(currentImageData().destination).toBe("https://asha.example/live");
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
  });

  it("validates an asset id directly when no ready assets are supplied", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields({ ...ENVELOPE, type: "image", data: {} });
    const input = screen.getByLabelText("Image asset ID");
    await user.type(input, "not-a-uuid");
    expect(
      screen.getByText("Enter a valid image asset ID."),
    ).toBeInTheDocument();
    reload();
    expect(screen.getByLabelText("Image asset ID")).toHaveValue("not-a-uuid");
    expect(
      screen.getByText("Enter a valid image asset ID."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Image asset ID"), {
      target: { value: ASSET_ID },
    });
    expect(currentBlock().data).toStrictEqual({ assetId: ASSET_ID });
    expect(currentEditor().pending).toEqual([]);
    expect(screen.queryByText("Enter a valid image asset ID.")).toBeNull();
    expect(screen.queryByText("Choose a ready image.")).toBeNull();
    expect(
      screen.getByText("Meaningful images need alt text before publishing."),
    ).toBeInTheDocument();
  });
});

describe("Social icons fields", () => {
  it("adds links, validates hosts, normalizes email/phone and discloses public contact", async () => {
    const user = userEvent.setup();
    const { reload } = renderFields({
      ...ENVELOPE,
      type: "social-icons",
      data: {},
    });
    expect(
      screen.getByText("No social or contact links yet."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add social link" }));
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "website" }],
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This field is required.",
    );
    expect(screen.queryByText(/Email and phone links are public/)).toBeNull();

    const urlInput = screen.getByLabelText("Website link");
    await user.type(urlInput, "https://asha.example");
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "website", url: "https://asha.example" }],
    });
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);

    const networkSelect = screen.getByLabelText("Network");
    expect(within(networkSelect).getAllByRole("option")).toHaveLength(12);
    await user.selectOptions(networkSelect, "instagram");
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "instagram" }],
    });
    expect(screen.getByLabelText("Instagram profile link")).toHaveValue("");
    await user.type(
      screen.getByLabelText("Instagram profile link"),
      "https://example.com/asha",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a complete link on Instagram.",
    );
    expect(currentEditor().pending).toHaveLength(1);
    reload();
    expect(screen.getByLabelText("Instagram profile link")).toHaveValue(
      "https://example.com/asha",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a complete link on Instagram.",
    );
    fireEvent.change(screen.getByLabelText("Instagram profile link"), {
      target: { value: "https://instagram.com/asha" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "instagram", url: "https://instagram.com/asha" }],
    });

    await user.selectOptions(screen.getByLabelText("Network"), "email");
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "email" }],
    });
    expect(
      screen.getByText(
        "Email and phone links are public. Anyone can see and use them to contact you.",
      ),
    ).toBeInTheDocument();
    await user.type(
      screen.getByLabelText("Public email address"),
      "asha@example.org",
    );
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "email", url: "mailto:asha@example.org" }],
    });
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
    fireEvent.change(screen.getByLabelText("Public email address"), {
      target: { value: "asha@example.org, ben@example.org" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter one email address without extra recipients or parameters.",
    );
    reload();
    expect(screen.getByLabelText("Public email address")).toHaveValue(
      "asha@example.org, ben@example.org",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter one email address without extra recipients or parameters.",
    );
    fireEvent.change(screen.getByLabelText("Public email address"), {
      target: { value: "asha@example.org" },
    });
    expect(currentEditor().pending).toEqual([]);

    await user.selectOptions(screen.getByLabelText("Network"), "phone");
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "phone" }],
    });
    await user.type(
      screen.getByLabelText("Public phone number"),
      "+1 (555) 010-0100",
    );
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "phone", url: "tel:+15550100100" }],
    });
    expect(evaluateBlockPublishReadiness(currentBlock(), []).ready).toBe(true);
    fireEvent.change(screen.getByLabelText("Public phone number"), {
      target: { value: "5550100" },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter an international phone number starting with +.",
    );
    fireEvent.change(screen.getByLabelText("Public phone number"), {
      target: { value: "+1 555 010 0100" },
    });
    expect(currentEditor().pending).toEqual([]);
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "phone", url: "tel:+15550100100" }],
    });
    expect(
      screen.getByText(
        "Email and phone links are public. Anyone can see and use them to contact you.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps independent ordered placements and caps the list", async () => {
    const user = userEvent.setup();
    renderFields({
      ...ENVELOPE,
      type: "social-icons",
      data: {
        items: [
          { network: "instagram", url: "https://instagram.com/asha" },
          { network: "github", url: "https://github.com/asha" },
        ],
      },
    });
    expect(screen.getByRole("group", { name: "Link 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Move link 2 up" }));
    expect(currentBlock().data).toStrictEqual({
      items: [
        { network: "github", url: "https://github.com/asha" },
        { network: "instagram", url: "https://instagram.com/asha" },
      ],
    });
    await user.click(screen.getByRole("button", { name: "Remove link 1" }));
    expect(currentBlock().data).toStrictEqual({
      items: [{ network: "instagram", url: "https://instagram.com/asha" }],
    });
    await user.click(screen.getByRole("button", { name: "Add social link" }));
    expect(currentBlock().data).toStrictEqual({
      items: [
        { network: "instagram", url: "https://instagram.com/asha" },
        { network: "website" },
      ],
    });
  });

  it("disables adding beyond the placement link cap", () => {
    const items = Array.from(
      { length: limits.content.linksPerPlacement },
      () => ({ network: "website" as const, url: "https://asha.example" }),
    );
    renderFields({
      ...ENVELOPE,
      type: "social-icons",
      data: { items },
    });
    expect(
      screen.getByRole("button", { name: "Add social link" }),
    ).toBeDisabled();
    expect(
      screen.getByText("This block has reached the maximum number of links."),
    ).toBeInTheDocument();
  });
});

describe("PageRenderer output for content blocks at both frame widths", () => {
  it("renders edited header, text, divider, image and social icons in phone and desktop", () => {
    const document: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980200-0000-7000-8000-000000000201",
          placement: { alignment: "center" },
          visibility: { hidden: false, pinned: false },
          type: "header",
          data: { text: "Selected work" },
        },
        {
          id: "01980200-0000-7000-8000-000000000202",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "text",
          data: {
            nodes: [
              {
                type: "paragraph",
                children: [
                  {
                    type: "text",
                    value: "Field notes",
                    bold: true,
                    italic: true,
                  },
                  {
                    type: "link",
                    label: "Read more",
                    destination: "https://asha.example/notes",
                  },
                ],
              },
              {
                type: "list",
                ordered: true,
                items: [{ children: [{ type: "text", value: "First item" }] }],
              },
            ],
          },
        },
        {
          id: "01980200-0000-7000-8000-000000000203",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "divider",
          data: {},
        },
        {
          id: "01980200-0000-7000-8000-000000000204",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "image",
          data: {
            assetId: ASSET_ID,
            role: "meaningful",
            alt: "A microphone",
            caption: "Live at the hall",
            crop: { ratio: "16:9", focalPoint: { x: 0.25, y: 0.75 } },
            destination: "https://asha.example/live",
          },
        },
        {
          id: "01980200-0000-7000-8000-000000000205",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "social-icons",
          data: {
            items: [
              { network: "instagram", url: "https://instagram.com/asha" },
              { network: "phone", url: "tel:+15550100100" },
            ],
          },
        },
      ],
    };
    expect(evaluateDocumentPublishReadiness(document, []).ready).toBe(true);
    const published = publishableDocument(document, []);
    expect(published).toBeDefined();
    if (published === undefined) {
      throw new Error("expected a publishable document");
    }
    const phone = renderPage(published, "phone");
    const desktop = renderPage(published, "desktop");
    expect(phone).toContain("spr-width-phone");
    expect(desktop).toContain("spr-width-desktop");
    for (const markup of [phone, desktop]) {
      expect(markup).toContain("spr-align-center");
      expect(markup).toContain('<h2 class="spr-header">Selected work</h2>');
      expect(markup).toContain("<strong");
      expect(markup).toContain("<em");
      expect(markup).toContain('href="https://asha.example/notes"');
      expect(markup).toContain("<ol");
      expect(markup).toContain("First item");
      expect(markup).toContain('<hr class="spr-divider"');
      expect(markup).toContain('alt="A microphone"');
      expect(markup).toContain("spr-image-crop-landscape");
      expect(markup).toContain("object-position: 25% 75%");
      expect(markup).toContain("Live at the hall");
      expect(markup).toContain('href="https://asha.example/live"');
      expect(markup).toContain('aria-label="Instagram"');
      expect(markup).toContain('aria-label="Phone"');
      expect(markup).toContain("spr-social-label");
      expect(markup).toContain('href="tel:+15550100100"');
    }
  });

  it("passes readiness for a profile-only page and blocks a missing display name", () => {
    const profileOnly: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: {
        displayName: "Asha Brown",
        bio: "Plain text bio",
        avatarAssetId: ASSET_ID,
        links: [{ network: "website", url: "https://asha.example" }],
      },
      blocks: [],
    };
    expect(evaluateDocumentPublishReadiness(profileOnly, []).ready).toBe(true);
    expect(publishableDocument(profileOnly, [])).toBeDefined();
    expect(
      evaluateDocumentPublishReadiness(profileOnly, [
        { blockId: "profile", field: "links.0.url", value: "not-a-url" },
      ]).ready,
    ).toBe(false);

    const unnamed: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: { bio: "Bio without a name" },
      blocks: [],
    };
    const readiness = evaluateDocumentPublishReadiness(unnamed, []);
    expect(readiness.ready).toBe(false);
    expect(readiness.issues).toContainEqual(
      expect.objectContaining({ blockId: null, field: "profile.displayName" }),
    );
    expect(publishableDocument(unnamed, [])).toBeUndefined();
  });

  it("renders a decorative image with empty alt and hides it from assistive technology", () => {
    const document: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980200-0000-7000-8000-000000000206",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "image",
          data: { assetId: ASSET_ID, role: "decorative", alt: "" },
        },
      ],
    };
    const published = publishableDocument(document, []);
    expect(published).toBeDefined();
    if (published === undefined) {
      throw new Error("expected a publishable document");
    }
    const markup = renderPage(published, "phone");
    expect(markup).toContain('alt=""');
    expect(markup).toContain("spr-width-phone");
  });
});
