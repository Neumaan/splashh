// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test - QR export controls (T07.07, Spec 7 confirmed design):
 *
 * 1. The page header downloads the profile QR for the current page; PNG is the
 *    default format at the configured 512 px preset, and every configured PNG
 *    size can be chosen.
 * 2. Choosing SVG hides the PNG size control and omits `sizePx` from the API
 *    call, letting the server apply its configured default.
 * 3. A web link's inspector offers its stable short-link QR with the same
 *    format/size options, while email/phone destinations never offer a link QR.
 * 4. A missing publish-time short link surfaces the localized publish-first
 *    guidance instead of a fabricated code or raw server prose.
 */
import {
  PAGE_DOCUMENT_SCHEMA_VERSION,
  type PageDocumentV1Draft,
  type QrExport,
} from "@saas/api-contract";
import { qr } from "@saas/config/qr";
import { AppError } from "@saas/errors";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditorWorkspace } from "../src/editor/editor-workspace";
import type {
  QrDownloadInput,
  QrDownloadPort,
  QrLinkDownloadInput,
} from "../src/editor/qr-download";
import type { WorkingCopyStorage } from "../src/editor/working-copy";
import type { WriterLockManager } from "../src/editor/writer-lock";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

const OWNER_ID = "01950000-0000-7000-8000-000000000010";
const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const BLOCK_ID = "01950000-0000-7000-8000-000000000030";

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

function linkDocument(destination: string): PageDocumentV1Draft {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Ada Lovelace" },
    blocks: [
      {
        id: BLOCK_ID,
        type: "link",
        placement: {},
        visibility: { hidden: false, pinned: false },
        data: { title: "Portfolio", destination },
      },
    ],
  };
}

function makeQrExport(overrides: Partial<QrExport> = {}): QrExport {
  const format = overrides.format ?? "png";
  return {
    url: "https://splashh.me/@ada?src=qr",
    format,
    sizePx: 512,
    widthPx: 512,
    heightPx: 512,
    contentType: format === "svg" ? "image/svg+xml" : "image/png",
    filename: `page-ada-qr.${format}`,
    byteLength: 3,
    dataBase64: Buffer.from([1, 2, 3]).toString("base64"),
    ...overrides,
  };
}

interface RenderOptions {
  readonly document?: PageDocumentV1Draft;
  readonly qrPort?: QrDownloadPort;
}

function renderWorkspace(options: RenderOptions = {}) {
  const port: QrDownloadPort = options.qrPort ?? {
    downloadProfileQr: vi.fn(() => Promise.resolve(makeQrExport())),
    downloadLinkQr: vi.fn(() =>
      Promise.resolve(
        makeQrExport({
          url: "https://splashh.me/l/ab12cd34?src=qr",
          filename: "link-ab12cd34-qr.png",
        }),
      ),
    ),
  };
  render(
    <WebI18nProvider>
      <DirtyWorkProvider>
        <MemoryRouter>
          <EditorWorkspace
            ownerId={OWNER_ID}
            pageId={PAGE_ID}
            pageTitle="Main links"
            pageSlug="ada"
            initialDocument={
              options.document ?? {
                schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
                profile: { displayName: "Ada Lovelace" },
                blocks: [],
              }
            }
            storage={memoryStorage()}
            lockManager={openLockManager()}
            timeZone="UTC"
            now="2026-07-15T12:00:00.000Z"
            qrPort={port}
          />
        </MemoryRouter>
      </DirtyWorkProvider>
    </WebI18nProvider>,
  );
  return { port };
}

const objectUrls = vi.hoisted(() => ({
  createObjectURL: vi.fn((_blob: Blob) => "blob:qr-export"),
  revokeObjectURL: vi.fn(),
}));

beforeEach(() => {
  objectUrls.createObjectURL.mockClear();
  objectUrls.revokeObjectURL.mockClear();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: objectUrls.createObjectURL,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: objectUrls.revokeObjectURL,
  });
});

