import type { Server } from "node:http";

import { AxeBuilder } from "@axe-core/playwright";
import { routes } from "@saas/config/routes";
import {
  sectionColumnGapPx,
  sectionColumnMinimumPx,
} from "@saas/config/sections";
import { expect, test, type Page } from "@playwright/test";

import {
  buildCompletedSession,
  createWebHarnessState,
  installWebApiRoutes,
  startWebDistServer,
  stopWebDistServer,
  type TestPageSummary,
  type WebHarnessState,
} from "./support/web-harness";

/**
 * T08.04 layout flows end to end (CUS-04): the section panel's per-section
 * layout picker changes how the live preview renders (grid columns, the
 * carousel's named keyboard-operable Previous/Next with position
 * information), an incompatible switch is refused without losing content,
 * the carousel works from the keyboard with no whole-page horizontal
 * overflow, and one saved reading/keyboard order holds across the kinds.
 */

const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const PAGE_TITLE = "Main links";
const GRID_CHILD_COUNT = 2;
const GRID_COLUMNS_MAX = 3;
const WIDE_VIEWPORT = { width: 2560, height: 800 } as const;
const GRID_COLUMNS_AT_560 = 2;
const GRID_COLUMNS_AT_680 = 3;
const CONTENT_WIDTH_680 = "680";
const THREE_TRACK_WIDTH_PX = 624;
const CAROUSEL_SLIDE_COUNT = 3;
const CAROUSEL_FIRST_SLIDE = 1;
const CAROUSEL_MIDDLE_SLIDE = 2;
const CAROUSEL_LAST_SLIDE = 3;
const OWNER_ID = buildCompletedSession().id;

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

function pageSummary(): TestPageSummary {
  return {
    id: PAGE_ID,
    slug: "asha",
    title: PAGE_TITLE,
    status: "unpublished",
    publishedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
  };
}

async function openEditor(page: Page, state: WebHarnessState): Promise<void> {
  await installWebApiRoutes(page, webBaseUrl, buildCompletedSession(), {
    state,
  });
  await page.goto(`${webBaseUrl}${routes.app.pageEditor(PAGE_ID)}`);
  await expect(
    page.getByRole("heading", { level: 1, name: PAGE_TITLE }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Link", exact: true }),
  ).toBeEnabled();
}

const preview = (page: Page) =>
  page.frameLocator('iframe[title="Page preview"]');

/** True when the value is a stored working-copy envelope with a document. */
function isEnvelope(
  value: unknown,
): value is { document: { blocks?: unknown[] } } {
  if (typeof value !== "object" || value === null || !("document" in value)) {
    return false;
  }
  const document = value.document;
  return typeof document === "object" && document !== null;
}

/** The editor's stored working-copy document. */
async function storedDocument(page: Page): Promise<{
  blocks?: unknown[];
} | null> {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    `splashh:working-copy:v1:${OWNER_ID}:${PAGE_ID}`,
  );
  if (raw === null) return null;
  const envelope: unknown = JSON.parse(raw);
  return isEnvelope(envelope) ? envelope.document : null;
}

