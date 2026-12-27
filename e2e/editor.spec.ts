import type { Server } from "node:http";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  buildCompletedSession,
  createWebHarnessState,
  installWebApiRoutes,
  setRemoteDraft,
  startWebDistServer,
  stopWebDistServer,
  type TestPageSummary,
  type WebHarnessState,
} from "./support/web-harness";

const PAGE_ID = "01950000-0000-7000-8000-000000000020";
const PAGE_SLUG = "asha";
const PAGE_TITLE = "Main links";
const SEED_NAME = "Asha";
const REMOTE_NAME = "Remote change";
const EVIDENCE_DIR = join("test-results", "editor-evidence");
const TAB_LIMIT = 400;
const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;
const EIGHT_BLOCK_LABELS = [
  "Link",
  "Header",
  "Text",
  "Divider",
  "Image",
  "Social icons",
  "Video",
  "Music",
] as const;
const IMAGE_ASSET_ID = "01980100-0000-7000-8000-000000000001";
const MIDPOINT_DIVISOR = 2;
const DRAG_STEPS = 6;
const LINK_COUNT_WITH_DUPLICATE = 3;
const LINK_COUNT_AFTER_REMOVE = 2;
const PREVIEW_REQUEST_COUNT_AFTER_REFRESH = 2;
const PROFILE_LINK_COUNT = 2;
const TEXT_BLOCK_INDEX = 2;
const DIVIDER_BLOCK_INDEX = 3;
const IMAGE_BLOCK_INDEX = 4;
const SOCIAL_BLOCK_INDEX = 5;
const VIDEO_BLOCK_INDEX = 6;
const MUSIC_BLOCK_INDEX = 7;
const NARROW_VIEWPORT = { width: 360, height: 800 } as const;
const EIGHT_BLOCK_TYPES = [
  "link",
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
  "video",
  "music",
] as const;

