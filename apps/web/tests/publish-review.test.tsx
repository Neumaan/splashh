// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  type BlockDraft,
  type PageDocumentV1Draft,
  type PublishReviewIssue,
} from "@saas/api-contract";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { defaultPageTheme } from "@saas/page-renderer";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublishReviewPanel } from "../src/editor/publish-review-panel";
import {
  mergeReviewIssues,
  type PublishReviewPort,
} from "../src/editor/publish-review";
import type { PendingInputEntry } from "../src/editor/working-copy";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

afterEach(() => {
  cleanup();
});

const LINK_BLOCK_ID = "01950700-0000-7000-8000-000000000001";
const ASSET_ID = "01950700-0000-7000-8000-0000000000ff";

function linkBlock(data: Record<string, unknown> = {}): BlockDraft {
  return {
    id: LINK_BLOCK_ID,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "link",
    data,
  };
}

function withBlocks(
  blocks: readonly BlockDraft[],
  profile?: Record<string, string>,
): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    ...(profile === undefined ? {} : { profile }),
    blocks: [...blocks],
  };
}

function renderPanel(options?: {
  readonly document?: PageDocumentV1Draft;
  readonly pending?: readonly PendingInputEntry[];
  readonly conflict?: boolean;
  readonly isOnline?: boolean;
  readonly reviewPort?: PublishReviewPort | undefined;
  readonly onGoToField?: (blockId: string) => void;
  readonly onAnnounce?: (message: string) => void;
}) {
  const document: PageDocumentV1Draft = options?.document ?? {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks: [],
  };
  const onGoToField = options?.onGoToField ?? (() => undefined);
  const onAnnounce = options?.onAnnounce ?? (() => undefined);
  const announce = vi.fn(onAnnounce);
  const goToField = vi.fn(onGoToField);
  return {
    announce,
    goToField,
    ...render(
      <WebI18nProvider>
        <PublishReviewPanel
          document={document}
          pending={options?.pending ?? []}
          conflict={options?.conflict ?? false}
          isOnline={options?.isOnline ?? true}
          reviewPort={options?.reviewPort}
          onGoToField={goToField}
          onAnnounce={announce}
        />
      </WebI18nProvider>,
    ),
  };
}

describe("mergeReviewIssues", () => {
  const incomplete: PublishReviewIssue = {
    kind: "incomplete-input",
    blockId: LINK_BLOCK_ID,
    field: "data.title",
  };

  it("puts server issues first and dedupes identical local issues", () => {
    const asset: PublishReviewIssue = {
      kind: "asset",
      blockId: LINK_BLOCK_ID,
      field: "data.assetId",
    };
    const pending: PublishReviewIssue = {
      kind: "pending-input",
      blockId: LINK_BLOCK_ID,
      field: "data.title",
    };
    const merged = mergeReviewIssues(
      [asset, incomplete],
      [incomplete, pending],
    );
    expect(merged).toEqual([asset, incomplete, pending]);
  });

  it("keeps local issues when the server reports none", () => {
    expect(mergeReviewIssues([], [incomplete])).toEqual([incomplete]);
  });
});