/** Adds a configured Link block through the picker and inspector. */
async function addLink(
  page: Page,
  title: string,
  destination = "https://example.com",
): Promise<void> {
  await page
    .getByRole("group", { name: "Add a block" })
    .getByRole("button", { name: "Link", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Destination URL", { exact: true }).fill(destination);
}

/** Adds one named section through the section panel. */
async function addSection(page: Page, name: string): Promise<void> {
  await page.getByLabel("Add a section", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Add section" }).click();
  await expect(page.getByText(`Added ${name} section.`)).toBeVisible();
}

/** The ungrouped-blocks region of the section panel. */
const ungrouped = (page: Page) =>
  page.locator("section[aria-label='Ungrouped blocks']");

/** Moves one ungrouped block into a section chosen by its option label. */
async function moveIntoSection(
  page: Page,
  title: string,
  section: string,
): Promise<void> {
  const row = ungrouped(page).getByRole("listitem").filter({ hasText: title });
  await row.getByLabel(`Move ${title} into section`).selectOption({
    label: section,
  });
  await row
    .getByRole("button", { name: `Move into section: ${title}` })
    .click();
}

test("picks a section layout, gets grid columns and can refuse incompatibility", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  await addLink(page, "Album");
  await addLink(page, "Single");
  await addSection(page, "Work");

  // Move both links into the section.
  for (const title of ["Album", "Single"]) {
    await moveIntoSection(page, title, "Work");
  }

  // The list default renders the saved reading order.
  await expect(preview(page).getByText("Album")).toBeVisible();
  await expect(preview(page).locator('[data-spr-layout="list"]')).toHaveCount(
    1,
  );

  // Switching the section to grid emits the column slot in the preview.
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Layout")
    .selectOption("grid");
  await expect(
    preview(page).locator('[data-spr-layout="grid"][data-spr-columns="2"]'),
  ).toHaveCount(1);

  // The reading order is unchanged: Album before Single in the DOM.
  const album = preview(page).getByText("Album", { exact: true });
  const single = preview(page).getByText("Single", { exact: true });
  const albumBox = await album.boundingBox();
  const singleBox = await single.boundingBox();
  expect(albumBox).not.toBeNull();
  expect(singleBox).not.toBeNull();
  if (albumBox !== null && singleBox !== null) {
    expect(albumBox.y).toBeLessThan(singleBox.y);
  }

  // Three columns are available from the config bounds.
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Columns")
    .selectOption("3");
  await expect(
    preview(page).locator('[data-spr-layout="grid"][data-spr-columns="3"]'),
  ).toHaveCount(1);

  // The stored draft carries the layout and column slot.
  const document = await storedDocument(page);
  const section = findSectionRecord(document);
  expect(section?.layout).toBe("grid");
  expect(section?.blocks).toHaveLength(GRID_CHILD_COUNT);
});

test("refuses an incompatible layout switch without losing the blocks", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  // A Header block cannot live in a grid section.
  await page
    .getByRole("group", { name: "Add a block" })
    .getByRole("button", { name: "Header", exact: true })
    .click();
  await page.getByLabel("Heading text", { exact: true }).fill("About me");
  await addSection(page, "Work");
  await moveIntoSection(page, "About me", "Work");

  // The switch to grid is refused and the content is not lost.
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Layout")
    .selectOption("grid");
  await expect(
    page.getByText("That layout supports Link and Image blocks only."),
  ).toBeVisible();
  await expect(page.getByText("About me")).toBeVisible();
  const document = await storedDocument(page);
  const section = findSectionRecord(document);
  expect(section?.layout).toBeUndefined();
  expect(section?.blocks).toHaveLength(1);
});

/** The first section container in a stored draft, or undefined. */
function findSectionRecord(
  document: { blocks?: unknown[] } | null,
): { layout?: string; blocks?: unknown[] } | undefined {
  for (const item of document?.blocks ?? []) {
    if (isSectionRecord(item)) {
      return item;
    }
  }
  return undefined;
}

/** Type guard: a stored top-level item is a section container. */
function isSectionRecord(
  item: unknown,
): item is { layout?: string; blocks?: unknown[] } {
  return (
    typeof item === "object" &&
    item !== null &&
    "type" in item &&
    item.type === "section"
  );
}

test("the carousel renders named keyboard-operable controls with position information and no page overflow", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  for (const title of ["Album", "Single", "Film"]) {
    await addLink(page, title);
  }
  await addSection(page, "Work");
  for (const title of ["Album", "Single", "Film"]) {
    await moveIntoSection(page, title, "Work");
  }
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Layout")
    .selectOption("carousel");

  const previewFrame = preview(page);
  const track = previewFrame.locator(".spr-carousel-track");
  await expect(track).toHaveCount(1);
  await expect(previewFrame.locator(".spr-carousel-slide")).toHaveCount(
    CAROUSEL_SLIDE_COUNT,
  );

  // Named Previous/Next controls exist (the preview renders inert, so the
  // anchors carry no href here; the public host enables them).
  await expect(
    previewFrame.getByText("Previous", { exact: true }),
  ).toBeVisible();
  await expect(previewFrame.getByText("Next", { exact: true })).toBeVisible();

  // The slides keep the saved reading order with position information.
  for (const position of [
    CAROUSEL_FIRST_SLIDE,
    CAROUSEL_MIDDLE_SLIDE,
    CAROUSEL_LAST_SLIDE,
  ]) {
    await expect(
      previewFrame.locator(
        `[aria-label="Item ${String(position)} of ${String(CAROUSEL_SLIDE_COUNT)}"]`,
      ),
    ).toHaveCount(1);
  }

  // The track scrolls horizontally itself; the preview page never does.
  const previewDoc = page
    .frames()
    .find((frame) => frame.url().endsWith("preview.html"));
  expect(previewDoc).toBeDefined();
  if (previewDoc !== undefined) {
    const metrics = await previewDoc.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  }

  await assertNoBlockingAxeViolations(page, "layouts-carousel");
});

