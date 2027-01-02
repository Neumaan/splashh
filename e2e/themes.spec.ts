import type { Server } from "node:http";

import { routes } from "@saas/config/routes";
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
 * T08.01 theme flows end to end (CUS-01): applying one of the launch presets
 * restyles the live preview as one undoable page-level edit, a private named
 * theme saves through the explicit Replace or Save-as-new choice, applying a
 * saved theme copies its appearance, and deleting releases the snapshot from
 * the saved list. The preview iframe renders the real shared stylesheet, so
 * the assertions observe the creator-visible result.
 */

const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const PAGE_TITLE = "Main links";
const OWNER_ID = buildCompletedSession().id;
const PENDING_FONT_FAMILIES = [
  "playfair-display",
  "lora",
  "space-mono",
  "noto-sans-devanagari",
] as const;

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

async function firstBlockId(page: Page): Promise<string> {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    `splashh:working-copy:v1:${OWNER_ID}:${PAGE_ID}`,
  );
  const parsed: unknown = raw === null ? null : JSON.parse(raw);
  const document = recordField(parsed, "document");
  const blocks = isRecord(document) ? document["blocks"] : undefined;
  const first = Array.isArray(blocks) ? blocks[0] : undefined;
  const id =
    isRecord(first) && typeof first["id"] === "string"
      ? first["id"]
      : undefined;
  if (id === undefined) {
    throw new Error("no stored block id");
  }
  return id;
}

function previewArticle(page: Page) {
  return page.frameLocator('iframe[title="Page preview"]').locator(".spr-page");
}

async function storedTheme(
  page: Page,
): Promise<Record<string, unknown> | undefined> {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    `splashh:working-copy:v1:${OWNER_ID}:${PAGE_ID}`,
  );
  if (raw === null) {
    return undefined;
  }
  const parsed: unknown = JSON.parse(raw);
  const document = recordField(parsed, "document");
  const theme = recordField(document, "theme");
  return theme;
}

function recordField(
  value: unknown,
  key: string,
): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const field = value[key];
  return isRecord(field) ? field : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

test("applies a launch preset to the live preview as one undoable edit", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  // The fresh page renders the Peach starter: warm cream background.
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(251, 238, 228)",
  );

  // Applying Sage restyles the live preview.
  await page.getByRole("button", { name: "Sage", exact: true }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(238, 242, 234)",
  );
  const sageTheme = await storedTheme(page);
  expect(sageTheme?.["presetId"]).toBe("sage");

  // Applying Ink declares fixed dark: the preview switches to the dark variant.
  await page.getByRole("button", { name: "Ink", exact: true }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(13, 16, 23)",
  );
  const inkTheme = await storedTheme(page);
  expect(inkTheme?.["mode"]).toBe("fixed-dark");

  // One undo returns to the Sage appearance.
  await page.getByRole("button", { name: "Undo (Ctrl+Z)" }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(238, 242, 234)",
  );
});

test("saves, replaces, applies and deletes a private named theme", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);
  await page.getByRole("button", { name: "Sage", exact: true }).click();

  // Save the current appearance under a name.
  await page.getByLabel("Theme name").fill("Studio warm");
  await page.getByRole("button", { name: "Save theme" }).click();
  await expect(page.getByText("Saved your theme")).toBeVisible();

  // Switch the page away, then the same name is taken: Replace is explicit.
  await page.getByRole("button", { name: "Dusk", exact: true }).click();
  await page.getByLabel("Theme name").fill("Studio warm");
  await page.getByRole("button", { name: "Save theme" }).click();
  await expect(
    page.getByText("A saved theme with this name exists."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Replace Studio warm" }).click();
  await expect(page.getByText("Saved your theme")).toBeVisible();

  // Applying the saved snapshot copies its appearance back onto the page:
  // the Dusk gradient backdrop returns with its declared dark mode.
  await page.getByRole("button", { name: "Sage", exact: true }).click();
  const savedList = page.getByTestId("theme-snapshots");
  await savedList.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-image",
    /linear-gradient\(155deg, rgb\(25, 20, 48\)/u,
  );
  const applied = await storedTheme(page);
  expect(applied?.["presetId"]).toBeUndefined();
  expect(applied?.["mode"]).toBe("fixed-dark");

  // Deleting the snapshot removes it from the saved list.
  await savedList.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Deleted your saved theme")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply", exact: true }),
  ).toHaveCount(0);
});