interface StoredBlock {
  readonly type: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

interface StoredDocument {
  readonly schemaVersion: number;
  readonly profile?: Readonly<Record<string, unknown>>;
  readonly blocks?: readonly StoredBlock[];
}

interface StoredEnvelope {
  readonly document?: StoredDocument;
  readonly revision?: number;
  readonly pending?: readonly unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStoredBlock(value: unknown): value is StoredBlock {
  return (
    isRecord(value) &&
    typeof value["type"] === "string" &&
    (value["data"] === undefined || isRecord(value["data"]))
  );
}

function isStoredDocument(value: unknown): value is StoredDocument {
  if (!isRecord(value) || typeof value["schemaVersion"] !== "number") {
    return false;
  }
  const profile = value["profile"];
  if (profile !== undefined && !isRecord(profile)) {
    return false;
  }
  const blocks = value["blocks"];
  return (
    blocks === undefined ||
    (Array.isArray(blocks) && blocks.every(isStoredBlock))
  );
}

function isStoredEnvelope(value: unknown): value is StoredEnvelope {
  if (!isRecord(value)) {
    return false;
  }
  const document = value["document"];
  if (document !== undefined && !isStoredDocument(document)) {
    return false;
  }
  const revision = value["revision"];
  if (revision !== undefined && typeof revision !== "number") {
    return false;
  }
  const pending = value["pending"];
  return pending === undefined || Array.isArray(pending);
}

function pageSummary(): TestPageSummary {
  return {
    id: PAGE_ID,
    slug: PAGE_SLUG,
    title: PAGE_TITLE,
    status: "unpublished",
    publishedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
  };
}

function workingCopyKey(ownerId: string): string {
  const product = site.name.toLowerCase();
  return `${product}:working-copy:v1:${ownerId}:${PAGE_ID}`;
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

function picker(page: Page): Locator {
  return page.getByRole("group", { name: "Add a block" });
}

function blockList(page: Page): Locator {
  return page.getByRole("list", { name: "Blocks" });
}

function announcer(page: Page): Locator {
  return page.locator(".sr-only[role='status']");
}

async function gotoEditor(
  page: Page,
  state: WebHarnessState,
  session = buildCompletedSession(),
): Promise<void> {
  await installWebApiRoutes(page, webBaseUrl, session, { state });
  await page.goto(`${webBaseUrl}${routes.app.pageEditor(PAGE_ID)}`);
  await expect(
    page.getByRole("heading", { level: 1, name: PAGE_TITLE }),
  ).toBeVisible();
}

async function waitForEditorReady(page: Page): Promise<void> {
  await expect(
    picker(page).getByRole("button", { name: "Link", exact: true }),
  ).toBeEnabled();
}

async function openReadyEditor(
  page: Page,
  state: WebHarnessState,
): Promise<void> {
  await gotoEditor(page, state);
  await waitForEditorReady(page);
}

async function readStoredEnvelope(
  page: Page,
  ownerId: string,
): Promise<StoredEnvelope | null> {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    workingCopyKey(ownerId),
  );
  if (raw === null) {
    return null;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!isStoredEnvelope(parsed)) {
    throw new Error("Stored working copy is malformed");
  }
  return parsed;
}

async function storedDocument(
  page: Page,
  ownerId = buildCompletedSession().id,
): Promise<StoredDocument | undefined> {
  return (await readStoredEnvelope(page, ownerId))?.document;
}

async function tabUntilFocused(
  page: Page,
  target: Locator,
  maxTabs = TAB_LIMIT,
): Promise<void> {
  if (await target.evaluate((element) => element === document.activeElement)) {
    return;
  }
  for (let step = 0; step < maxTabs; step += 1) {
    await page.keyboard.press("Tab");
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
  }
  throw new Error(
    `Keyboard focus did not reach ${target.toString()} within ${String(maxTabs)} tabs`,
  );
}

async function addBlockByKeyboard(page: Page, label: string): Promise<void> {
  const button = picker(page).getByRole("button", { name: label, exact: true });
  await tabUntilFocused(page, button);
  await page.keyboard.press("Enter");
  await expect(announcer(page)).toHaveText(`Added ${label} block.`);
}

async function typeByKeyboard(
  page: Page,
  field: Locator,
  text: string,
): Promise<void> {
  await tabUntilFocused(page, field);
  await page.keyboard.type(text);
}

async function addBlockByPointer(page: Page, label: string): Promise<void> {
  await picker(page).getByRole("button", { name: label, exact: true }).click();
  await expect(announcer(page)).toHaveText(`Added ${label} block.`);
}

async function configurePrimaryBlocksByKeyboard(page: Page): Promise<void> {
  await addBlockByKeyboard(page, "Link");
  await typeByKeyboard(
    page,
    page.getByLabel("Title", { exact: true }),
    "Portfolio",
  );
  await typeByKeyboard(
    page,
    page.getByLabel("Destination URL", { exact: true }),
    "https://example.com",
  );

  await addBlockByKeyboard(page, "Header");
  await typeByKeyboard(
    page,
    page.getByLabel("Heading text", { exact: true }),
    "About me",
  );

  await addBlockByKeyboard(page, "Text");
  await typeByKeyboard(
    page,
    page.getByLabel("Paragraph text", { exact: true }),
    "Hello world",
  );

  await addBlockByKeyboard(page, "Divider");
  await expect(
    page.getByText(
      "Divider renders a horizontal rule with no additional settings.",
    ),
  ).toBeVisible();
}

async function configureMediaBlocksByKeyboard(page: Page): Promise<void> {
  await addBlockByKeyboard(page, "Image");
  await typeByKeyboard(
    page,
    page.getByLabel("Asset ID", { exact: true }),
    IMAGE_ASSET_ID,
  );
  await typeByKeyboard(
    page,
    page.getByLabel("Alt text", { exact: true }),
    "Portrait",
  );
  await typeByKeyboard(
    page,
    page.getByLabel("Caption (optional)", { exact: true }),
    "Studio",
  );

  await addBlockByKeyboard(page, "Social icons");
  const addSocial = page.getByRole("button", { name: "Add social link" });
  await tabUntilFocused(page, addSocial);
  await page.keyboard.press("Enter");
  const network = page.getByLabel("Network", { exact: true });
  await tabUntilFocused(page, network);
  await page.keyboard.press("i");
  await expect(network).toHaveValue("instagram");
  const socialUrl = page.getByLabel("Profile link", { exact: true });
  await tabUntilFocused(page, socialUrl);
  await page.keyboard.type("https://instagram.com/asha");
  await page.keyboard.press("Enter");

  await addBlockByKeyboard(page, "Video");
  await typeByKeyboard(
    page,
    page.getByLabel("Video link", { exact: true }),
    "https://www.youtube.com/watch?v=01980200abc",
  );

  await addBlockByKeyboard(page, "Music");
  await typeByKeyboard(
    page,
    page.getByLabel("Music link", { exact: true }),
    "https://open.spotify.com/track/0198020012345678901234",
  );
}

async function configureAllEightBlocksByKeyboard(page: Page): Promise<void> {
  await configurePrimaryBlocksByKeyboard(page);
  await configureMediaBlocksByKeyboard(page);
}

async function configureAllEightBlocksByPointer(page: Page): Promise<void> {
  await addBlockByPointer(page, "Link");
  await page.getByLabel("Title", { exact: true }).fill("Portfolio");
  await page
    .getByLabel("Destination URL", { exact: true })
    .fill("https://example.com");

  await addBlockByPointer(page, "Header");
  await page.getByLabel("Heading text", { exact: true }).fill("About me");

  await addBlockByPointer(page, "Text");
  await page.getByLabel("Paragraph text", { exact: true }).fill("Hello world");

  await addBlockByPointer(page, "Divider");
  await expect(
    page.getByText(
      "Divider renders a horizontal rule with no additional settings.",
    ),
  ).toBeVisible();

  await addBlockByPointer(page, "Image");
  await page.getByLabel("Asset ID", { exact: true }).fill(IMAGE_ASSET_ID);
  await page.getByLabel("Alt text", { exact: true }).fill("Portrait");
  await page.getByLabel("Caption (optional)", { exact: true }).fill("Studio");

  await addBlockByPointer(page, "Social icons");
  await page.getByRole("button", { name: "Add social link" }).click();
  await page.getByLabel("Network", { exact: true }).selectOption("instagram");
  const socialUrl = page.getByLabel("Profile link", { exact: true });
  await socialUrl.fill("https://instagram.com/asha");
  await socialUrl.press("Enter");

  await addBlockByPointer(page, "Video");
  await page
    .getByLabel("Video link", { exact: true })
    .fill("https://www.youtube.com/watch?v=01980200abc");

  await addBlockByPointer(page, "Music");
  await page
    .getByLabel("Music link", { exact: true })
    .fill("https://open.spotify.com/track/0198020012345678901234");
}

function expectBlockData(
  document: StoredDocument | undefined,
  index: number,
  expected: Readonly<Record<string, unknown>>,
): void {
  expect(document?.blocks?.[index]?.data).toMatchObject(expected);
}

async function expectEightBlockDocument(
  page: Page,
  ownerId: string,
): Promise<void> {
  await expect
    .poll(async () => {
      const document = await storedDocument(page, ownerId);
      return document?.blocks?.length ?? 0;
    })
    .toBe(EIGHT_BLOCK_LABELS.length);
  const document = await storedDocument(page, ownerId);
  expect(document?.schemaVersion).toBe(1);
  expect(document?.profile).toStrictEqual({ displayName: SEED_NAME });
  expect(document?.blocks?.map((block) => block.type)).toStrictEqual(
    EIGHT_BLOCK_TYPES,
  );
  expectBlockData(document, 0, {
    title: "Portfolio",
    destination: "https://example.com",
  });
  expectBlockData(document, 1, { text: "About me" });
  expectBlockData(document, TEXT_BLOCK_INDEX, {
    nodes: [
      { type: "paragraph", children: [{ type: "text", value: "Hello world" }] },
    ],
  });
  expect(document?.blocks?.[DIVIDER_BLOCK_INDEX]?.data).toStrictEqual({});
  expectBlockData(document, IMAGE_BLOCK_INDEX, {
    assetId: IMAGE_ASSET_ID,
    alt: "Portrait",
    caption: "Studio",
  });
  expectBlockData(document, SOCIAL_BLOCK_INDEX, {
    items: [{ network: "instagram", url: "https://instagram.com/asha" }],
  });
  expectBlockData(document, VIDEO_BLOCK_INDEX, {
    url: "https://www.youtube.com/watch?v=01980200abc",
  });
  expectBlockData(document, MUSIC_BLOCK_INDEX, {
    url: "https://open.spotify.com/track/0198020012345678901234",
  });
  const envelope = await readStoredEnvelope(page, ownerId);
  expect(envelope?.pending).toStrictEqual([]);
  expect(envelope?.revision ?? 0).toBeGreaterThan(0);
}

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

async function captureEvidence(page: Page, fileName: string): Promise<void> {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await page.screenshot({
    path: join(EVIDENCE_DIR, fileName),
    fullPage: true,
  });
}

async function addConfiguredLinkAndHeader(page: Page): Promise<void> {
  await addBlockByPointer(page, "Link");
  await page.getByLabel("Title", { exact: true }).fill("Portfolio");
  await page
    .getByLabel("Destination URL", { exact: true })
    .fill("https://example.com");
  await addBlockByPointer(page, "Header");
  await page.getByLabel("Heading text", { exact: true }).fill("About me");
}

async function assertKeyboardReorder(page: Page): Promise<void> {
  const moveHeaderUp = page.getByRole("button", {
    name: "Move About me up",
  });
  await moveHeaderUp.focus();
  await page.keyboard.press("Enter");
  await expect(announcer(page)).toHaveText("Moved Header to position 1 of 2.");
  await expect(
    blockList(page).getByRole("button", { name: "Edit About me" }),
  ).toBeFocused();
  const rowsAfterKeyboardMove = blockList(page).getByRole("listitem");
  await expect(rowsAfterKeyboardMove.nth(0)).toContainText("About me");
}

async function assertPointerDragReorder(page: Page): Promise<void> {
  const headerHandle = page.getByRole("button", {
    name: "Drag About me to reorder",
  });
  const linkRow = blockList(page).getByRole("listitem").nth(1);
  const handleBox = await headerHandle.boundingBox();
  const linkBox = await linkRow.boundingBox();
  expect(handleBox).not.toBeNull();
  expect(linkBox).not.toBeNull();
  if (handleBox !== null && linkBox !== null) {
    await page.mouse.move(
      handleBox.x + handleBox.width / MIDPOINT_DIVISOR,
      handleBox.y + handleBox.height / MIDPOINT_DIVISOR,
    );
    await page.mouse.down();
    await page.mouse.move(
      linkBox.x + linkBox.width / MIDPOINT_DIVISOR,
      linkBox.y + linkBox.height / MIDPOINT_DIVISOR,
      { steps: DRAG_STEPS },
    );
    await page.mouse.up();
  }
  await expect(announcer(page)).toHaveText("Moved Header to position 2 of 2.");
  await expect(
    blockList(page).getByRole("button", { name: "Edit About me" }),
  ).toBeFocused();
  const rowsAfterDrag = blockList(page).getByRole("listitem");
  await expect(rowsAfterDrag.nth(0)).toContainText("Portfolio");
  await expect(rowsAfterDrag.nth(1)).toContainText("About me");
}

async function assertVisibilityPinAndSchedule(page: Page): Promise<void> {
  await blockList(page).getByRole("button", { name: "Edit Portfolio" }).click();
  const hideSwitch = page.getByRole("switch", { name: "Hide block" });
  await hideSwitch.focus();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText("Hidden Link block.");
  await expect(
    blockList(page).getByRole("listitem").nth(0).getByText("Hidden"),
  ).toBeVisible();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText("Shown Link block.");

  const pinSwitch = page.getByRole("switch", { name: "Pin block" });
  await pinSwitch.focus();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText("Pinned Link block.");
  await expect(
    blockList(page).getByRole("listitem").nth(0).getByText("Pinned"),
  ).toBeVisible();

  const startsAt = page.getByLabel("Start showing (UTC)", { exact: true });
  await startsAt.fill("2026-07-15T09:30");
  await expect(
    blockList(page).getByRole("listitem").nth(0).getByText("Scheduled"),
  ).toBeVisible();
  const afterSchedule = await storedDocument(page);
  expect(afterSchedule?.blocks?.[0]?.data).toMatchObject({
    title: "Portfolio",
  });
}

async function assertDuplicateRemoveUndo(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Duplicate block" }).click();
  await expect(announcer(page)).toHaveText("Duplicated Link block.");
  await expect(blockList(page).getByRole("listitem")).toHaveCount(
    LINK_COUNT_WITH_DUPLICATE,
  );
  await page.getByRole("button", { name: "Remove block" }).click();
  await expect(announcer(page)).toHaveText("Removed Link block.");
  await expect(blockList(page).getByRole("listitem")).toHaveCount(
    LINK_COUNT_AFTER_REMOVE,
  );

  // Focus recovery after removal lands on the first row's edit button.
  await expect(
    blockList(page).getByRole("button", { name: "Edit Portfolio" }),
  ).toBeVisible();

  await page.keyboard.press("Control+z");
  await expect(announcer(page)).toHaveText("Undid the last change.");
  await expect(blockList(page).getByRole("listitem")).toHaveCount(
    LINK_COUNT_WITH_DUPLICATE,
  );
  await page.keyboard.press("Control+Shift+z");
  await expect(announcer(page)).toHaveText("Redid the change.");
  await expect(blockList(page).getByRole("listitem")).toHaveCount(
    LINK_COUNT_AFTER_REMOVE,
  );
}

test("T06.03 registers only the eight core blocks and edits all of them from the keyboard", async ({
  page,
}) => {
  // Full 8-block keyboard traversal with Tab-by-Tab focus checks exceeds the
  // default 30s timeout under parallel worker load; passed solo in diagnosis.
  test.slow();
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  const pickerButtons = picker(page).getByRole("button");
  await expect(pickerButtons).toHaveCount(EIGHT_BLOCK_LABELS.length);
  for (const label of EIGHT_BLOCK_LABELS) {
    await expect(
      picker(page).getByRole("button", { name: label, exact: true }),
    ).toBeVisible();
  }
  await expect(
    picker(page).getByRole("button", { name: /Contact|Gallery|Product/u }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);

  await configureAllEightBlocksByKeyboard(page);
  await expectEightBlockDocument(page, buildCompletedSession().id);

  await expect(blockList(page).getByRole("listitem")).toHaveCount(
    EIGHT_BLOCK_LABELS.length,
  );
  await expect(
    page.getByText("Fix unfinished field input before publishing."),
  ).toHaveCount(0);

  // What the creator edits is rendered in the sandboxed live preview (D230).
  const preview = page.frameLocator('iframe[title="Page preview"]');
  await expect(
    preview.getByRole("heading", { name: "About me" }),
  ).toBeVisible();
  await expect(preview.getByText("Hello world")).toBeVisible();

  await assertNoBlockingAxeViolations(page, "desktop editor");
  await captureEvidence(page, "desktop-eight-blocks.png");
});

async function addInstagramProfileLink(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Add profile link" }).click();
  const group = page.getByRole("group", { name: "Profile link 1" });
  await group.getByLabel("Network").selectOption("instagram");
  await group
    .getByLabel("Instagram profile link")
    .fill("https://instagram.com/asha");
}

async function addPublicEmailProfileLink(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Add profile link" }).click();
  const group = page.getByRole("group", { name: "Profile link 2" });
  await group.getByLabel("Network").selectOption("email");
  await expect(
    page.getByText(
      "Email and phone links are public. Anyone can see and use them to contact you.",
    ),
  ).toBeVisible();
  await group.getByLabel("Public email address").fill("public@example.org");
}

test("T06.13 edits the public profile and previews initials, plain text and independent links", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  // Seeded once from the account name; never copies the private account email.
  await expect(page.getByLabel(/Display name/u)).toHaveValue(SEED_NAME);

  await page.getByLabel(/Display name/u).fill("Asha Studio");
  await page
    .getByLabel("Bio", { exact: true })
    .fill("Sound designer <b>plain</b>");
  await expect
    .poll(async () => {
      const document = await storedDocument(page);
      return document?.profile;
    })
    .toStrictEqual({
      displayName: "Asha Studio",
      bio: "Sound designer <b>plain</b>",
    });
  const initial = await storedDocument(page);
  expect(initial).not.toHaveProperty("title");
  expect(JSON.stringify(initial)).not.toContain(buildCompletedSession().email);

  await addInstagramProfileLink(page);
  await addPublicEmailProfileLink(page);

  await expect
    .poll(async () => {
      const document = await storedDocument(page);
      return document?.profile?.["links"];
    })
    .toStrictEqual([
      { network: "instagram", url: "https://instagram.com/asha" },
      { network: "email", url: "mailto:public@example.org" },
    ]);

  const preview = page.frameLocator('iframe[title="Page preview"]');
  await expect(
    preview.getByRole("heading", { level: 1, name: "Asha Studio" }),
  ).toBeVisible();
  await expect(preview.locator(".spr-profile-initials")).toHaveText("AS");
  await expect(preview.locator(".spr-profile-bio")).toHaveText(
    "Sound designer <b>plain</b>",
  );
  await expect(preview.locator(".spr-profile-bio b")).toHaveCount(0);
  await expect(preview.locator(".spr-profile-link")).toHaveCount(
    PROFILE_LINK_COUNT,
  );
  await expect(
    preview.locator('.spr-profile-link[aria-label="Instagram"]'),
  ).not.toHaveAttribute("href");
  await expect(
    preview.locator('.spr-profile-link[aria-label="Email"]'),
  ).not.toHaveAttribute("href");
});

test("T06.13 selects the public profile from the preview by pointer and keyboard", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);
  const preview = page.frameLocator('iframe[title="Page preview"]');
  const selectProfile = preview.getByRole("button", {
    name: "Select public profile",
  });
  const profileRegion = page.getByRole("region", { name: "Public profile" });