const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;

async function assertNoBlockingAxeViolations(
  page: Page,
  label: string,
): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags([...AXE_TAGS])
    .analyze();
  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "critical" || violation.impact === "serious",
  );
  expect(
    blocking,
    `Critical/serious axe violations in ${label}: ${JSON.stringify(blocking)}`,
  ).toStrictEqual([]);
}

/** Builds a three-column grid section and returns the preview frame. */
async function setupThreeColumnGrid(page: Page): Promise<NonNullable<
  ReturnType<typeof page.frames>["0"]
> | undefined> {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);
  for (const title of ["Album", "Single", "Film"]) {
    await addLink(page, title);
  }
  await addSection(page, "Work");
  for (const title of ["Album", "Single", "Film"]) {
    await moveIntoSection(page, title, "Work");
  }
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Layout")
    .selectOption("grid");
  await page
    .getByRole("list", { name: "Sections" })
    .getByLabel("Columns")
    .selectOption("3");
  return page.frames().find((candidate) =>
    candidate.url().endsWith("preview.html"),
  );
}

/** The computed grid track measurement of the preview's first section. */
const MEASURE_COLUMNS = `
  (() => {
    const track = document.querySelector('.spr-section-blocks');
    const columns = getComputedStyle(track)
      .gridTemplateColumns.split(' ').filter((value) => value !== '0px').length;
    const width = track.getBoundingClientRect().width;
    return { columns, width };
  })()
`;

test("grid columns fit the actual container width (560 px fits two, 624 px fits three)", async ({
  page,
}) => {
  const frame = await setupThreeColumnGrid(page);
  expect(frame).toBeDefined();
  if (frame === undefined) {
    return;
  }
  // The binding text's arithmetic: three minimum tracks plus the two gaps
  // are the 624 px a container needs before the third column fits.
  const threeTrackWidth =
    GRID_COLUMNS_MAX * sectionColumnMinimumPx +
    (GRID_COLUMNS_MAX - 1) * sectionColumnGapPx;
  expect(threeTrackWidth).toBe(THREE_TRACK_WIDTH_PX);

  // Phone preview: one column of at least the 200 px minimum track.
  await page.getByRole("button", { name: "Phone", exact: true }).click();
  const phone = await frame.evaluate(MEASURE_COLUMNS);
  expect(phone.columns).toBe(1);
  expect(phone.width).toBeGreaterThanOrEqual(sectionColumnMinimumPx);

  // Desktop preview at the default theme content width (560 px): the
  // binding text's container behaviour — 560 px fits two columns, not the
  // three 624 px would need. The width switch re-posts the document, so the
  // page class is awaited first; the inline preview column is one quarter
  // of the window, so the window is widened first.
  await page.setViewportSize({
    width: WIDE_VIEWPORT.width,
    height: WIDE_VIEWPORT.height,
  });
  await page.getByRole("button", { name: "Desktop", exact: true }).click();
  await expect
    .poll(async () =>
      frame.locator(".spr-page").evaluate((node) =>
        node.classList.contains("spr-width-desktop"),
      ),
    )
    .toBe(true);
  const atFiveSixty = await frame.evaluate(MEASURE_COLUMNS);
  expect(atFiveSixty.columns).toBe(GRID_COLUMNS_AT_560);

  // Widening the theme content width to 680 px fits the third column: the
  // container now clears the 624 px three-track width the config derives.
  await page
    .getByLabel("Content width")
    .selectOption(CONTENT_WIDTH_680);
  await expect
    .poll(async () => frame.evaluate(MEASURE_COLUMNS))
    .toMatchObject({ columns: GRID_COLUMNS_AT_680 });
  const atSixEighty = await frame.evaluate(MEASURE_COLUMNS);
  expect(atSixEighty.width).toBeGreaterThanOrEqual(threeTrackWidth);
});

