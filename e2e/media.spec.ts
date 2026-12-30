import { createServer, type Server } from "node:http";

import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { expect, test, type Locator, type Page } from "@playwright/test";

import enCatalog from "../apps/web/src/messages/en.json" with { type: "json" };
import mediaCatalog from "../apps/web/src/messages/media.json" with { type: "json" };
import {
  MEDIA_FIXTURES,
  type MediaFixtureName,
} from "./support/media-fixtures";
import {
  createMediaHarnessState,
  installMediaApiRoutes,
  seedMediaAsset,
  type MediaHarnessState,
} from "./support/media-harness";
import {
  buildCompletedSession,
  installWebApiRoutes,
  startWebDistServer,
  stopWebDistServer,
} from "./support/web-harness";

const mediaCopy = mediaCatalog.media;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const LOOPBACK = "127.0.0.1";
const CACHE_CONTROL_LIVE = "public, max-age=0, must-revalidate";
const CACHE_CONTROL_NO_STORE = "no-store";
const MIB = limits.budgets.kibBytes * limits.budgets.kibBytes;
const STANDARD_WIDTH = 64;
const STANDARD_HEIGHT = 48;
const GPS_WIDTH = 120;
const GPS_HEIGHT = 80;
const VARIANT_BYTES = 120;
const STANDARD_SUGGESTED_ALT = "still";
const GPS_SUGGESTED_ALT = "gps photo";
const SEEDED_LIBRARY_SIZE = limits.media.listBatchSize + 1;
const SEEDED_ID_PREFIX = "01950000-0000-7000-8000-";
const SEEDED_ID_PADDING = 12;
const LIBRARY_INDEX_PADDING = 2;
const BASE_CREATED_MS = Date.parse("2026-12-10T10:00:00.000Z");
const SECOND_MS = 1000;
const HARNESS_PAGE_ID = "01950000-0000-7000-8000-000000000099";
const HARNESS_BLOCK_ID = "01950000-0000-7000-8000-000000000088";
const SECOND_PAGE_ID = "01950000-0000-7000-8000-000000000098";
const SECOND_BLOCK_ID = "01950000-0000-7000-8000-000000000087";
const HELD_ASSET_ID = "01950000-0000-7000-8000-000000000201";
const HELD_HOLD_ID = "01950000-0000-7000-8000-000000000301";
const SOURCE_ASSET_ID = "01950000-0000-7000-8000-000000000401";
const REPLACEMENT_ASSET_ID = "01950000-0000-7000-8000-000000000402";
const ASSET_CREATED_AT = "2026-12-10T10:00:00.000Z";
const ASSET_READY_AT = "2026-12-10T10:00:05.000Z";
const HOLD_ACQUIRED_AT = "2026-12-10T10:01:00.000Z";
const HOLD_SCOPE_ID = "draft-9";
const SOURCE_DRAFT_COUNT = 2;
const REQUEST_AFTER_LIVE = 2;
const REQUEST_AFTER_REVALIDATION = 3;
const REQUEST_AFTER_REVOCATION = 4;
const LIST_PATH = "/api/rpc/media/list";
const REPLACE_PATH = "/api/rpc/media/replacePlacements";
const DELETE_PATH = "/api/rpc/media/delete";
const HOLD_RELEASE_PATH = "/api/rpc/media/holds/release";
const STILL_FIXTURES: readonly MediaFixtureName[] = [
  "stillPng",
  "stillWebp",
  "stillAvif",
  "gpsJpeg",
];
const REJECTED_FIXTURES: readonly MediaFixtureName[] = [
  "animatedPng",
  "animatedWebp",
  "animatedAvif",
  "malformed",
];
const OVERSIZE_FILENAME = "over-limit.png";
const LIBRARY_FILTER_UNUSED = "unused";
const LIBRARY_FILTER_IMAGES = "images";
const LIBRARY_IN_USE_INDEX = limits.media.listBatchSize;
const LIBRARY_OLDEST_FILENAME = "library-01.png";
const LIBRARY_IN_USE_FILENAME = "library-24.png";
const SOURCE_FILENAME = "hero-banner.png";
const REPLACEMENT_FILENAME = "alternate.png";
const HELD_FILENAME = "held-shot.png";
const SOURCE_SUGGESTED_ALT = "hero banner";
const REPLACEMENT_SUGGESTED_ALT = "alternate";
const HELD_SUGGESTED_ALT = "held shot";
const LIVE_MEDIA_PATH = "/media/live-asset.webp";
const TOTAL_FIXTURE_ASSETS = STILL_FIXTURES.length + REJECTED_FIXTURES.length;
const UPLOADED_FIXTURE_PUTS = TOTAL_FIXTURE_ASSETS;
const SOURCE_ID = SOURCE_ASSET_ID;
const DRAFT_ONE = {
  pageId: HARNESS_PAGE_ID,
  blockId: HARNESS_BLOCK_ID,
  kind: "draft" as const,
};
const DRAFT_TWO = {
  pageId: SECOND_PAGE_ID,
  blockId: SECOND_BLOCK_ID,
  kind: "draft" as const,
};
const DEFAULT_VARIANT = {
  width: STANDARD_WIDTH,
  height: STANDARD_HEIGHT,
  byteLength: VARIANT_BYTES,
  format: "webp" as const,
};