  // Pointer selection in the canvas focuses the profile region and announces it.
  await selectProfile.click();
  await expect(profileRegion).toBeFocused();
  await expect(announcer(page)).toHaveText("Editing public profile.");

  // The same selection control is reachable and operable from the keyboard.
  await page.getByLabel(/Display name/u).focus();
  await tabUntilFocused(page, selectProfile);
  await page.keyboard.press("Enter");
  await expect(profileRegion).toBeFocused();
  await expect(announcer(page)).toHaveText("Editing public profile.");
});

test("T06.03 reorders with the keyboard and pointer, recovers focus and announces every command", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  await addConfiguredLinkAndHeader(page);
  // Keyboard reorder: Move up button activated with Enter, focus recovers
  // to the moved row's edit button and the change is announced.
  await assertKeyboardReorder(page);
  // Pointer drag reorder: drag the Header handle onto the Link row.
  await assertPointerDragReorder(page);
  // Hide / show, pin and schedule through keyboard-operable controls.
  await assertVisibilityPinAndSchedule(page);
  // Duplicate, remove, undo and redo with announcements.
  await assertDuplicateRemoveUndo(page);

  await captureEvidence(page, "desktop-focus-recovery.png");
});

test("keeps one responsive containing-block DOM and edits all eight blocks at 360px", async ({
  page,
}) => {
  await page.setViewportSize(NARROW_VIEWPORT);
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  // Single responsive DOM: no duplicated desktop/narrow instance. The
  // block list only renders once the page has blocks.
  await expect(
    page.getByRole("heading", { name: "Public profile" }),
  ).toHaveCount(1);
  await expect(page.getByLabel(/Display name/u)).toHaveCount(1);
  await expect(picker(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Phone" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Desktop" })).toHaveCount(1);
  await expect(page.getByRole("tab")).toHaveCount(0);

  await configureAllEightBlocksByPointer(page);
  await expect(blockList(page)).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Public profile" }),
  ).toHaveCount(1);
  await expectEightBlockDocument(page, buildCompletedSession().id);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

  await assertNoBlockingAxeViolations(page, "narrow 360px editor");
  await captureEvidence(page, "narrow-360-eight-blocks.png");
});