test("resets all appearance back to the Peach starter", async ({ page }) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);
  await page.getByRole("button", { name: "Ink", exact: true }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(13, 16, 23)",
  );

  await page.getByRole("button", { name: "Reset all appearance" }).click();
  await page.getByRole("button", { name: "Reset appearance" }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(251, 238, 228)",
  );
  const theme = await storedTheme(page);
  expect(theme?.["presetId"]).toBe("peach");
});

test("styles one link block live, then resets this override (T08.05)", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  // Build one Link block and select it.
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Portfolio");
  await page
    .getByLabel("Destination URL", { exact: true })
    .fill("https://example.com");
  await page.getByRole("button", { name: "Edit Portfolio" }).click();

  // The override level offers only the meaningful Link controls.
  const overrides = page.getByTestId("theme-block-override");
  await expect(overrides.getByLabel("Corners")).toBeVisible();
  await expect(overrides.getByLabel("Links")).toBeVisible();
  await expect(overrides.getByLabel("Body text size")).toHaveCount(0);

  // Square corners restyle that block live.
  await overrides.getByLabel("Corners").selectOption("square");
  const previewLink = previewArticle(page).locator(".spr-block").first();
  await expect(previewLink).toHaveCSS("border-radius", "2px");
  const blockId = await firstBlockId(page);
  const theme = await storedTheme(page);
  expect(theme?.["overrides"]).toMatchObject({
    blocks: { [blockId]: { controls: { corners: "square" } } },
  });

  // A block type default applies to every Link block.
  const typeDefaults = page.getByTestId("theme-type-defaults");
  await typeDefaults.getByLabel("Links").selectOption("outline");
  await expect(previewArticle(page).locator(".spr-link-outline")).toHaveCount(
    1,
  );

  // Reset this override affects the individual block only.
  await page.getByRole("button", { name: "Reset this override" }).click();
  await expect(previewLink).toHaveCSS("border-radius", "9999px");
  const afterReset = await storedTheme(page);
  const resetOverrides = afterReset?.["overrides"];
  expect(
    isRecord(resetOverrides) ? resetOverrides["blocks"] : undefined,
  ).toBeUndefined();
});

test("the flat look removes decorations without changing colors (T08.05)", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  // Opt all three decorations in together, then flatten.
  await page.getByRole("checkbox", { name: "Paper surface" }).click();
  await page.getByRole("checkbox", { name: "Tape decoration" }).click();
  await page.getByRole("checkbox", { name: "Hard shadow" }).click();
  const article = previewArticle(page);
  await expect(article).toHaveClass(/spr-surface-paper/);
  await expect(article).toHaveClass(/spr-decoration-tape/);
  await expect(article).toHaveClass(/spr-shadow-hard/);
  const decoratedColor = await article.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );

  await page.getByRole("button", { name: "Flat look" }).click();
  await expect(article).not.toHaveClass(/spr-surface-paper/);
  await expect(article).not.toHaveClass(/spr-decoration-tape/);
  await expect(article).not.toHaveClass(/spr-shadow-hard/);
  // Flat removes decorations only: the Peach background is unchanged.
  await expect(article).toHaveCSS("background-color", decoratedColor);
});

test("reset block overrides is bulk, confirmed and scope-named (T08.05)", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Portfolio");
  await page
    .getByLabel("Destination URL", { exact: true })
    .fill("https://example.com");
  await page.getByRole("button", { name: "Edit Portfolio" }).click();
  await page
    .getByTestId("theme-block-override")
    .getByLabel("Corners")
    .selectOption("square");

  const blockId = await firstBlockId(page);
  await page.getByRole("button", { name: "Reset block overrides" }).click();
  await expect(page.getByText("Reset every block override?")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  const untouched = await storedTheme(page);
  expect(untouched?.["overrides"]).toMatchObject({
    blocks: { [blockId]: { controls: { corners: "square" } } },
  });

  await page.getByRole("button", { name: "Reset block overrides" }).click();
  await page
    .getByRole("button", { name: "Reset every block override" })
    .click();
  const theme = await storedTheme(page);
  expect(theme?.["overrides"]).toBeUndefined();
});