type LiveMediaMode = "absent" | "live" | "revoked";

interface LiveMediaServer {
  readonly server: Server;
  readonly baseUrl: string;
  readonly state: { mode: LiveMediaMode; requests: number };
}

interface BrowserFetchResult {
  readonly status: number;
  readonly cacheControl: string | null;
  readonly contentType: string | null;
  readonly bytes: number;
}

let webServer: Server | undefined;
let webBaseUrl = "";

test.beforeAll(async () => {
  const started = await startWebDistServer();
  webServer = started.server;
  webBaseUrl = started.baseUrl;
});

test.afterAll(async () => {
  await stopWebDistServer(webServer);
});

function fillTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  let filled = template;
  for (const [token, value] of Object.entries(values)) {
    filled = filled.replace(`{${token}}`, value);
  }
  return filled;
}

function libraryList(page: Page) {
  return page.getByRole("list", { name: mediaCopy.listLabel });
}

function libraryRows(page: Page) {
  return libraryList(page).getByRole("listitem");
}

function mediaRow(page: Page, filename: string) {
  return libraryRows(page).filter({ hasText: filename });
}

function selectButton(page: Page, filename: string) {
  return page.getByRole("button", {
    name: fillTemplate(mediaCopy.selectAssetLabel, { filename }),
  });
}

function previewAlt(filename: string): string {
  return fillTemplate(mediaCopy.previewAlt, { filename });
}

function dimensionsText(width: number, height: number): string {
  return fillTemplate(mediaCopy.dimensionsValue, {
    width: String(width),
    height: String(height),
  });
}

function usageDraftText(count: number): string {
  return fillTemplate(mediaCopy.usageDraft, { count: String(count) });
}

function usageHoldsText(count: number): string {
  return fillTemplate(mediaCopy.usageHolds, { count: String(count) });
}

function suggestedAltFor(filename: string): string {
  return filename
    .replace(/\.[^.]+$/u, "")
    .replace(/[-_]+/gu, " ")
    .trim();
}

function seededId(index: number): string {
  return `${SEEDED_ID_PREFIX}${String(index).padStart(SEEDED_ID_PADDING, "0")}`;
}

function libraryFilename(index: number): string {
  return `library-${String(index).padStart(LIBRARY_INDEX_PADDING, "0")}.png`;
}

function seedLibrary(state: MediaHarnessState): void {
  for (let index = 1; index <= SEEDED_LIBRARY_SIZE; index += 1) {
    const filename = libraryFilename(index);
    const createdAt = new Date(
      BASE_CREATED_MS + index * SECOND_MS,
    ).toISOString();
    const inUse = index === LIBRARY_IN_USE_INDEX;
    seedMediaAsset(state, {
      id: seededId(index),
      filename,
      createdAt,
      readyAt: createdAt,
      suggestedAlt: suggestedAltFor(filename),
      placements: inUse ? [DRAFT_ONE] : [],
      variants: [DEFAULT_VARIANT],
    });
  }
}

function fixtureFile(name: MediaFixtureName): {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
} {
  const fixture = MEDIA_FIXTURES[name];
  return {
    name: fixture.filename,
    mimeType: fixture.contentType,
    buffer: Buffer.from(fixture.base64, "base64"),
  };
}