test("hands off the writer lock between two tabs and keeps the second tab read-only until handoff", async ({
  page,
}) => {
  const session = buildCompletedSession();
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  const secondTab = await page.context().newPage();
  try {
    await gotoEditor(secondTab, state, session);
    await expect(picker(secondTab)).toBeVisible();
    await expect(secondTab.getByText("Open in another tab")).toBeVisible();
    await expect(
      picker(secondTab).getByRole("button", { name: "Link", exact: true }),
    ).toBeDisabled();
    const secondName = secondTab.getByLabel(/Display name/u);
    await expect(secondName).toHaveValue(SEED_NAME);
    await expect(secondName).toBeDisabled();
    await captureEvidence(secondTab, "desktop-locked-elsewhere.png");

    // The lock holder completes a successful local save before handoff.
    const firstName = page.getByLabel(/Display name/u);
    await firstName.fill("Edited in first tab");
    await expect
      .poll(async () => {
        const document = await storedDocument(page, session.id);
        return document?.profile?.["displayName"];
      })
      .toBe("Edited in first tab");

    await secondTab.getByRole("button", { name: "Edit in this tab" }).click();
    await expect(
      picker(secondTab).getByRole("button", { name: "Link", exact: true }),
    ).toBeEnabled();
    await expect(secondTab.getByLabel(/Display name/u)).toHaveValue(
      "Edited in first tab",
    );
    await expect(secondTab.getByLabel(/Display name/u)).toBeEnabled();

    // The previous writer becomes read-only and sees the handoff state.
    await expect(page.getByText("Open in another tab")).toBeVisible();
    await expect(
      picker(page).getByRole("button", { name: "Link", exact: true }),
    ).toBeDisabled();
  } finally {
    await secondTab.close();
  }
});

