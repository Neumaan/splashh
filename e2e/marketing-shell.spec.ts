import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { expect, test, type Page } from "@playwright/test";

import {
  applyComputedTextScale,
  collectColdRouteResources,
  DESKTOP_WIDTH,
  expectNoReflowOverflow,
  expectZeroAxeViolations,
  MATRIX_TIMEOUT_MS,
  MIN_TARGET_PX,
  MOBILE_WIDTH,
  PERCENT_SCALE,
  REFLOW_WIDTHS,
  resetInlineTextScale,
  SMALL_WIDTH,
  TEXT_SCALES,
  VIEWPORT_HEIGHT,
} from "./support/marketing-audit";

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const TEXT_SELECTOR = "h1, h2, p, a, summary, header span";
const CONTROL_SELECTOR = "header a, summary, main a, footer a";

function observeFirstFrameTheme(): void {
  if (document.body === null) {
    requestAnimationFrame(observeFirstFrameTheme);
    return;
  }
  document.documentElement.setAttribute(
    "data-test-first-frame-theme",
    document.documentElement.getAttribute("data-theme") ?? "missing",
  );
}

async function checkViewportReflowAndAxe(
  page: Page,
  width: number,
): Promise<void> {
  await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
  const menu = page.locator("[data-site-menu]");
  if (await menu.isVisible()) await menu.locator("summary").click();
  for (const scale of TEXT_SCALES) {
    await applyComputedTextScale(page, TEXT_SELECTOR, scale);
    await expectNoReflowOverflow(
      page,
      CONTROL_SELECTOR,
      `${String(width)}px at ${String(scale * PERCENT_SCALE)}% text`,
    );
    await resetInlineTextScale(page, "[style]");
  }
  if (width === SMALL_WIDTH || width === DESKTOP_WIDTH) {
    await expectZeroAxeViolations(page);
  }
  if (await menu.isVisible()) await page.keyboard.press("Escape");
}

/**
 * Real-build shell contract (D219, D220, D224): working header/footer
 * destinations, approved-asset and verified-identity tags absent until the
 * blockers resolve, and 404/500 templates served inside the built shell.
 */
test("marketing shell exposes metadata and working destinations", async ({
  page,
}) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page.locator("html")).toHaveAttribute(
    "lang",
    site.languages.default,
  );
  await expect(page.locator("html")).toHaveAttribute(
    "dir",
    site.languages.direction,
  );
  await expect(page).toHaveTitle(site.name);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    site.name,
  );
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    "content",
    site.name,
  );
  await expect(
    page.locator('link[rel="canonical"], link[hreflang]'),
  ).toHaveCount(0);

  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    `${site.urls.app}/sign-in`,
  );
  await expect(
    footer.getByRole("link", { name: "Get started" }),
  ).toHaveAttribute("href", `${site.urls.app}/sign-up`);
  await expect(
    footer.getByRole("link", { name: "Contact support" }),
  ).toHaveAttribute("href", `mailto:${site.supportEmail}`);

  // No language switcher (D207) and no unapproved asset/identity tags.
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
  await expect(page.locator('link[rel="icon"]')).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(
    0,
  );
});

test("an unknown route returns the shell 404", async ({ page }) => {
  const response = await page.goto("/does-not-exist");

  expect(response?.status()).toBe(HTTP_NOT_FOUND);
  await expect(page).toHaveTitle(`Page not found · ${site.name}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator("footer")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await page
    .getByRole("main")
    .getByRole("link", { name: "Home", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/u);
  await expect(page).toHaveTitle(site.name);
});

test("the built 500 template renders inside the shell with noindex", async ({
  page,
}) => {
  // Proves the prerendered 500 template document; live Cloudflare Worker runtime
  // 500 status handling still requires Worker integration evidence.
  const response = await page.goto("/500.html");

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Something went wrong · ${site.name}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Something went wrong" }),
  ).toBeVisible();
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator("footer")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(
    page.getByRole("main").getByRole("link", { name: "Home", exact: true }),
  ).toHaveAttribute("href", "/");
});

test("the responsive menu opens, closes on Escape and keeps focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: MOBILE_WIDTH, height: VIEWPORT_HEIGHT });
  await page.goto("/");

  const menu = page.locator("[data-site-menu]");
  const summary = menu.locator("summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("open", "");
  await expect(menu.getByRole("link", { name: "Get started" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
});

test("keyboard users can skip the shell and use full-sized controls", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  if (browserName === "webkit") {
    // Headless WebKit follows Safari's default Tab order, which skips links.
    // Chromium and Firefox still prove the Tab-first path; here we prove the
    // focused skip link, its visible target/focus style and activation.
    await skip.focus();
  } else {
    await page.keyboard.press("Tab");
  }
  await expect(skip).toBeFocused();
  const skipSize = await skip.boundingBox();
  expect(skipSize?.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.getByRole("main")).toHaveCount(1);

  for (const control of await page
    .locator("header a, summary, footer a")
    .all()) {
    if (!(await control.isVisible())) continue;
    const bounds = await control.boundingBox();
    expect(
      bounds?.height,
      (await control.textContent()) ?? "",
    ).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(
      bounds?.width,
      (await control.textContent()) ?? "",
    ).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  }
});

test("the shared theme cookie is applied without a flash", async ({
  page,
  context,
  baseURL,
}) => {
  expect(baseURL).toBeDefined();
  await page.emulateMedia({ colorScheme: "light" });
  await context.addCookies([
    {
      name: site.theme.cookieName,
      value: "dark",
      url: baseURL ?? site.urls.marketing,
    },
  ]);

  // Observe the earliest render frame, before waiting for bundled client code.
  await page.addInitScript(observeFirstFrameTheme);

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
  await expect(page.locator("html")).toHaveAttribute(
    "data-test-first-frame-theme",
    "dark",
  );
});

test("system preference and sibling-tab cookie changes resynchronize", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "Headless WebKit keeps both pages visible and focused, so bringToFront cannot exercise real tab visibility/focus events; Chromium and Firefox cover this path.",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const sibling = await context.newPage();
  await sibling.goto("/");
  await sibling.bringToFront();
  await sibling.evaluate((name) => {
    document.cookie = `${name}=light; Path=/; SameSite=Lax`;
  }, site.theme.cookieName);
  await page.bringToFront();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme-mode",
    "light",
  );
  await sibling.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/", "/does-not-exist"] as const) {
    test(`${path} shell reflows with enlarged text and passes axe in ${colorScheme}`, async ({
      page,
    }) => {
      test.setTimeout(MATRIX_TIMEOUT_MS);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      for (const width of REFLOW_WIDTHS) {
        await checkViewportReflowAndAxe(page, width);
      }
    });
  }
}

test("cold marketing resources stay within configured initial budgets", async ({
  page,
}, testInfo) => {
  const { bytes, graph, failures } = await collectColdRouteResources(
    page,
    "/",
    true,
  );
  await testInfo.attach("marketing-cold-resource-graph.json", {
    body: JSON.stringify({ bytes, graph }),
    contentType: "application/json",
  });
  expect(failures).toEqual([]);
  expect(bytes.script).toBeLessThanOrEqual(
    limits.budgets.ordinaryMarketingJsKib * limits.budgets.kibBytes,
  );
  expect(bytes.stylesheet).toBeGreaterThan(0);
  expect(bytes.stylesheet).toBeLessThanOrEqual(
    limits.budgets.initialCssKib * limits.budgets.kibBytes,
  );
  expect(bytes.font).toBeLessThanOrEqual(
    limits.budgets.initialFontsKib * limits.budgets.kibBytes,
  );
});
