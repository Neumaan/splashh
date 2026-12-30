// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Media library screen (T06.11, D228, D234, D238, D239):
 *
 * 1. Renders quota usage summary (bytes and asset count), search input capped
 *    at `limits.media.searchMaxChars`, filter buttons (`All`, `Images`,
 *    `Unused`), and media tiles with thumbnails, processing/ready/failed and
 *    usage chips.
 * 2. Shows the empty state when there are no assets, and filter empty state
 *    when a search or filter returns no matches.
 * 3. Sends filter and search changes to `media/list` and loads subsequent
 *    batches through the cursor "Load more" button.
 * 4. Uploads a selected file through initUpload -> signed PUT -> confirmUpload.
 * 5. Opens asset details with dimensions, suggested alt text, usage counts,
 *    placements, holds and WebP variants, and disables deletion while any
 *    reference or hold exists.
 * 6. Replaces only selected draft placements with another ready asset.
 * 7. Allows deleting an unused, unheld asset only after typing the confirm
 *    phrase in the typed confirmation dialog.
 * 8. Releases an explicit abandoned hold from the detail panel only after
 *    typing the asset filename.
 * 9. Shows a persisted failure reason with recovery guidance.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type {
  MediaAsset,
  MediaAssetDetail,
  MediaUsage,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { WebI18nProvider } from "../src/lib/i18n";
import { createAppQueryClient } from "../src/lib/query-keys";
import { MediaPage } from "../src/pages/media";

const RPC = routes.api.rpc();
const LIST_PATH = `${RPC}/media/list`;
const GET_PATH = `${RPC}/media/get`;
const PREVIEW_PATH = `${RPC}/media/previewAccess`;
const REPLACE_PATH = `${RPC}/media/replacePlacements`;
const DELETE_PATH = `${RPC}/media/delete`;
const INIT_UPLOAD_PATH = `${RPC}/media/initUpload`;
const CONFIRM_UPLOAD_PATH = `${RPC}/media/confirmUpload`;
const HOLD_RELEASE_PATH = `${RPC}/media/holds/release`;
const UPLOAD_URL = "https://upload.test/signed-put";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface RecordedRequest {
  readonly path: string;
  readonly url: string;
  readonly method: string;
  readonly body: Record<string, unknown>;
}

type EndpointHandler = (
  body: Record<string, unknown>,
  request: RecordedRequest,
) => Response | Promise<Response>;

function toRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value));
}

function parseBody(rawText: string): Record<string, unknown> {
  if (rawText.length === 0) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (parsed === null || typeof parsed !== "object") {
      return {};
    }
    if (
      "json" in parsed &&
      parsed.json !== null &&
      typeof parsed.json === "object"
    ) {
      return toRecord(parsed.json);
    }
    return toRecord(parsed);
  } catch {
    return {};
  }
}

