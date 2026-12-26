// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test - Link preview panel (T07.04):
 *
 * 1. Typing and pasting alone send zero preview requests; committing a valid
 *    eligible HTTPS destination with blur or Enter sends one automatic
 *    request, and an ineligible or contact destination sends none.
 * 2. Manual Refresh calls the same endpoint with the refresh mode.
 * 3. Fetched metadata stays a separate suggestion: manual title and visual
 *    values are preserved until the creator explicitly applies a suggestion,
 *    and late results for an edited-away URL are ignored.
 * 4. Failures and rate limits preserve editing, existing values and existing
 *    suggestions, and rate limits show when retry is available.
 * 5. Fetched title text never becomes dashboard HTML; only the API's
 *    asset-backed image URL is rendered as an image.
 */
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  type LinkPreviewInput,
  type LinkPreviewOutput,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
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
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { EditorWorkspace } from "../src/editor/editor-workspace";
import { LinkFields, type LinkFieldsProps } from "../src/editor/link-fields";
import type { LinkPreviewPort } from "../src/editor/link-preview";
import {
  mergePendingInput,
  readWorkingCopy,
  type PendingInputEntry,
  type WorkingCopyStorage,
} from "../src/editor/working-copy";
import type { WriterLockManager } from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const BLOCK_ID = "11111111-1111-4111-8111-111111111111";
const ASSET_ID = "22222222-2222-4222-8222-222222222222";
const SECOND_ASSET_ID = "33333333-3333-4333-8333-333333333333";
const OWNER_ID = "01950000-0000-7000-8000-000000000010";
const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const FIRST_URL = "https://example.com/article";
const SECOND_URL = "https://example.org/other";
const IMAGE_URL = "https://media.example.test/preview.png";
const SECOND_IMAGE_URL = "https://media.example.test/second.png";

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (error: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: ((value: T) => void) | undefined;
  let reject: ((error: unknown) => void) | undefined;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  if (resolve === undefined || reject === undefined) {
    throw new Error("Could not create deferred promise");
  }
  return { promise, resolve, reject };
}

function previewOutput(
  url: string,
  overrides: Partial<LinkPreviewOutput> = {},
): LinkPreviewOutput {
  return {
    url,
    status: "ready",
    title: "Suggested title",
    image: {
      assetId: ASSET_ID,
      url: IMAGE_URL,
      expiresAt: "2026-12-25T12:00:00.000Z",
    },
    ...overrides,
  };
}

function apiError(
  code: string,
  message: string,
  details: Record<string, unknown> = {},
  status = 429,
): unknown {
  return {
    code,
    status,
    data: {
      error: {
        code,
        message,
        details,
      },
    },
  };
}

interface HarnessProps {
  readonly initialData?: LinkFieldsProps["block"]["data"];
  readonly readOnly?: boolean;
  readonly previewPort: LinkPreviewPort;
  readonly onUpdateData?: LinkFieldsProps["onUpdateData"];
  readonly onClearPending?: LinkFieldsProps["onClearPending"];
}

function Harness({
  initialData,
  readOnly = false,
  previewPort,
  onUpdateData,
  onClearPending,
}: HarnessProps): ReactElement {
  const [data, setData] = useState<LinkFieldsProps["block"]["data"]>(
    initialData ?? {},
  );
  const [pending, setPending] = useState<readonly PendingInputEntry[]>([]);

  const handleUpdate: LinkFieldsProps["onUpdateData"] = (
    blockId,
    target,
    nextData,
  ) => {
    onUpdateData?.(blockId, target, nextData);
    setData(nextData);
  };
  const handleStage: LinkFieldsProps["onStagePending"] = (entry) => {
    setPending((previous) => mergePendingInput(previous, entry));
  };
  const handleClear: LinkFieldsProps["onClearPending"] = (blockId, field) => {
    onClearPending?.(blockId, field);
    setPending((previous) =>
      field === undefined
        ? previous.filter((entry) => entry.blockId !== blockId)
        : previous.filter(
            (entry) => entry.blockId !== blockId || entry.field !== field,
          ),
    );
  };

  return (
    <WebI18nProvider>
      <LinkFields
        block={{ id: BLOCK_ID, data }}
        pending={pending}
        readOnly={readOnly}
        previewPort={previewPort}
        onUpdateData={handleUpdate}
        onStagePending={handleStage}
        onClearPending={handleClear}
      />
    </WebI18nProvider>
  );
}