async function openMediaLibrary(
  page: Page,
  state: MediaHarnessState,
): Promise<void> {
  await installMediaApiRoutes(page, webBaseUrl, state, buildCompletedSession());
  await page.goto(`${webBaseUrl}${routes.app.media()}`);
  await expect(
    page.getByRole("heading", { level: 1, name: mediaCopy.title }),
  ).toBeVisible();
}

async function uploadFixture(
  page: Page,
  name: MediaFixtureName,
): Promise<void> {
  await page
    .getByLabel(mediaCopy.uploadAction)
    .setInputFiles(fixtureFile(name));
}

async function expectLoadedPreview(
  page: Page,
  filename: string,
): Promise<void> {
  const preview = page.getByAltText(previewAlt(filename));
  await expect(preview).toBeVisible();
  await expect
    .poll(async () =>
      preview.evaluate((element) =>
        element instanceof HTMLImageElement ? element.naturalWidth : 0,
      ),
    )
    .toBeGreaterThan(0);
}

async function expectReadyUpload(
  page: Page,
  name: MediaFixtureName,
): Promise<void> {
  const fixture = MEDIA_FIXTURES[name];
  await uploadFixture(page, name);
  const row = mediaRow(page, fixture.filename);
  await expect(row).toBeVisible();
  await expect(
    row.getByText(mediaCopy.statusReady, { exact: true }),
  ).toBeVisible();
  await expect(
    row.getByText(mediaCopy.usageStatusUnused, { exact: true }),
  ).toBeVisible();
  await expectLoadedPreview(page, fixture.filename);
  const width = name === "gpsJpeg" ? GPS_WIDTH : STANDARD_WIDTH;
  const height = name === "gpsJpeg" ? GPS_HEIGHT : STANDARD_HEIGHT;
  await expect(page.getByText(dimensionsText(width, height))).toBeVisible();
  const expectedAlt =
    name === "gpsJpeg" ? GPS_SUGGESTED_ALT : STANDARD_SUGGESTED_ALT;
  await expect(page.getByText(expectedAlt, { exact: true })).toBeVisible();
}