async function requestRawText(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<string> {
  if (input instanceof Request) {
    return input.clone().text();
  }
  return typeof init?.body === "string" ? init.body : "";
}

async function readRequest(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<RecordedRequest> {
  const rawUrl = input instanceof Request ? input.url : String(input);
  const url = new URL(rawUrl);
  const method =
    init?.method ?? (input instanceof Request ? input.method : "GET");
  const isFormData = init?.body instanceof FormData;
  const rawText = isFormData ? "" : await requestRawText(input, init);
  return { path: url.pathname, url: rawUrl, method, body: parseBody(rawText) };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify({ json: body }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function installApi(
  handlers: Record<string, EndpointHandler>,
): RecordedRequest[] {
  const calls: RecordedRequest[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = await readRequest(input, init);
    calls.push(request);
    if (request.url === UPLOAD_URL) {
      return new Response(null, { status: 200 });
    }
    const handler = handlers[request.path];
    if (handler !== undefined) {
      return await handler(request.body, request);
    }
    return new Response("not found", { status: 404 });
  });
  return calls;
}

function buildUsage(overrides: Partial<MediaUsage> = {}): MediaUsage {
  return {
    usedBytes: 2_048_000,
    budgetBytes: 500 * 1024 * 1024,
    assetCount: 2,
    assetCeiling: 1_000,
    ...overrides,
  };
}

function buildAsset(overrides: Partial<MediaAsset> = {}): MediaAsset {
  return {
    id: "01950000-0000-7000-8000-000000000010",
    filename: "hero-banner.png",
    kind: "image",
    status: "ready",
    contentType: "image/png",
    byteLength: 102_400,
    width: 1200,
    height: 600,
    sanitizedByteLength: null,
    failureReason: null,
    suggestedAlt: "hero banner",
    createdAt: "2026-12-10T10:00:00.000Z",
    readyAt: "2026-12-10T10:00:05.000Z",
    usage: { draftCount: 0, liveCount: 0, holdCount: 0 },
    ...overrides,
  };
}

function buildDetail(
  overrides: Partial<MediaAssetDetail> = {},
): MediaAssetDetail {
  return {
    ...buildAsset(),
    placements: [],
    holds: [],
    variants: [
      { width: 320, height: 160, byteLength: 8_000, format: "webp" },
      { width: 640, height: 320, byteLength: 16_000, format: "webp" },
    ],
    ...overrides,
  };
}

function renderMedia() {
  const client = createAppQueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0, staleTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <WebI18nProvider>
        <MediaPage />
      </WebI18nProvider>
    </QueryClientProvider>,
  );
}

describe("MediaPage", () => {
  it("renders quota summary, search cap, filters and asset rows", async () => {
    const asset = buildAsset({
      status: "processing",
      readyAt: null,
      usage: { draftCount: 1, liveCount: 0, holdCount: 0 },
    });
    installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [asset],
          nextCursor: null,
          usage: buildUsage({ assetCount: 1 }),
        }),
    });

    renderMedia();

    expect(await screen.findByText("hero-banner.png")).toBeInTheDocument();
    expect(screen.getByText("Storage usage")).toBeInTheDocument();
    expect(screen.getByText("1 of 1,000 assets")).toBeInTheDocument();
    expect(screen.getByText("Processing")).toBeInTheDocument();
    expect(screen.getByText("In use")).toBeInTheDocument();

    const search = screen.getByLabelText("Search media by filename");
    expect(search).toHaveAttribute(
      "maxLength",
      String(limits.media.searchMaxChars),
    );
  });

  it("shows empty state when the library has no assets", async () => {
    installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [],
          nextCursor: null,
          usage: buildUsage({ usedBytes: 0, assetCount: 0 }),
        }),
    });

    renderMedia();

    expect(await screen.findByText("No media yet")).toBeInTheDocument();
  });

  it("passes filter and pagination cursor to media/list", async () => {
    const firstAsset = buildAsset({
      id: "01950000-0000-7000-8000-000000000011",
      filename: "first.png",
    });
    const secondAsset = buildAsset({
      id: "01950000-0000-7000-8000-000000000012",
      filename: "second.png",
    });
    const calls = installApi({
      [LIST_PATH]: (body) => {
        if (body["cursor"] === "next-page") {
          return jsonResponse({
            assets: [secondAsset],
            nextCursor: null,
            usage: buildUsage(),
          });
        }
        return jsonResponse({
          assets: [firstAsset],
          nextCursor: "next-page",
          usage: buildUsage(),
        });
      },
    });

    const user = userEvent.setup();
    renderMedia();

    expect(await screen.findByText("first.png")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("second.png")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Unused" }));
    await waitFor(() => {
      expect(
        calls.some(
          (call) => call.path === LIST_PATH && call.body["filter"] === "unused",
        ),
      ).toBe(true);
    });

    const search = screen.getByLabelText("Search media by filename");
    await user.type(search, "hero");
    await waitFor(() => {
      expect(
        calls.some(
          (call) => call.path === LIST_PATH && call.body["search"] === "hero",
        ),
      ).toBe(true);
    });
  });

  it("uploads a file through initUpload, signed PUT and confirmUpload", async () => {
    const uploaded = buildAsset({
      id: "01950000-0000-7000-8000-000000000020",
      filename: "new-photo.png",
    });
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [],
          nextCursor: null,
          usage: buildUsage({ usedBytes: 0, assetCount: 0 }),
        }),
      [INIT_UPLOAD_PATH]: () =>
        jsonResponse({
          assetId: uploaded.id,
          uploadKey: `media/owner/${uploaded.id}/upload`,
          uploadUrl: UPLOAD_URL,
          uploadHeaders: { "content-type": "image/png" },
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
      [CONFIRM_UPLOAD_PATH]: () => jsonResponse(uploaded),
      [GET_PATH]: () => jsonResponse(buildDetail(uploaded)),
      [PREVIEW_PATH]: () =>
        jsonResponse({
          url: "https://preview.test/new.webp",
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
    });

    const user = userEvent.setup();
    renderMedia();

    await screen.findByText("No media yet");
    const input = screen.getByLabelText("Choose an image to upload");
    const file = new File([new Uint8Array([1, 2, 3, 4])], "new-photo.png", {
      type: "image/png",
    });
    await user.upload(input, file);

    await waitFor(() => {
      expect(calls.some((call) => call.path === INIT_UPLOAD_PATH)).toBe(true);
    });
    expect(calls.some((call) => call.url === UPLOAD_URL)).toBe(true);
    expect(calls.some((call) => call.path === CONFIRM_UPLOAD_PATH)).toBe(true);
    expect(
      await screen.findByText("Image uploaded and ready."),
    ).toBeInTheDocument();
  });

  it("keeps the font picker disabled until the licence is acknowledged (T08.03)", async () => {
    installApi({
      [LIST_PATH]: () =>
        jsonResponse({ assets: [], nextCursor: null, usage: buildUsage() }),
    });
    const user = userEvent.setup();
    renderMedia();
    await screen.findByText("No media yet");

    const fontInput = screen.getByLabelText("Choose a WOFF2 file");
    expect(fontInput).toBeDisabled();
    await user.click(
      screen.getByRole("checkbox", {
        name: "I hold the rights to use this font file.",
      }),
    );
    expect(fontInput).toBeEnabled();
  });

  it("uploads a font with the font reservation kind and acknowledgement (T08.03)", async () => {
    const uploaded = buildAsset({
      id: "01950000-0000-7000-8000-000000000030",
      filename: "grotesk-book.woff2",
      kind: "font",
      contentType: "font/woff2",
      byteLength: 512,
      width: null,
      height: null,
      sanitizedByteLength: 512,
    });
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [],
          nextCursor: null,
          usage: buildUsage({ usedBytes: 0, assetCount: 0 }),
        }),
      [INIT_UPLOAD_PATH]: () =>
        jsonResponse({
          assetId: uploaded.id,
          uploadKey: `media/owner/${uploaded.id}/upload`,
          uploadUrl: UPLOAD_URL,
          uploadHeaders: { "content-type": "font/woff2" },
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
      [CONFIRM_UPLOAD_PATH]: () => jsonResponse(uploaded),
      [GET_PATH]: () => jsonResponse(buildDetail(uploaded)),
    });

    const user = userEvent.setup();
    renderMedia();
    await screen.findByText("No media yet");
    await user.click(
      screen.getByRole("checkbox", {
        name: "I hold the rights to use this font file.",
      }),
    );
    const file = new File(
      [new Uint8Array([1, 2, 3, 4])],
      "grotesk-book.woff2",
      {
        type: "font/woff2",
      },
    );
    await user.upload(screen.getByLabelText("Choose a WOFF2 file"), file);

    await waitFor(() => {
      expect(calls.some((call) => call.path === INIT_UPLOAD_PATH)).toBe(true);
    });
    const reservation = calls.find(
      (call) => call.path === INIT_UPLOAD_PATH,
    )?.body;
    expect(reservation?.["kind"]).toBe("font");
    expect(reservation?.["contentType"]).toBe("font/woff2");
    expect(reservation?.["filename"]).toBe("grotesk-book.woff2");
    expect(reservation?.["licenceAcknowledged"]).toBe(true);
    expect(calls.some((call) => call.url === UPLOAD_URL)).toBe(true);
    expect(calls.some((call) => call.path === CONFIRM_UPLOAD_PATH)).toBe(true);
    expect(
      await screen.findByText("Font uploaded and ready."),
    ).toBeInTheDocument();
  });

  it("renders a font asset as a chip, never as an image (T08.03)", async () => {
    const fontAsset = buildAsset({
      id: "01950000-0000-7000-8000-000000000031",
      filename: "grotesk-book.woff2",
      kind: "font",
      contentType: "font/woff2",
      byteLength: 512,
      width: null,
      height: null,
      sanitizedByteLength: 512,
    });
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [fontAsset],
          nextCursor: null,
          usage: buildUsage(),
        }),
    });

    renderMedia();
    // The filename appears in the tile header and inside the font chip.
    expect(
      (await screen.findAllByText("grotesk-book.woff2")).length,
    ).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText("Font")).toBeInTheDocument();
    // A font tile never resolves an image preview URL or renders an <img>.
    expect(calls.some((call) => call.path === PREVIEW_PATH)).toBe(false);
    expect(document.querySelector("img")).toBeNull();
  });

  it("sends the fonts filter to media/list (T08.03)", async () => {
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({ assets: [], nextCursor: null, usage: buildUsage() }),
    });
    const user = userEvent.setup();
    renderMedia();
    await screen.findByText("No media yet");
    await user.click(screen.getByRole("button", { name: "Fonts" }));
    await waitFor(() => {
      expect(
        calls.some(
          (call) => call.path === LIST_PATH && call.body["filter"] === "fonts",
        ),
      ).toBe(true);
    });
  });

  it("opens asset details and blocks deletion while referenced", async () => {
    const referenced = buildAsset({
      usage: { draftCount: 1, liveCount: 1, holdCount: 1 },
    });
    const detail = buildDetail({
      ...referenced,
      placements: [
        {
          pageId: "01950000-0000-7000-8000-000000000099",
          blockId: "01950000-0000-7000-8000-000000000088",
          kind: "draft",
        },
      ],
      holds: [
        {
          id: "01950000-0000-7000-8000-000000000077",
          assetId: referenced.id,
          scopeKind: "working_copy",
          scopeId: "draft-1",
          acquiredAt: "2026-12-10T10:00:00.000Z",
        },
      ],
    });
    installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [referenced],
          nextCursor: null,
          usage: buildUsage(),
        }),
      [GET_PATH]: () => jsonResponse(detail),
      [PREVIEW_PATH]: () =>
        jsonResponse({
          url: "https://preview.test/hero.webp",
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
    });

    const user = userEvent.setup();
    renderMedia();

    await user.click(
      await screen.findByRole("button", { name: "Select hero-banner.png" }),
    );
    expect(await screen.findByText("hero banner")).toBeInTheDocument();
    expect(screen.getByText("Draft placements: 1")).toBeInTheDocument();
    expect(screen.getByText("Live placements: 1")).toBeInTheDocument();
    expect(screen.getByText("Working-copy holds: 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete image" })).toBeDisabled();
  });

  it("replaces only selected draft placements with a ready asset", async () => {
    const source = buildAsset({
      id: "01950000-0000-7000-8000-000000000010",
      filename: "hero-banner.png",
      usage: { draftCount: 2, liveCount: 0, holdCount: 0 },
    });
    const replacement = buildAsset({
      id: "01950000-0000-7000-8000-000000000011",
      filename: "alternate.png",
      suggestedAlt: "alternate",
    });
    const detail = buildDetail({
      ...source,
      placements: [
        {
          pageId: "01950000-0000-7000-8000-000000000099",
          blockId: "01950000-0000-7000-8000-000000000088",
          kind: "draft",
        },
        {
          pageId: "01950000-0000-7000-8000-000000000098",
          blockId: "01950000-0000-7000-8000-000000000087",
          kind: "draft",
        },
      ],
    });
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [source, replacement],
          nextCursor: null,
          usage: buildUsage(),
        }),
      [GET_PATH]: (body) =>
        body["assetId"] === source.id
          ? jsonResponse(detail)
          : jsonResponse(buildDetail(replacement)),
      [PREVIEW_PATH]: () =>
        jsonResponse({
          url: "https://preview.test/hero.webp",
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
      [REPLACE_PATH]: () =>
        jsonResponse({
          replaced: 1,
          asset: {
            ...replacement,
            usage: { draftCount: 1, liveCount: 0, holdCount: 0 },
          },
        }),
    });

    const user = userEvent.setup();
    renderMedia();

    await user.click(
      await screen.findByRole("button", { name: "Select hero-banner.png" }),
    );
    // Scoped by the placement labels: the upload card now also carries the
    // font licence checkbox (T08.03), which is not a placement selector.
    const checkboxes = await screen.findAllByRole("checkbox", {
      name: /placement on page/,
    });
    expect(checkboxes).toHaveLength(2);
    const firstPlacement = checkboxes[0];
    if (firstPlacement === undefined) {
      throw new Error("Expected a draft placement checkbox");
    }
    await user.click(firstPlacement);
    await user.selectOptions(
      screen.getByLabelText("Replacement image"),
      replacement.id,
    );
    await user.click(
      screen.getByRole("button", { name: "Replace draft placements" }),
    );

    await waitFor(() => {
      expect(calls.some((call) => call.path === REPLACE_PATH)).toBe(true);
    });
    const replaceCall = calls.find((call) => call.path === REPLACE_PATH);
    expect(replaceCall?.body).toStrictEqual({
      fromAssetId: source.id,
      toAssetId: replacement.id,
      placements: [
        {
          pageId: "01950000-0000-7000-8000-000000000099",
          blockId: "01950000-0000-7000-8000-000000000088",
        },
      ],
    });
    expect(
      await screen.findByText("Draft placements replaced."),
    ).toBeInTheDocument();
  });

  it("releases an abandoned hold from the detail panel", async () => {
    const held = buildAsset({
      usage: { draftCount: 0, liveCount: 0, holdCount: 1 },
    });
    const holdId = "01950000-0000-7000-8000-000000000077";
    const detail = buildDetail({
      ...held,
      holds: [
        {
          id: holdId,
          assetId: held.id,
          scopeKind: "working_copy",
          scopeId: "draft-1",
          acquiredAt: "2026-12-10T10:00:00.000Z",
        },
      ],
    });
    let released = false;
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [held],
          nextCursor: null,
          usage: buildUsage(),
        }),
      [GET_PATH]: () =>
        jsonResponse(
          released
            ? {
                ...detail,
                usage: { draftCount: 0, liveCount: 0, holdCount: 0 },
                holds: [],
              }
            : detail,
        ),
      [PREVIEW_PATH]: () =>
        jsonResponse({
          url: "https://preview.test/hero.webp",
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
      [HOLD_RELEASE_PATH]: () => {
        released = true;
        return jsonResponse({ released: true });
      },
    });

    const user = userEvent.setup();
    renderMedia();

    await user.click(
      await screen.findByRole("button", { name: "Select hero-banner.png" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Release hold" }),
    );
    const confirmButton = screen.getByRole("button", { name: "Abandon hold" });
    expect(confirmButton).toBeDisabled();
    const confirmInput = screen.getByRole("textbox");
    await user.type(confirmInput, held.filename);
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);

    await waitFor(() => {
      expect(calls.some((call) => call.path === HOLD_RELEASE_PATH)).toBe(true);
    });
    const releaseCall = calls.find((call) => call.path === HOLD_RELEASE_PATH);
    expect(releaseCall?.body).toStrictEqual({
      holdId,
      mode: "discarded",
      confirmFilename: held.filename,
    });
  });

  it("shows the persisted failure reason with recovery guidance", async () => {
    const failed = buildAsset({
      status: "failed",
      readyAt: null,
      failureReason: "Image contains animated frames",
    });
    installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [failed],
          nextCursor: null,
          usage: buildUsage(),
        }),
      [GET_PATH]: () => jsonResponse(buildDetail(failed)),
    });

    const user = userEvent.setup();
    renderMedia();

    await user.click(
      await screen.findByRole("button", { name: "Select hero-banner.png" }),
    );
    expect(
      (await screen.findAllByText("Image contains animated frames")).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText("Upload a different still image to use in your pages."),
    ).toBeInTheDocument();
  });

  it("deletes an unused asset after typing the DELETE confirmation phrase", async () => {
    const unused = buildAsset();
    const calls = installApi({
      [LIST_PATH]: () =>
        jsonResponse({
          assets: [unused],
          nextCursor: null,
          usage: buildUsage(),
        }),
      [GET_PATH]: () => jsonResponse(buildDetail()),
      [PREVIEW_PATH]: () =>
        jsonResponse({
          url: "https://preview.test/hero.webp",
          expiresAt: "2026-12-10T10:05:00.000Z",
        }),
      [DELETE_PATH]: () => jsonResponse({ deleted: true }),
    });

    const user = userEvent.setup();
    renderMedia();

    await user.click(
      await screen.findByRole("button", { name: "Select hero-banner.png" }),
    );
    const deleteButton = await screen.findByRole("button", {
      name: "Delete image",
    });
    expect(deleteButton).toBeEnabled();
    await user.click(deleteButton);

    const confirmButton = screen.getByRole("button", {
      name: "Delete image permanently",
    });
    expect(confirmButton).toBeDisabled();

    const confirmInput = screen.getByRole("textbox");
    await user.type(confirmInput, "DELETE");
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);

    await waitFor(() => {
      expect(calls.filter((call) => call.path === DELETE_PATH)).toHaveLength(1);
    });
    expect(await screen.findByText("Image deleted.")).toBeInTheDocument();
  });
});