test("pairs the heading and body fonts while undelivered families stay disabled (T08.03)", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);

  const fonts = page.getByTestId("theme-fonts");
  const headingSelect = fonts.getByLabel("Heading font");
  const bodySelect = fonts.getByLabel("Body font");

  // The four families whose files have not shipped (O-S8-06) are offered
  // disabled with the coming-soon label instead of selectable, so no theme
  // can silently fall back from a choice the host cannot deliver.
  for (const family of PENDING_FONT_FAMILIES) {
    await expect(
      headingSelect.locator(`option[value="${family}"]`),
    ).toBeDisabled();
    await expect(
      bodySelect.locator(`option[value="${family}"]`),
    ).toBeDisabled();
  }
  await expect(
    headingSelect.locator('option[value="bricolage-grotesque"]'),
  ).toBeEnabled();
  await expect(headingSelect.locator('option[value="dm-sans"]')).toBeEnabled();

  // Pairing the two delivered families restyles the live preview.
  await headingSelect.selectOption("dm-sans");
  await bodySelect.selectOption("bricolage-grotesque");
  const nameFont = await previewArticle(page)
    .locator(".spr-profile-name")
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(nameFont).toContain("DM Sans Variable");
  const pageFont = await previewArticle(page).evaluate(
    (element) => getComputedStyle(element).fontFamily,
  );
  expect(pageFont).toContain("Bricolage Grotesque Variable");

  // The pairing is one stored theme edit on both variants.
  const lightTypography = recordField(
    recordField(await storedTheme(page), "light"),
    "typography",
  );
  expect(lightTypography?.["headingFont"]).toBe("dm-sans");
  expect(lightTypography?.["headingFontAssetId"]).toBeUndefined();
  expect(lightTypography?.["bodyFont"]).toBe("bricolage-grotesque");
});

test("locks the scene phase and edits the day and night backdrops independently", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openEditor(page, state);
  const editor = page.getByTestId("backdrop-editor");

  // A locked night scene renders the dark variant's backdrop statically.
  await page.getByRole("button", { name: "Locked to Night" }).click();
  await expect(previewArticle(page)).toHaveCSS(
    "background-color",
    "rgb(34, 20, 16)",
  );
  let scene = await storedScene(page);
  expect(scene).toStrictEqual({ timing: "locked", phase: "night" });

  // Editing the night backdrop restyles the live preview immediately.
  await editor.getByRole("button", { name: "Night", exact: true }).click();
  await editor.getByLabel("Backdrop type").selectOption("gradient");
  await editor.getByLabel("Gradient angle").fill("90");
  await expect(previewArticle(page)).toHaveCSS(
    "background-image",
    /linear-gradient\(90deg, rgb\(34, 20, 16\), rgb\(34, 20, 16\)\)/u,
  );

  // Day edits change the light slot only: the locked night preview holds.
  await editor.getByRole("button", { name: "Day", exact: true }).click();
  await editor.getByLabel("Backdrop type").selectOption("gradient");
  await editor.getByLabel("Gradient angle").fill("90");
  await expect(previewArticle(page)).toHaveCSS(
    "background-image",
    /linear-gradient\(90deg, rgb\(34, 20, 16\), rgb\(34, 20, 16\)\)/u,
  );
  const dayBackdrop = await storedTheme(page);
  const light = recordField(dayBackdrop, "light");
  const dayBackdropValues = recordField(light, "backdrop");
  expect(dayBackdropValues).toEqual(
    expect.objectContaining({ kind: "gradient", angle: 90 }),
  );

  // Following the visitor clock replaces the lock; the preview keeps
  // rendering the current phase while the stored policy switches.
  await page.getByRole("button", { name: "Match visitor's time" }).click();
  scene = await storedScene(page);
  expect(scene).toStrictEqual({ timing: "visitor-local" });
  await expect(previewArticle(page)).toHaveAttribute(
    "data-spr-scene",
    /day|night/u,
  );

  // Without a scene the backdrop follows the theme's appearance mode again.
  await page.getByRole("button", { name: "Follow theme" }).click();
  scene = await storedScene(page);
  expect(scene).toBeUndefined();
  await expect(previewArticle(page)).toHaveCSS(
    "background-image",
    /linear-gradient\(90deg, rgb\(251, 238, 228\), rgb\(251, 238, 228\)\)/u,
  );
});

async function storedScene(
  page: Page,
): Promise<Record<string, unknown> | undefined> {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    `splashh:working-copy:v1:${OWNER_ID}:${PAGE_ID}`,
  );
  if (raw === null) {
    return undefined;
  }
  const parsed: unknown = JSON.parse(raw);
  const document = recordField(parsed, "document");
  const scene = document === undefined ? undefined : document["scene"];
  return isRecord(scene) ? scene : undefined;
}