async function expectFailedUpload(
  page: Page,
  name: MediaFixtureName,
): Promise<void> {
  const fixture = MEDIA_FIXTURES[name];
  await uploadFixture(page, name);
  const row = mediaRow(page, fixture.filename);
  await expect(row).toBeVisible();
  await expect(
    row.getByText(mediaCopy.statusFailed, { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText(
    enCatalog.errors.VALIDATION_FAILED,
  );
}

function expectExactUploadBytes(
  state: MediaHarnessState,
  name: MediaFixtureName,
): void {
  const fixture = MEDIA_FIXTURES[name];
  const pending = [...state.uploads.values()].find(
    (upload) => upload.filename === fixture.filename,
  );
  const received = pending?.bytes;
  if (received === undefined) {
    throw new Error(`No uploaded bytes recorded for ${fixture.filename}`);
  }
  const expected = Buffer.from(fixture.base64, "base64");
  expect(Buffer.from(received).equals(expected)).toBe(true);
}

async function expectUploadPuts(
  state: MediaHarnessState,
  fixtures: readonly MediaFixtureName[],
): Promise<void> {
  await expect.poll(() => state.uploadPutCount).toBe(UPLOADED_FIXTURE_PUTS);
  for (const name of fixtures) {
    expectExactUploadBytes(state, name);
  }
}

async function uploadRejectedFixtures(
  page: Page,
  state: MediaHarnessState,
): Promise<void> {
  for (const name of REJECTED_FIXTURES) {
    await expectFailedUpload(page, name);
  }
  const oversize = Buffer.alloc(limits.uploads.imagesMib * MIB + 1);
  await page.getByLabel(mediaCopy.uploadAction).setInputFiles({
    name: OVERSIZE_FILENAME,
    mimeType: "image/png",
    buffer: oversize,
  });
  await expect(page.getByRole("status")).toContainText(
    enCatalog.errors.PAYLOAD_TOO_LARGE,
  );
  await expect(mediaRow(page, OVERSIZE_FILENAME)).toHaveCount(0);
  await expectUploadPuts(state, [...STILL_FIXTURES, ...REJECTED_FIXTURES]);
  await expect(libraryRows(page)).toHaveCount(TOTAL_FIXTURE_ASSETS);
}

async function waitForRequest(
  state: MediaHarnessState,
  path: string,
  matches: (body: Record<string, unknown>) => boolean,
): Promise<void> {
  await expect
    .poll(() =>
      state.requests.some(
        (request) => request.path === path && matches(request.body),
      ),
    )
    .toBe(true);
}

async function exerciseLibraryPagingAndFilters(
  page: Page,
  state: MediaHarnessState,
): Promise<void> {
  await expect(libraryRows(page)).toHaveCount(limits.media.listBatchSize);
  await expect(mediaRow(page, LIBRARY_OLDEST_FILENAME)).toHaveCount(0);
  await page.getByRole("button", { name: mediaCopy.loadMoreButton }).click();
  await expect(libraryRows(page)).toHaveCount(SEEDED_LIBRARY_SIZE);
  await expect(mediaRow(page, LIBRARY_OLDEST_FILENAME)).toBeVisible();
  await expect(
    page.getByRole("button", { name: mediaCopy.loadMoreButton }),
  ).toHaveCount(0);

  const unusedFilter = page.getByRole("button", {
    name: mediaCopy.filterUnused,
    exact: true,
  });
  await unusedFilter.click();
  await expect(unusedFilter).toHaveAttribute("aria-pressed", "true");
  await expect(mediaRow(page, LIBRARY_IN_USE_FILENAME)).toHaveCount(0);
  await expect(libraryRows(page)).toHaveCount(SEEDED_LIBRARY_SIZE - 1);
  await waitForRequest(
    state,
    LIST_PATH,
    (body) => body["filter"] === LIBRARY_FILTER_UNUSED,
  );

  const imagesFilter = page.getByRole("button", {
    name: mediaCopy.filterImages,
    exact: true,
  });
  await imagesFilter.click();
  await expect(imagesFilter).toHaveAttribute("aria-pressed", "true");
  await expect(mediaRow(page, LIBRARY_IN_USE_FILENAME)).toBeVisible();
  await waitForRequest(
    state,
    LIST_PATH,
    (body) => body["filter"] === LIBRARY_FILTER_IMAGES,
  );

  const search = page.getByLabel(mediaCopy.searchLabel);
  await search.fill("library-01");
  await expect(libraryRows(page)).toHaveCount(1);
  await expect(mediaRow(page, LIBRARY_OLDEST_FILENAME)).toBeVisible();
  await waitForRequest(
    state,
    LIST_PATH,
    (body) => body["search"] === "library-01",
  );
  await search.fill("no-such-image");
  await expect(page.getByText(mediaCopy.emptySearchTitle)).toBeVisible();
}

async function exerciseHoldReleaseAndTypedDelete(
  page: Page,
  state: MediaHarnessState,
): Promise<void> {
  const row = mediaRow(page, HELD_FILENAME);
  await expect(
    row.getByText(mediaCopy.usageStatusInUse, { exact: true }),
  ).toBeVisible();
  await selectButton(page, HELD_FILENAME).click();
  await expectLoadedPreview(page, HELD_FILENAME);
  await expect(page.getByText(usageHoldsText(1))).toBeVisible();
  const deleteButton = page.getByRole("button", {
    name: mediaCopy.deleteButton,
  });
  await expect(deleteButton).toBeDisabled();
  await expect(page.getByText(mediaCopy.deleteBlockedHint)).toBeVisible();
  await expect(page.getByText(HOLD_SCOPE_ID, { exact: false })).toBeVisible();

  await page.getByRole("button", { name: mediaCopy.releaseHoldButton }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  const confirmButton = dialog.getByRole("button", {
    name: mediaCopy.releaseHoldConfirmButton,
  });
  await expect(confirmButton).toBeDisabled();
  await dialog.getByRole("textbox").fill(HELD_FILENAME);
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();
  await expect(page.getByRole("status")).toContainText(
    mediaCopy.holdReleasedNotice,
  );
  await waitForRequest(
    state,
    HOLD_RELEASE_PATH,
    (body) =>
      body["holdId"] === HELD_HOLD_ID &&
      body["mode"] === "discarded" &&
      body["confirmFilename"] === HELD_FILENAME,
  );
  await expect(page.getByText(mediaCopy.holdsEmpty)).toBeVisible();
  await expect(deleteButton).toBeEnabled();
  await expect(
    mediaRow(page, HELD_FILENAME).getByText(mediaCopy.usageStatusUnused, {
      exact: true,
    }),
  ).toBeVisible();
  await confirmTypedDelete(page, deleteButton);
  await waitForRequest(
    state,
    DELETE_PATH,
    (body) => body["assetId"] === HELD_ASSET_ID,
  );
  await expect(page.getByRole("status")).toContainText(mediaCopy.deletedNotice);
  await expect(mediaRow(page, HELD_FILENAME)).toHaveCount(0);
  await expect(page.getByText(mediaCopy.emptyTitle)).toBeVisible();
}

async function confirmTypedDelete(
  page: Page,
  deleteButton: Locator,
): Promise<void> {
  await deleteButton.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(deleteButton).toBeFocused();

  await deleteButton.click();
  await expect(dialog).toBeVisible();
  const confirmButton = dialog.getByRole("button", {
    name: mediaCopy.deleteConfirmButton,
  });
  await expect(confirmButton).toBeDisabled();
  await dialog.getByRole("textbox").fill(mediaCopy.deletePhrase);
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();
}

function seedHoldFlow(state: MediaHarnessState): void {
  seedMediaAsset(state, {
    id: HELD_ASSET_ID,
    filename: HELD_FILENAME,
    suggestedAlt: HELD_SUGGESTED_ALT,
    createdAt: ASSET_CREATED_AT,
    readyAt: ASSET_READY_AT,
    holds: [
      {
        id: HELD_HOLD_ID,
        assetId: HELD_ASSET_ID,
        scopeKind: "working_copy",
        scopeId: HOLD_SCOPE_ID,
        acquiredAt: HOLD_ACQUIRED_AT,
      },
    ],
    variants: [DEFAULT_VARIANT],
  });
}

function seedReplacementFlow(state: MediaHarnessState): void {
  seedMediaAsset(state, {
    id: SOURCE_ASSET_ID,
    filename: SOURCE_FILENAME,
    suggestedAlt: SOURCE_SUGGESTED_ALT,
    createdAt: ASSET_CREATED_AT,
    readyAt: ASSET_READY_AT,
    placements: [DRAFT_ONE, DRAFT_TWO],
    variants: [DEFAULT_VARIANT],
  });
  seedMediaAsset(state, {
    id: REPLACEMENT_ASSET_ID,
    filename: REPLACEMENT_FILENAME,
    suggestedAlt: REPLACEMENT_SUGGESTED_ALT,
    createdAt: ASSET_READY_AT,
    readyAt: ASSET_READY_AT,
    variants: [DEFAULT_VARIANT],
  });
}

async function exerciseDraftReplacement(
  page: Page,
  state: MediaHarnessState,
): Promise<void> {
  await selectButton(page, SOURCE_FILENAME).click();
  await expectLoadedPreview(page, SOURCE_FILENAME);
  await expect(
    page.getByText(usageDraftText(SOURCE_DRAFT_COUNT)),
  ).toBeVisible();
  await expect(
    page.getByText(SOURCE_SUGGESTED_ALT, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: mediaCopy.deleteButton }),
  ).toBeDisabled();

  // Scoped by the placement labels: the upload card also carries the font
  // licence checkbox (T08.03), which is not a placement selector.
  const checkboxes = page.getByRole("checkbox", {
    name: /placement on page/u,
  });
  await expect(checkboxes).toHaveCount(SOURCE_DRAFT_COUNT);
  await checkboxes.first().check();
  await page
    .getByLabel(mediaCopy.replaceTargetLabel)
    .selectOption(REPLACEMENT_ASSET_ID);
  await page.getByRole("button", { name: mediaCopy.replaceButton }).click();
  await waitForRequest(
    state,
    REPLACE_PATH,
    (body) =>
      body["fromAssetId"] === SOURCE_ASSET_ID &&
      body["toAssetId"] === REPLACEMENT_ASSET_ID,
  );
  const replaceRequest = state.requests.find(
    (request) => request.path === REPLACE_PATH,
  );
  expect(replaceRequest?.body).toStrictEqual({
    fromAssetId: SOURCE_ASSET_ID,
    toAssetId: REPLACEMENT_ASSET_ID,
    placements: [{ pageId: HARNESS_PAGE_ID, blockId: HARNESS_BLOCK_ID }],
  });
  await expect(page.getByRole("status")).toContainText(
    mediaCopy.replacedNotice,
  );
  await expectLoadedPreview(page, REPLACEMENT_FILENAME);
  await expect(page.getByText(usageDraftText(1))).toBeVisible();

  const source = state.assets.get(SOURCE_ID);
  const replacement = state.assets.get(REPLACEMENT_ASSET_ID);
  expect(source?.placements).toStrictEqual([DRAFT_TWO]);
  expect(replacement?.placements).toStrictEqual([DRAFT_ONE]);

  await selectButton(page, SOURCE_FILENAME).click();
  await expect(page.getByText(usageDraftText(1))).toBeVisible();
  await expect(
    page.getByRole("button", { name: mediaCopy.deleteButton }),
  ).toBeDisabled();
}

function startLiveMediaServer(allowedOrigin: string): Promise<LiveMediaServer> {
  const state: { mode: LiveMediaMode; requests: number } = {
    mode: "absent",
    requests: 0,
  };
  const imageBytes = Buffer.from(MEDIA_FIXTURES.stillWebp.base64, "base64");
  const server = createServer((_request, response) => {
    state.requests += 1;
    const baseHeaders = {
      "access-control-allow-origin": allowedOrigin,
      "access-control-allow-credentials": "true",
      "cache-control":
        state.mode === "live" ? CACHE_CONTROL_LIVE : CACHE_CONTROL_NO_STORE,
    };
    if (state.mode === "live") {
      response.writeHead(HTTP_OK, {
        ...baseHeaders,
        "content-type": "image/webp",
      });
      response.end(imageBytes);
      return;
    }
    response.writeHead(HTTP_NOT_FOUND, {
      ...baseHeaders,
      "content-type": "application/json",
    });
    response.end(JSON.stringify({ error: "not_found" }));
  });
  return new Promise((resolveStart) => {
    server.listen(0, LOOPBACK, () => {
      const address = server.address();
      const port =
        typeof address === "object" && address !== null ? address.port : 0;
      resolveStart({
        server,
        baseUrl: `http://${LOOPBACK}:${String(port)}`,
        state,
      });
    });
  });
}

function stopServer(server: Server): Promise<void> {
  return new Promise((resolveClose) => {
    server.close(() => resolveClose());
  });
}

function fetchFromBrowser(
  page: Page,
  url: string,
): Promise<BrowserFetchResult> {
  return page.evaluate(async (target) => {
    const response = await fetch(target, { credentials: "include" });
    const body = await response.arrayBuffer();
    return {
      status: response.status,
      cacheControl: response.headers.get("cache-control"),
      contentType: response.headers.get("content-type"),
      bytes: body.byteLength,
    };
  }, url);
}

async function exerciseLiveMediaRevalidation(page: Page): Promise<void> {
  const liveMedia = await startLiveMediaServer(webBaseUrl);
  try {
    await installWebApiRoutes(page, webBaseUrl, buildCompletedSession());
    await page.goto(`${webBaseUrl}/`);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: `Welcome to ${site.name}`,
      }),
    ).toBeVisible();
    const url = `${liveMedia.baseUrl}${LIVE_MEDIA_PATH}`;

    const anonymous = await fetchFromBrowser(page, url);
    expect(anonymous.status).toBe(HTTP_NOT_FOUND);
    expect(anonymous.cacheControl).toBe(CACHE_CONTROL_NO_STORE);
    expect(liveMedia.state.requests).toBe(1);

    liveMedia.state.mode = "live";
    const published = await fetchFromBrowser(page, url);
    expect(published.status).toBe(HTTP_OK);
    expect(published.contentType).toBe("image/webp");
    expect(published.cacheControl).toBe(CACHE_CONTROL_LIVE);
    expect(published.bytes).toBe(
      Buffer.from(MEDIA_FIXTURES.stillWebp.base64, "base64").byteLength,
    );
    expect(liveMedia.state.requests).toBe(REQUEST_AFTER_LIVE);

    const revalidated = await fetchFromBrowser(page, url);
    expect(revalidated.status).toBe(HTTP_OK);
    expect(liveMedia.state.requests).toBe(REQUEST_AFTER_REVALIDATION);

    liveMedia.state.mode = "revoked";
    const revoked = await fetchFromBrowser(page, url);
    expect(revoked.status).toBe(HTTP_NOT_FOUND);
    expect(revoked.cacheControl).toBe(CACHE_CONTROL_NO_STORE);
    expect(revoked.contentType).not.toBe("image/webp");
    expect(liveMedia.state.requests).toBe(REQUEST_AFTER_REVOCATION);
  } finally {
    await stopServer(liveMedia.server);
  }
}