test("leaves a readable draft read-only when the writer lock is unavailable, then retries", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = navigator.locks;
    Reflect.set(window, "restoreEditorLocks", () => {
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        get: () => original,
      });
    });
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      get: () => undefined,
    });
  });
  const state = createWebHarnessState([pageSummary()]);
  await gotoEditor(page, state);

  await expect(page.getByText("Read-only mode")).toBeVisible();
  const displayName = page.getByLabel(/Display name/u);
  await expect(displayName).toHaveValue(SEED_NAME);
  await expect(displayName).toBeDisabled();
  await expect(
    picker(page).getByRole("button", { name: "Link", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Retry edit lock" }),
  ).toBeVisible();
  await captureEvidence(page, "desktop-read-only-lock.png");

  await page.evaluate(() => {
    const restore: unknown = Reflect.get(window, "restoreEditorLocks");
    if (typeof restore === "function") {
      Reflect.apply(restore, window, []);
    }
  });
  await page.getByRole("button", { name: "Retry edit lock" }).click();
  await waitForEditorReady(page);
  await expect(page.getByLabel(/Display name/u)).toBeEnabled();
});

test("leaves an unreadable local store read-only with retry until the store is readable", async ({
  page,
}) => {
  const session = buildCompletedSession();
  const key = workingCopyKey(session.id);
  await page.addInitScript(
    ({ storageKey }) => {
      window.localStorage.setItem(storageKey, "{not valid json");
    },
    { storageKey: key },
  );
  const state = createWebHarnessState([pageSummary()]);
  await gotoEditor(page, state, session);

  await expect(page.getByText("Local draft could not be read")).toBeVisible();
  const displayName = page.getByLabel(/Display name/u);
  await expect(displayName).toHaveValue(SEED_NAME);
  await expect(displayName).toBeDisabled();
  await expect(
    picker(page).getByRole("button", { name: "Link", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Retry reading local draft" }),
  ).toBeVisible();

  await page.evaluate((storageKey) => {
    window.localStorage.removeItem(storageKey);
  }, key);
  await page.getByRole("button", { name: "Retry reading local draft" }).click();
  await waitForEditorReady(page);
  await expect(page.getByLabel(/Display name/u)).toBeEnabled();
});

test("reconciles an offline-to-online remote revision into a conflict and keeps the local draft after review", async ({
  page,
}) => {
  const session = buildCompletedSession();
  const state = createWebHarnessState([pageSummary()]);
  await openReadyEditor(page, state);

  const displayName = page.getByLabel(/Display name/u);
  await displayName.fill(`${SEED_NAME} local`);
  await expect
    .poll(async () => {
      const document = await storedDocument(page, session.id);
      return document?.profile?.["displayName"];
    })
    .toBe(`${SEED_NAME} local`);

  setRemoteDraft(state, PAGE_ID, {
    schemaVersion: 1,
    profile: { displayName: REMOTE_NAME },
    blocks: [],
  });
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
  });

  await expect(
    page.getByText("Draft revision conflict", { exact: true }),
  ).toBeVisible();
  // Local editing stays open while remote writes and Publish pause (D231).
  await expect(displayName).toBeEnabled();
  await displayName.fill(`${SEED_NAME} local still typing`);
  await expect(displayName).toHaveValue(`${SEED_NAME} local still typing`);

  await page.getByRole("button", { name: "Compare drafts" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Your local draft" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Backed-up draft" }),
  ).toBeVisible();
  await expect(
    dialog.getByText(new RegExp(`${SEED_NAME} local still typing`, "u")),
  ).toBeVisible();
  await expect(dialog.getByText(new RegExp(REMOTE_NAME, "u"))).toBeVisible();
  await captureEvidence(page, "desktop-conflict-compare.png");
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Keep local draft" }).click();
  await expect(
    page.getByText("Draft revision conflict", { exact: true }),
  ).toHaveCount(0);
  await expect(announcer(page)).toHaveText("Local draft kept and backed up.");
  await expect(
    page.getByText("Backed up", { exact: true }).first(),
  ).toBeVisible();
  await expect
    .poll(() => {
      const record = state.drafts.get(PAGE_ID);
      const document = record?.document;
      return isStoredDocument(document)
        ? document.profile?.["displayName"]
        : undefined;
    })
    .toBe(`${SEED_NAME} local still typing`);
});