function renderHarness(props: HarnessProps) {
  render(<Harness {...props} />);
}

function previewPanel(): HTMLElement {
  return screen.getByRole("region", { name: "Link preview" });
}

describe("Link preview panel (T07.04)", () => {
  it("sends zero requests while typing or pasting and one on blur or Enter", async () => {
    const preview = vi.fn<
      (input: LinkPreviewInput) => Promise<LinkPreviewOutput>
    >(() => Promise.resolve(previewOutput(FIRST_URL)));
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: "" },
    });
    const input = screen.getByLabelText("Destination");
    let typed = "";
    for (const character of FIRST_URL) {
      typed += character;
      fireEvent.change(input, { target: { value: typed } });
    }
    expect(preview).not.toHaveBeenCalled();

    fireEvent.blur(input);
    await waitFor(() => {
      expect(preview).toHaveBeenCalledTimes(1);
    });
    expect(preview).toHaveBeenCalledWith({
      url: FIRST_URL,
      mode: "automatic",
    });

    // The same committed URL does not fetch again on a second commit event.
    fireEvent.keyDown(input, { key: "Enter" });
    expect(preview).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: SECOND_URL } });
    expect(preview).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(preview).toHaveBeenCalledTimes(2);
    });
    expect(preview).toHaveBeenLastCalledWith({
      url: SECOND_URL,
      mode: "automatic",
    });
  });

  it("sends no request for pasted values or ineligible destinations", () => {
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>();
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: "" },
    });
    const input = screen.getByLabelText("Destination");
    for (const value of [
      "http://example.com",
      "mailto:hello@example.com",
      "tel:+15551234567",
      "https://user:password@example.com",
      "https://example.com:8443/path",
    ]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
      fireEvent.keyDown(input, { key: "Enter" });
    }
    expect(preview).not.toHaveBeenCalled();
    expect(
      within(previewPanel()).getByText(
        "Enter a valid HTTPS link to fetch preview details.",
      ),
    ).toBeInTheDocument();
  });

  it("uses the same endpoint with refresh mode from the manual action", async () => {
    const user = userEvent.setup();
    const preview = vi.fn<
      (input: LinkPreviewInput) => Promise<LinkPreviewOutput>
    >(() => Promise.resolve(previewOutput(FIRST_URL)));
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: FIRST_URL },
    });
    await user.click(
      within(previewPanel()).getByRole("button", { name: "Refresh preview" }),
    );
    await waitFor(() => {
      expect(preview).toHaveBeenCalledWith({
        url: FIRST_URL,
        mode: "refresh",
      });
    });
  });

  it("keeps fetched suggestions separate from manual titles and visuals", async () => {
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>(() =>
      Promise.resolve(previewOutput(FIRST_URL, { title: "Fetched title" })),
    );
    const onUpdateData = vi.fn();
    renderHarness({
      previewPort: { preview },
      initialData: {
        title: "Manual title",
        destination: FIRST_URL,
        icon: "globe",
      },
      onUpdateData,
    });
    fireEvent.blur(screen.getByLabelText("Destination"));
    expect(
      await within(previewPanel()).findByText("Suggested title: Fetched title"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Manual title");
    expect(
      within(previewPanel()).getByRole("img", {
        name: "Suggested preview image",
      }),
    ).toHaveAttribute("src", IMAGE_URL);
    expect(screen.getByRole("status")).toHaveTextContent("Selected visual");
    expect(screen.getByText("Globe icon")).toBeInTheDocument();
    expect(onUpdateData).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.click(
      within(previewPanel()).getByRole("button", { name: "Use title" }),
    );
    expect(screen.getByLabelText("Title")).toHaveValue("Fetched title");

    await user.click(
      within(previewPanel()).getByRole("button", { name: "Use image" }),
    );
    expect(screen.getByLabelText("Thumbnail asset ID")).toHaveValue(ASSET_ID);
    expect(screen.getByRole("status")).toHaveTextContent(/Selected visual/);
    expect(screen.getByRole("status")).toHaveTextContent(
      `Thumbnail ${ASSET_ID}`,
    );
  });

  it("preserves a manual title edited while a preview request is pending", async () => {
    const pending = deferred<LinkPreviewOutput>();
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>(
      () => pending.promise,
    );
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Original title", destination: FIRST_URL },
    });
    fireEvent.blur(screen.getByLabelText("Destination"));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Typed while loading" },
    });
    await act(async () => {
      pending.resolve(
        previewOutput(FIRST_URL, { title: "Late fetched title" }),
      );
      await pending.promise;
    });
    expect(
      within(previewPanel()).getByText("Suggested title: Late fetched title"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Typed while loading");
  });

  it("ignores late results for an edited-away URL", async () => {
    const pendingFirst = deferred<LinkPreviewOutput>();
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>(
      () => pendingFirst.promise,
    );
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: FIRST_URL },
    });
    const input = screen.getByLabelText("Destination");
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: SECOND_URL } });
    await act(async () => {
      pendingFirst.resolve(
        previewOutput(FIRST_URL, { title: "Stale fetched title" }),
      );
      await pendingFirst.promise;
    });
    expect(
      within(previewPanel()).queryByText(/Stale fetched title/),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Portfolio");
  });

  it("keeps a newer URL's suggestion when an older request resolves last", async () => {
    const pendingFirst = deferred<LinkPreviewOutput>();
    const pendingSecond = deferred<LinkPreviewOutput>();
    const preview = vi
      .fn<() => Promise<LinkPreviewOutput>>()
      .mockImplementationOnce(() => pendingFirst.promise)
      .mockImplementationOnce(() => pendingSecond.promise);
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: FIRST_URL },
    });
    const input = screen.getByLabelText("Destination");
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: SECOND_URL } });
    fireEvent.blur(input);
    await act(async () => {
      pendingSecond.resolve(
        previewOutput(SECOND_URL, {
          title: "Second title",
          image: {
            assetId: SECOND_ASSET_ID,
            url: SECOND_IMAGE_URL,
            expiresAt: "2026-12-25T12:00:00.000Z",
          },
        }),
      );
      await pendingSecond.promise;
    });
    expect(
      within(previewPanel()).getByText("Suggested title: Second title"),
    ).toBeInTheDocument();
    await act(async () => {
      pendingFirst.resolve(
        previewOutput(FIRST_URL, { title: "Stale first title" }),
      );
      await pendingFirst.promise;
    });
    expect(
      within(previewPanel()).getByText("Suggested title: Second title"),
    ).toBeInTheDocument();
    expect(
      within(previewPanel()).queryByText(/Stale first title/),
    ).not.toBeInTheDocument();
  });

  it("preserves manual title, visual and existing suggestion on refresh failure", async () => {
    const user = userEvent.setup();
    const preview = vi
      .fn<() => Promise<LinkPreviewOutput>>()
      .mockResolvedValueOnce(
        previewOutput(FIRST_URL, { title: "Existing suggestion" }),
      )
      .mockRejectedValueOnce(
        apiError("UPSTREAM_UNAVAILABLE", "Upstream down", {}, 503),
      );
    renderHarness({
      previewPort: { preview },
      initialData: {
        title: "Manual title",
        destination: FIRST_URL,
        icon: "globe",
      },
    });
    fireEvent.blur(screen.getByLabelText("Destination"));
    expect(
      await within(previewPanel()).findByText(
        "Suggested title: Existing suggestion",
      ),
    ).toBeInTheDocument();
    await user.click(
      within(previewPanel()).getByRole("button", { name: "Refresh preview" }),
    );
    expect(
      await within(previewPanel()).findByText(
        "A supporting service is temporarily unavailable. Please try again shortly.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Manual title");
    expect(screen.getByText("Globe icon")).toBeInTheDocument();
    expect(
      within(previewPanel()).getByText("Suggested title: Existing suggestion"),
    ).toBeInTheDocument();
  });

  it("shows retry availability at limits and keeps editing usable", async () => {
    const preview = vi
      .fn<() => Promise<LinkPreviewOutput>>()
      .mockRejectedValue(
        apiError("RATE_LIMITED", "Too fast", { retryAfter: 42 }),
      );
    const onUpdateData = vi.fn();
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Portfolio", destination: FIRST_URL },
      onUpdateData,
    });
    fireEvent.blur(screen.getByLabelText("Destination"));
    expect(
      await within(previewPanel()).findByText(
        "Too many requests. Please try again in 42 seconds.",
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Still editable" },
    });
    expect(onUpdateData).toHaveBeenLastCalledWith(
      BLOCK_ID,
      `${BLOCK_ID}:title`,
      expect.objectContaining({ title: "Still editable" }),
    );
  });

  it("shows a graceful unavailable state without changing manual fields", async () => {
    const preview = vi
      .fn<() => Promise<LinkPreviewOutput>>()
      .mockResolvedValue({
        url: FIRST_URL,
        status: "unavailable",
        title: null,
        image: null,
      });
    renderHarness({
      previewPort: { preview },
      initialData: { title: "Manual", destination: FIRST_URL },
    });
    fireEvent.blur(screen.getByLabelText("Destination"));
    expect(
      await within(previewPanel()).findByText(
        "No preview details found. Keep editing manually.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Manual");
  });

  it("never renders fetched title markup as dashboard HTML", async () => {
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>().mockResolvedValue(
      previewOutput(FIRST_URL, {
        title: '<img src="https://evil.example.test/x.png" onerror="alert(1)">',
      }),
    );
    const { container } = render(
      <Harness
        previewPort={{ preview }}
        initialData={{ title: "Manual", destination: FIRST_URL }}
      />,
    );
    fireEvent.blur(screen.getByLabelText("Destination"));
    expect(
      await within(previewPanel()).findByText(/Suggested title:/),
    ).toBeInTheDocument();
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAttribute("src", IMAGE_URL);
    expect(container.querySelector('[onerror="alert(1)"]')).toBeNull();
  });

  it("disables preview controls in read-only mode", () => {
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>();
    renderHarness({
      previewPort: { preview },
      readOnly: true,
      initialData: { title: "Portfolio", destination: FIRST_URL },
    });
    expect(
      within(previewPanel()).getByRole("button", { name: "Refresh preview" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Destination")).toBeDisabled();
  });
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

function workspaceDocument(): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks: [
      {
        id: BLOCK_ID,
        type: "link",
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: { title: "Manual title", destination: FIRST_URL },
      },
    ],
  };
}

function renderWorkspace(
  previewPort: LinkPreviewPort,
  storage: WorkingCopyStorage,
): void {
  render(
    <WebI18nProvider>
      <DirtyWorkProvider>
        <MemoryRouter>
          <EditorWorkspace
            ownerId={OWNER_ID}
            pageId={PAGE_ID}
            pageTitle="Main links"
            pageSlug="ada"
            initialDocument={workspaceDocument()}
            storage={storage}
            lockManager={openLockManager()}
            timeZone="UTC"
            now="2026-12-15T12:00:00.000Z"
            linkPreviewPort={previewPort}
          />
        </MemoryRouter>
      </DirtyWorkProvider>
    </WebI18nProvider>,
  );
}

describe("EditorWorkspace link preview integration (T07.04)", () => {
  it("wires the custom Link inspector to the preview port without blocking local saving", async () => {
    const storage = memoryStorage();
    const user = userEvent.setup();
    const preview = vi.fn<() => Promise<LinkPreviewOutput>>(() =>
      Promise.resolve(previewOutput(SECOND_URL, { title: "Fetched via RPC" })),
    );
    renderWorkspace({ preview }, storage);
    const destination = await screen.findByLabelText("Destination URL");
    expect(
      screen.getByRole("region", { name: "Link preview" }),
    ).toBeInTheDocument();

    fireEvent.change(destination, { target: { value: SECOND_URL } });
    expect(preview).not.toHaveBeenCalled();
    fireEvent.blur(destination);
    await waitFor(() => {
      expect(preview).toHaveBeenCalledWith({
        url: SECOND_URL,
        mode: "automatic",
      });
    });

    const panel = screen.getByRole("region", { name: "Link preview" });
    expect(
      await within(panel).findByText("Suggested title: Fetched via RPC"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Manual title");

    await user.click(within(panel).getByRole("button", { name: "Use title" }));
    await waitFor(() => {
      const read = readWorkingCopy(
        storage,
        { ownerId: OWNER_ID, pageId: PAGE_ID },
        (value): value is PageDocumentV1Draft =>
          pageDocumentV1DraftSchema.safeParse(value).success,
      );
      expect(read.status).toBe("present");
      if (read.status === "present") {
        expect(read.entry.document.blocks?.[0]).toMatchObject({
          data: {
            title: "Fetched via RPC",
            destination: SECOND_URL,
          },
        });
      }
    });
  });
});