describe("EditorWorkspace QR downloads (T07.07)", () => {
  it("downloads the page profile QR as the default 512 PNG and every configured size", async () => {
    const user = userEvent.setup();
    const downloadProfileQr = vi.fn<
      (input: QrDownloadInput) => Promise<QrExport>
    >(() => Promise.resolve(makeQrExport()));
    const { port } = renderWorkspace({
      qrPort: {
        downloadProfileQr,
        downloadLinkQr: vi.fn(() => Promise.resolve(makeQrExport())),
      },
    });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });

    await user.click(screen.getByRole("button", { name: "Download page QR" }));
    const dialog = screen.getByRole("dialog", {
      name: "Download page QR code",
    });
    expect(within(dialog).getByRole("button", { name: "PNG" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    for (const size of qr.pngSizesPx) {
      const label = size === 1024 ? "1,024 px" : `${String(size)} px`;
      expect(
        within(dialog).getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }
    expect(
      within(dialog).getByRole("button", { name: "512 px" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(within(dialog).getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(downloadProfileQr).toHaveBeenCalledWith({
        pageId: PAGE_ID,
        format: "png",
        sizePx: 512,
      });
    });
    await waitFor(() => {
      expect(within(dialog).getByRole("status")).toHaveTextContent(
        "QR code downloaded.",
      );
    });
    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.download).toBe("page-ada-qr.png");
    expect(clicked[0]?.href).toBe("blob:qr-export");
    expect(objectUrls.createObjectURL).toHaveBeenCalledTimes(1);
    const blob = objectUrls.createObjectURL.mock.calls[0]?.[0];
    expect(blob?.type).toBe("image/png");
    expect(objectUrls.revokeObjectURL).toHaveBeenCalledWith("blob:qr-export");
    expect(port.downloadLinkQr).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "256 px" }));
    await user.click(within(dialog).getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(downloadProfileQr).toHaveBeenLastCalledWith({
        pageId: PAGE_ID,
        format: "png",
        sizePx: 256,
      });
    });
  });

  it("downloads SVG without a size override", async () => {
    const user = userEvent.setup();
    const downloadProfileQr = vi.fn<
      (input: QrDownloadInput) => Promise<QrExport>
    >(() =>
      Promise.resolve(
        makeQrExport({
          format: "svg",
          contentType: "image/svg+xml",
          filename: "page-ada-qr.svg",
        }),
      ),
    );
    renderWorkspace({
      qrPort: {
        downloadProfileQr,
        downloadLinkQr: vi.fn(() => Promise.resolve(makeQrExport())),
      },
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await user.click(screen.getByRole("button", { name: "Download page QR" }));
    const dialog = screen.getByRole("dialog", {
      name: "Download page QR code",
    });
    await user.click(within(dialog).getByRole("button", { name: "SVG" }));
    expect(within(dialog).queryByRole("button", { name: "512 px" })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(downloadProfileQr).toHaveBeenCalledWith({
        pageId: PAGE_ID,
        format: "svg",
      });
    });
    const call = downloadProfileQr.mock.calls[0]?.[0];
    expect(call).toEqual({ pageId: PAGE_ID, format: "svg" });
    expect(call).not.toHaveProperty("sizePx");
  });

  it("offers a link QR for a web link and handles the publish-first error", async () => {
    const user = userEvent.setup();
    const downloadLinkQr = vi.fn<
      (input: QrLinkDownloadInput) => Promise<QrExport>
    >(() =>
      Promise.reject(
        new AppError(
          "NOT_FOUND",
          "Short link is unavailable until the page is published",
        ),
      ),
    );
    renderWorkspace({
      document: linkDocument("https://example.com/portfolio"),
      qrPort: {
        downloadProfileQr: vi.fn(() => Promise.resolve(makeQrExport())),
        downloadLinkQr,
      },
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await user.click(screen.getByRole("button", { name: "Download link QR" }));
    const dialog = screen.getByRole("dialog", {
      name: "Download link QR code",
    });
    await user.click(within(dialog).getByRole("button", { name: "Download" }));
    await waitFor(() => {
      expect(downloadLinkQr).toHaveBeenCalledWith({
        pageId: PAGE_ID,
        blockId: BLOCK_ID,
        format: "png",
        sizePx: 512,
      });
    });
    expect(
      await within(dialog).findByText(
        "Publish this page with the link enabled to get a QR code for its stable short address.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Publish this page with the link enabled to get a QR code for its stable short address.",
    );
    expect(
      within(dialog).queryByText(
        "We could not find what you were looking for.",
      ),
    ).toBeNull();
  });

  it("never offers a link QR for email or phone destinations", () => {
    for (const destination of [
      "mailto:hello@example.com",
      "tel:+15551234567",
    ]) {
      renderWorkspace({
        document: linkDocument(destination),
        qrPort: {
          downloadProfileQr: vi.fn(() => Promise.resolve(makeQrExport())),
          downloadLinkQr: vi.fn(() => Promise.resolve(makeQrExport())),
        },
      });
      expect(
        screen.queryByRole("button", { name: "Download link QR" }),
      ).toBeNull();
      expect(
        screen.getByText("Link QR codes are available for web links only."),
      ).toBeInTheDocument();
      cleanup();
    }
  });
});