describe("PublishReviewPanel (T06.12)", () => {
  it("reports a ready current state with no issue rows", () => {
    renderPanel();
    expect(
      screen.getAllByText(
        "Ready to publish. Publish itself arrives with the paid plan.",
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("lists incomplete input linked to its field and page profile", () => {
    renderPanel({ document: withBlocks([linkBlock()]) });
    const summary = screen.getByText(
      "3 items need attention before publishing.",
    );
    expect(summary).toBeInTheDocument();
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getAllByText("Public profile")).toHaveLength(1);
    expect(within(list).getAllByText("Link")).toHaveLength(2);
    expect(within(list).getByText("Title")).toBeInTheDocument();
    expect(within(list).getByText("Destination URL")).toBeInTheDocument();
    expect(
      within(list).getAllByText("Complete this field before publishing.")
        .length,
    ).toBe(3);
  });

  it("labels profile avatar and link issues under Public profile (T06.13)", async () => {
    const user = userEvent.setup();
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockResolvedValue({
        status: "blocked",
        issues: [
          {
            kind: "asset",
            blockId: null,
            field: "profile.avatarAssetId",
          },
        ],
      }),
    };
    renderPanel({
      document: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: {
          displayName: "Ada Lovelace",
          avatarAssetId: ASSET_ID,
          links: [{ network: "website" }],
        },
        blocks: [],
      },
      reviewPort,
    });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    const list = screen.getByRole("list");
    await waitFor(() => {
      expect(
        within(list).getByText("Avatar image asset ID"),
      ).toBeInTheDocument();
    });
    expect(within(list).getByText("Profile links")).toBeInTheDocument();
    expect(within(list).getAllByText("Public profile")).toHaveLength(2);
  });

  it("keeps invalid local buffer entries visible as pending input", () => {
    renderPanel({
      pending: [
        {
          blockId: LINK_BLOCK_ID,
          field: "data.title",
          value: "a".repeat(120),
          error: "Use at most 80 characters.",
        },
      ],
    });
    expect(
      screen.getByText("1 item needs attention before publishing."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Finish the invalid input saved for this field."),
    ).toBeInTheDocument();
  });

  it("shows a navigable issue for a block the document still holds", () => {
    const goToField = vi.fn();
    renderPanel({
      document: withBlocks([linkBlock()]),
      onGoToField: goToField,
    });
    const button = screen.getAllByRole("button", { name: "Go to field" }).at(0);
    expect(button).toBeDefined();
    button?.click();
    expect(goToField).toHaveBeenCalledWith(LINK_BLOCK_ID);
  });

  it("pauses the review and the server check while a conflict is unresolved", () => {
    const reviewPublish = vi.fn();
    const reviewPort: PublishReviewPort = { reviewPublish };
    renderPanel({
      conflict: true,
      reviewPort,
    });
    expect(
      screen.getByText(
        "Publishing is paused while the draft revision conflict is unresolved.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Check with the server" }),
    ).toBeDisabled();
    expect(reviewPublish).not.toHaveBeenCalled();
  });

  it("runs the server check, merges asset issues in and announces the count", async () => {
    const user = userEvent.setup();
    const reviewPublish = vi.fn().mockResolvedValue({
      status: "blocked",
      issues: [
        {
          kind: "asset",
          blockId: LINK_BLOCK_ID,
          field: "data.thumbnailAssetId",
        },
      ],
    });
    const reviewPort: PublishReviewPort = { reviewPublish };
    const { announce } = renderPanel({
      document: withBlocks(
        [
          linkBlock({
            title: "Portfolio",
            destination: "https://ada.example",
            thumbnailAssetId: ASSET_ID,
          }),
        ],
        { displayName: "Ada" },
      ),
      reviewPort,
    });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith(
        "Server check found 1 item that needs attention.",
      );
    });
    expect(
      screen.getByText(
        "The referenced image asset is not ready or is not available to your account.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("The server check reported 1 item."),
    ).toBeInTheDocument();
    expect(reviewPublish).toHaveBeenCalledTimes(1);
    const call = reviewPublish.mock.calls.at(0);
    expect(call).toBeDefined();
    expect(call?.at(0)).toMatchObject({ schemaVersion: 1 });
  });

  it("announces a passing server check and shows no issues", async () => {
    const user = userEvent.setup();
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockResolvedValue({ status: "ready" }),
    };
    const { announce } = renderPanel({ reviewPort });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith(
        "Server check passed. The draft is ready to hand to Publish.",
      );
    });
    expect(
      screen.getByText("The server confirmed this draft is ready to publish."),
    ).toBeInTheDocument();
  });

  it("reports an unavailable server check without losing local issues", async () => {
    const user = userEvent.setup();
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockResolvedValue({ status: "unavailable" }),
    };
    renderPanel({
      document: withBlocks([]),
      reviewPort,
    });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          "The server check is unavailable right now. Try again.",
        ),
      ).toBeInTheDocument();
    });
    // The local incomplete profile issue stays visible.
    expect(
      screen.getByText("1 item needs attention before publishing."),
    ).toBeInTheDocument();
  });

  it("clears stale server check verdicts when the document changes", async () => {
    const user = userEvent.setup();
    const reviewPublish = vi.fn().mockResolvedValue({
      status: "blocked",
      issues: [
        {
          kind: "asset",
          blockId: LINK_BLOCK_ID,
          field: "data.thumbnailAssetId",
        },
      ],
    });
    const reviewPort: PublishReviewPort = { reviewPublish };
    const initialDocument = withBlocks(
      [
        linkBlock({
          title: "Portfolio",
          destination: "https://ada.example",
          thumbnailAssetId: ASSET_ID,
        }),
      ],
      { displayName: "Ada" },
    );
    const { rerender } = render(
      <WebI18nProvider>
        <PublishReviewPanel
          document={initialDocument}
          pending={[]}
          conflict={false}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={vi.fn()}
        />
      </WebI18nProvider>,
    );
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText("The server check reported 1 item."),
      ).toBeInTheDocument();
    });

    const updatedDocument = withBlocks(
      [
        linkBlock({
          title: "Portfolio",
          destination: "https://ada.example",
        }),
      ],
      { displayName: "Ada" },
    );
    rerender(
      <WebI18nProvider>
        <PublishReviewPanel
          document={updatedDocument}
          pending={[]}
          conflict={false}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={vi.fn()}
        />
      </WebI18nProvider>,
    );
    await waitFor(() => {
      expect(
        screen.queryByText("The server check reported 1 item."),
      ).toBeNull();
    });
    expect(
      screen.getByText(
        "Ready to publish. Publish itself arrives with the paid plan.",
      ),
    ).toBeInTheDocument();
  });

  it("ignores an older in-flight server check response after an edit", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: {
      readonly status: "blocked";
      readonly issues: readonly PublishReviewIssue[];
    }) => void;
    const firstPromise = new Promise<{
      readonly status: "blocked";
      readonly issues: readonly PublishReviewIssue[];
    }>((resolve) => {
      resolveFirst = resolve;
    });
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockReturnValue(firstPromise),
    };
    const announce = vi.fn();
    const initialDocument = withBlocks([], { displayName: "Ada" });
    const { rerender } = render(
      <WebI18nProvider>
        <PublishReviewPanel
          document={initialDocument}
          pending={[]}
          conflict={false}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={announce}
        />
      </WebI18nProvider>,
    );
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    rerender(
      <WebI18nProvider>
        <PublishReviewPanel
          document={withBlocks([], { displayName: "Ada Byron" })}
          pending={[]}
          conflict={false}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={announce}
        />
      </WebI18nProvider>,
    );
    resolveFirst({
      status: "blocked",
      issues: [
        {
          kind: "asset",
          blockId: LINK_BLOCK_ID,
          field: "data.thumbnailAssetId",
        },
      ],
    });
    await Promise.resolve();
    expect(screen.queryByText("The server check reported 1 item.")).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it("links the details toggle button to the issue list via aria-controls", async () => {
    const user = userEvent.setup();
    renderPanel({
      document: withBlocks([]),
    });
    const toggle = screen.getByRole("button", {
      name: "Hide readiness details",
    });
    const controlledId = toggle.getAttribute("aria-controls");
    expect(controlledId).toBeTruthy();
    expect(screen.getByRole("list").id).toBe(controlledId);
    await user.click(toggle);
    expect(
      screen.getByRole("button", { name: "Show readiness details" }),
    ).not.toHaveAttribute("aria-controls");
  });

  it("omits aria-controls when there are no issues to list", () => {
    renderPanel();
    expect(
      screen.getByRole("button", { name: "Hide readiness details" }),
    ).not.toHaveAttribute("aria-controls");
  });

  it("does not announce ready when the server passes while pending input exists", async () => {
    const user = userEvent.setup();
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockResolvedValue({ status: "ready" }),
    };
    const { announce } = renderPanel({
      reviewPort,
      pending: [
        {
          blockId: LINK_BLOCK_ID,
          field: "data.title",
          value: "a".repeat(120),
          error: "Use at most 80 characters.",
        },
      ],
    });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith(
        "Server check passed, but saved invalid input still blocks publishing.",
      );
    });
    expect(
      screen.getByText(
        "The server check passed, but saved invalid input still blocks publishing.",
      ),
    ).toBeInTheDocument();
  });

  it("labels theme font delivery issues with their fields and reasons (T08.03)", () => {
    const FONT_ASSET_ID = "01950700-0000-7000-8000-0000000000f7";
    const starter = defaultPageTheme();
    renderPanel({
      document: {
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: { displayName: "Ada Lovelace" },
        blocks: [],
        theme: {
          ...starter,
          light: {
            ...starter.light,
            typography: {
              ...starter.light.typography,
              headingFont: "lora",
              bodyFontAssetId: FONT_ASSET_ID,
            },
          },
          dark: {
            ...starter.dark,
            typography: {
              ...starter.dark.typography,
              headingFont: "lora",
              bodyFontAssetId: FONT_ASSET_ID,
            },
          },
        },
      },
    });
    const list = screen.getByRole("list");
    const rows = within(list).getAllByRole("listitem");
    // A pending family on each variant plus an uploaded font on each variant.
    expect(rows).toHaveLength(4);
    expect(within(list).getAllByText("Heading font")).toHaveLength(2);
    expect(within(list).getAllByText("Body font")).toHaveLength(2);
    expect(
      within(list).getAllByText(
        "This font family's self-hosted files are not shipped yet, so publishing with it is blocked rather than substituting another font.",
      ),
    ).toHaveLength(2);
    expect(
      within(list).getAllByText(
        "Uploaded fonts can be used privately in the editor, but public pages cannot deliver them yet.",
      ),
    ).toHaveLength(2);
    expect(within(list).getAllByText("Page document")).toHaveLength(4);
  });

  it("recovers to unavailable when the review port rejects", async () => {
    const user = userEvent.setup();
    const reviewPort: PublishReviewPort = {
      reviewPublish: vi.fn().mockRejectedValue(new Error("network down")),
    };
    const { announce } = renderPanel({ reviewPort });
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith(
        "The server check could not run. Try again.",
      );
    });
    const button = screen.getByRole("button", {
      name: "Check with the server",
    });
    expect(button).not.toBeDisabled();
    expect(
      screen.queryByText(
        "Ready to publish. Publish itself arrives with the paid plan.",
      ),
    ).toBeNull();
  });

  it("clears prior server verdict text and ignores in-flight results when conflict turns true", async () => {
    const user = userEvent.setup();
    const reviewPublish = vi.fn().mockResolvedValue({ status: "ready" });
    const reviewPort: PublishReviewPort = { reviewPublish };
    const doc = withBlocks([], { displayName: "Ada" });
    const { rerender } = render(
      <WebI18nProvider>
        <PublishReviewPanel
          document={doc}
          pending={[]}
          conflict={false}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={vi.fn()}
        />
      </WebI18nProvider>,
    );
    await user.click(
      screen.getByRole("button", { name: "Check with the server" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          "The server confirmed this draft is ready to publish.",
        ),
      ).toBeInTheDocument();
    });
    rerender(
      <WebI18nProvider>
        <PublishReviewPanel
          document={doc}
          pending={[]}
          conflict={true}
          isOnline={true}
          reviewPort={reviewPort}
          onGoToField={vi.fn()}
          onAnnounce={vi.fn()}
        />
      </WebI18nProvider>,
    );
    await waitFor(() => {
      expect(
        screen.queryByText(
          "The server confirmed this draft is ready to publish.",
        ),
      ).toBeNull();
    });
    expect(
      screen.getByText(
        "Publishing is paused while the draft revision conflict is unresolved.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps the server check disabled while offline", () => {
    const reviewPublish = vi.fn();
    const reviewPort: PublishReviewPort = { reviewPublish };
    renderPanel({ isOnline: false, reviewPort });
    const button = screen.getByRole("button", {
      name: "Check with the server",
    });
    expect(button).toBeDisabled();
    expect(
      screen.getByText("Connect to the internet to check with the server."),
    ).toBeInTheDocument();
  });

  it("hides the server check when no review port is wired", () => {
    renderPanel();
    expect(
      screen.queryByRole("button", { name: "Check with the server" }),
    ).toBeNull();
  });
});