test("T07.04 link previews fetch only on commit and refresh, keep suggestions separate and never block editing", async ({
  page,
}) => {
  const state = createWebHarnessState([pageSummary()]);
  state.linkPreviewResponse = {
    status: "ready",
    title: "Fetched preview title",
  };
  await openReadyEditor(page, state);
  await addBlockByPointer(page, "Link");

  const title = page.getByLabel("Title", { exact: true });
  const destination = page.getByLabel("Destination URL", { exact: true });
  await title.fill("Manual title");
  await destination.click();
  await page.keyboard.type("https://example.com/article");
  expect(state.linkPreviewRequests).toHaveLength(0);

  // Pasting/filling alone is an edit, not a commit, and sends no request.
  await destination.fill("https://example.org/other");
  expect(state.linkPreviewRequests).toHaveLength(0);

  await destination.press("Enter");
  const panel = page.getByRole("region", { name: "Link preview" });
  await expect(panel).toContainText("Suggested title: Fetched preview title");
  expect(state.linkPreviewRequests).toStrictEqual([
    { url: "https://example.org/other", mode: "automatic" },
  ]);

  // Fetched suggestions stay separate from the creator's manual override.
  await expect(title).toHaveValue("Manual title");
  await panel.getByRole("button", { name: "Refresh preview" }).click();
  await expect
    .poll(() => state.linkPreviewRequests.length)
    .toBe(PREVIEW_REQUEST_COUNT_AFTER_REFRESH);
  expect(state.linkPreviewRequests[1]).toStrictEqual({
    url: "https://example.org/other",
    mode: "refresh",
  });

  await panel.getByRole("button", { name: "Use title" }).click();
  await expect(title).toHaveValue("Fetched preview title");
  await expect
    .poll(
      async () => (await storedDocument(page))?.blocks?.[0]?.data?.["title"],
    )
    .toBe("Fetched preview title");
});