test("uploads still PNG/WebP/AVIF and GPS JPEG fixtures and rejects animated, malformed and oversized files", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const state = createMediaHarnessState();
  await openMediaLibrary(page, state);
  await expect(page.getByText(mediaCopy.emptyTitle)).toBeVisible();
  for (const name of STILL_FIXTURES) {
    await expectReadyUpload(page, name);
  }
  await expect(page.getByRole("status")).toContainText(
    mediaCopy.uploadedNotice,
  );
  await uploadRejectedFixtures(page, state);
  expect(pageErrors).toEqual([]);
});

test("uploads a static WOFF2 behind the licence gate and rejects non-WOFF2 bytes (T08.03)", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const state = createMediaHarnessState();
  await openMediaLibrary(page, state);
  await expect(page.getByText(mediaCopy.emptyTitle)).toBeVisible();

  // The font picker stays disabled until the licence is acknowledged.
  const fontInput = page.getByLabel(mediaCopy.fontUploadAction);
  await expect(fontInput).toBeDisabled();
  await page
    .getByRole("checkbox", { name: mediaCopy.fontLicenceLabel })
    .check();
  await expect(fontInput).toBeEnabled();

  await fontInput.setInputFiles(fixtureFile("fontWoff2"));
  const row = mediaRow(page, MEDIA_FIXTURES.fontWoff2.filename);
  await expect(row).toBeVisible();
  await expect(
    row.getByText(mediaCopy.statusReady, { exact: true }),
  ).toBeVisible();
  // A font tile shows the font chip, never an image thumbnail.
  await expect(
    row.getByText(mediaCopy.fontBadge, { exact: true }),
  ).toBeVisible();
  await expect(row.locator("img")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(
    mediaCopy.fontUploadedNotice,
  );
  await expectFontReservation(state);

  // The fonts filter shows the sanitized font deliverable.
  await page
    .getByRole("button", { name: mediaCopy.filterFonts, exact: true })
    .click();
  await expect(libraryRows(page)).toHaveCount(1);
  await expect(
    libraryRows(page).filter({
      hasText: MEDIA_FIXTURES.stillWebp.filename,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: mediaCopy.filterAll, exact: true })
    .click();

  // Bytes that are not a real WOFF2 fail the actual-format validation.
  await fontInput.setInputFiles(fixtureFile("notAFont"));
  const failedRow = mediaRow(page, MEDIA_FIXTURES.notAFont.filename);
  await expect(failedRow).toBeVisible();
  await expect(
    failedRow.getByText(mediaCopy.statusFailed, { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText(
    enCatalog.errors.VALIDATION_FAILED,
  );
  expect(pageErrors).toEqual([]);
});

/** The font reservation must carry the acknowledgement and content type. */
async function expectFontReservation(state: MediaHarnessState): Promise<void> {
  await waitForRequest(state, "/api/rpc/media/initUpload", (body) => {
    const isFontUpload =
      body["kind"] === "font" &&
      body["filename"] === MEDIA_FIXTURES.fontWoff2.filename;
    if (!isFontUpload) {
      return false;
    }
    expect(body["licenceAcknowledged"]).toBe(true);
    expect(body["contentType"]).toBe("font/woff2");
    return true;
  });
}

test("searches, filters and paginates the media library in 24-item batches", async ({
  page,
}) => {
  const state = createMediaHarnessState();
  seedLibrary(state);
  await openMediaLibrary(page, state);
  await expect(page.getByText("Storage usage")).toBeVisible();
  await exerciseLibraryPagingAndFilters(page, state);
});

test("shows usage and holds, blocks deletion while held, and deletes after hold release and typed confirmation", async ({
  page,
}) => {
  const state = createMediaHarnessState();
  seedHoldFlow(state);
  await openMediaLibrary(page, state);
  await exerciseHoldReleaseAndTypedDelete(page, state);
});

test("replaces only selected draft placements with a new immutable ready asset", async ({
  page,
}) => {
  const state = createMediaHarnessState();
  seedReplacementFlow(state);
  await openMediaLibrary(page, state);
  await exerciseDraftReplacement(page, state);
});

test("refuses cached anonymous live media before publication and after last live reference revocation", async ({
  page,
}) => {
  await exerciseLiveMediaRevalidation(page);
});
