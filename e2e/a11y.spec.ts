import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { AxeBuilder } from "@axe-core/playwright";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { expect, test, type Browser, type Page } from "@playwright/test";

import {
  WEB_DIST_DIR,
  buildCompletedSession,
  buildTestSession,
  installWebApiRoutes,
  startWebDistServer,
  stopWebDistServer,
  type TestSession,
} from "./support/web-harness";

const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;

const WIDTH_SMALL = 320;
const WIDTH_MOBILE = 360;
const WIDTH_TABLET = 768;
const WIDTH_DESKTOP = 1280;
const RESPONSIVE_WIDTHS = [
  WIDTH_SMALL,
  WIDTH_MOBILE,
  WIDTH_TABLET,
  WIDTH_DESKTOP,
] as const;
const TEXT_SCALING_WIDTHS = [WIDTH_DESKTOP, WIDTH_MOBILE] as const;
const VIEWPORT_HEIGHT = 800;
const ZOOM_400_WIDTH = 320;
const ZOOM_400_HEIGHT = 180;
const ZOOM_400_SCALE = 4;
const GZIP_LEVEL = 9;
const REDUCED_MOTION_MAX_SECONDS = 0.001;
const OVERFLOW_TOLERANCE_PX = 1;
const MIN_FOCUS_OUTLINE_PX = 2;
const TEXT_PREVIEW_LENGTH = 24;
const AXE_MATRIX_TIMEOUT_MS = 90_000;

interface RouteScenario {
  readonly name: string;
  readonly path: string;
  readonly session: TestSession | null;
  readonly readyHeading: string;
}

const SIGN_IN_SCENARIO: RouteScenario = {
  name: "sign-in",
  path: routes.app.signIn(),
  session: null,
  readyHeading: `Sign in to ${site.name}`,
};

const HOME_SCENARIO: RouteScenario = {
  name: "home",
  path: routes.app.home(),
  session: buildCompletedSession(),
  readyHeading: `Welcome to ${site.name}`,
};

const ONBOARDING_SCENARIO: RouteScenario = {
  name: "onboarding",
  path: routes.app.onboarding(),
  session: buildTestSession({
    onboardingStep: "slug",
    onboardingCompletedAt: null,
  }),
  readyHeading: "Set up your page",
};

const SETTINGS_SCENARIO: RouteScenario = {
  name: "settings",
  path: routes.app.settings(),
  session: buildCompletedSession(),
  readyHeading: "Account settings",
};

const MEDIA_SCENARIO: RouteScenario = {
  name: "media",
  path: routes.app.media(),
  session: buildCompletedSession(),
  readyHeading: "Media",
};

const APP_SCENARIOS: readonly RouteScenario[] = [
  SIGN_IN_SCENARIO,
  {
    name: "sign-up",
    path: routes.app.signUp(),
    session: null,
    readyHeading: `Create your ${site.name} account`,
  },
  {
    name: "consent",
    path: routes.app.consent(),
    session: buildTestSession({ consentRequired: true }),
    readyHeading: "Confirm age and legal terms",
  },
  HOME_SCENARIO,
  ONBOARDING_SCENARIO,
  MEDIA_SCENARIO,
  SETTINGS_SCENARIO,
];

const ZOOM_SCENARIOS: readonly RouteScenario[] = [
  SIGN_IN_SCENARIO,
  HOME_SCENARIO,
  ONBOARDING_SCENARIO,
  MEDIA_SCENARIO,
  SETTINGS_SCENARIO,
];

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

async function setThemeCookie(
  page: Page,
  mode: "light" | "dark",
): Promise<void> {
  await page.context().addCookies([
    {
      name: site.theme.cookieName,
      value: mode,
      url: webBaseUrl,
    },
  ]);
}

async function openScenario(
  page: Page,
  scenario: RouteScenario,
  theme: "light" | "dark",
): Promise<void> {
  await setThemeCookie(page, theme);
  await installWebApiRoutes(page, webBaseUrl, scenario.session);
  await page.goto(`${webBaseUrl}${scenario.path}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(
    page.getByRole("heading", { level: 1, name: scenario.readyHeading }),
  ).toBeVisible();
}

async function assertNoBlockingAxeViolations(
  page: Page,
  contextLabel: string,
): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags([...WCAG_TAGS])
    .analyze();
  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "critical" || violation.impact === "serious",
  );
  expect(
    blocking,
    `Critical/serious axe violations in ${contextLabel}: ${JSON.stringify(blocking)}`,
  ).toEqual([]);
}

async function assertNoHorizontalOverflow(
  page: Page,
  label: string,
): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow at ${label}: scrollWidth=${String(metrics.scrollWidth)} > innerWidth=${String(metrics.innerWidth)}`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function assertInteractiveControlsWithinViewport(
  page: Page,
  label: string,
): Promise<void> {
  const clipped = await page.evaluate(
    ({ tolerance, previewLen }) => {
      const viewportWidth = window.innerWidth;
      const elements = Array.from(
        document.querySelectorAll<HTMLElement>(
          "h1, button:not([hidden]), a:not(.sr-only), input:not([type='hidden']), [role='tab']",
        ),
      );
      const bad: string[] = [];
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        if (rect.left < -tolerance || rect.right > viewportWidth + tolerance) {
          const text = (
            el.textContent ??
            el.getAttribute("aria-label") ??
            el.tagName
          ).trim();
          bad.push(
            `${el.tagName}(${text.slice(0, previewLen)}): [${String(Math.round(rect.left))}, ${String(Math.round(rect.right))}] vs ${String(viewportWidth)}`,
          );
        }
      }
      return bad;
    },
    { tolerance: OVERFLOW_TOLERANCE_PX, previewLen: TEXT_PREVIEW_LENGTH },
  );
  expect(clipped, `Clipped elements at ${label}`).toEqual([]);
}

async function measurePageLoadBudgets(
  browser: Browser,
  scenario: RouteScenario,
): Promise<{
  readonly jsBytes: number;
  readonly cssBytes: number;
  readonly fontBytes: number;
}> {
  const context = await browser.newContext();
  const page = await context.newPage();
  let jsBytes = 0;
  let cssBytes = 0;
  let fontBytes = 0;
  const pendingReads: Promise<void>[] = [];

  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (
      (type !== "script" && type !== "stylesheet" && type !== "font") ||
      !response.url().startsWith(webBaseUrl)
    ) {
      return;
    }
    const task = (async () => {
      const body = await response.body();
      if (type === "script") {
        jsBytes += gzipSync(body, { level: GZIP_LEVEL }).byteLength;
      } else if (type === "stylesheet") {
        cssBytes += gzipSync(body, { level: GZIP_LEVEL }).byteLength;
      } else {
        fontBytes += body.byteLength;
      }
    })();
    pendingReads.push(task);
  });

  await installWebApiRoutes(page, webBaseUrl, scenario.session);
  await page.goto(`${webBaseUrl}${scenario.path}`, {
    waitUntil: "networkidle",
  });
  await expect(
    page.getByRole("heading", { level: 1, name: scenario.readyHeading }),
  ).toBeVisible();
  await Promise.all(pendingReads);
  await context.close();

  return { jsBytes, cssBytes, fontBytes };
}

async function exerciseSettingsTabsAndDialog(
  page: Page,
  theme: "light" | "dark",
): Promise<void> {
  await page.getByRole("tab", { name: "Security" }).click();
  await expect(page.getByText("Phone Safari")).toBeVisible();
  await assertNoBlockingAxeViolations(page, `settings:security (${theme})`);

  await page.getByRole("tab", { name: "Data and privacy" }).click();
  const deleteTrigger = page.getByRole("button", {
    name: "Delete my account",
  });
  await expect(deleteTrigger).toBeVisible();
  await assertNoBlockingAxeViolations(page, `settings:data (${theme})`);

  await deleteTrigger.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await assertNoBlockingAxeViolations(
    page,
    `settings:delete-dialog (${theme})`,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(deleteTrigger).toBeFocused();
}

for (const theme of ["light", "dark"] as const) {
  test(`axe WCAG 2.2 AA passes across app routes and settings states in ${theme} mode`, async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "Full route axe matrix runs on desktop project",
    );
    test.setTimeout(AXE_MATRIX_TIMEOUT_MS);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    for (const scenario of APP_SCENARIOS) {
      await openScenario(page, scenario, theme);
      await assertNoBlockingAxeViolations(page, `${scenario.name} (${theme})`);
    }
    await exerciseSettingsTabsAndDialog(page, theme);
    expect(pageErrors).toEqual([]);
  });
}

async function verifyMobileDrawerAtWidth(
  page: Page,
  width: number,
): Promise<void> {
  await openScenario(page, HOME_SCENARIO, "dark");
  const trigger = page.getByRole("button", { name: "Open navigation" });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "Primary navigation" });
  await expect(drawer).toBeVisible();
  await assertNoHorizontalOverflow(page, `home-drawer@${String(width)}px`);
  await assertNoBlockingAxeViolations(page, `home-drawer@${String(width)}px`);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
}

test("responsive reflow passes at 320, 360, 768, and 1280px with mobile drawer accessibility", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Explicit width matrix runs once",
  );
  test.setTimeout(AXE_MATRIX_TIMEOUT_MS);

  for (const width of RESPONSIVE_WIDTHS) {
    await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
    for (const scenario of APP_SCENARIOS) {
      await openScenario(page, scenario, "light");
      const label = `${scenario.name}@${String(width)}px`;
      await assertNoHorizontalOverflow(page, label);
      await assertInteractiveControlsWithinViewport(page, label);
    }
    if (width < WIDTH_TABLET) {
      await verifyMobileDrawerAtWidth(page, width);
    }
  }
});

test("400% zoom reflow (1280x720 at 4x) and 200% text scaling pass without clipping or overflow", async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Zoom and text-scaling audit runs once",
  );
  test.setTimeout(AXE_MATRIX_TIMEOUT_MS);

  const zoomContext = await browser.newContext({
    viewport: { width: ZOOM_400_WIDTH, height: ZOOM_400_HEIGHT },
    deviceScaleFactor: ZOOM_400_SCALE,
  });
  const zoomPage = await zoomContext.newPage();

  for (const scenario of ZOOM_SCENARIOS) {
    await openScenario(zoomPage, scenario, "light");
    await assertNoHorizontalOverflow(zoomPage, `${scenario.name}@400%-zoom`);
    await assertInteractiveControlsWithinViewport(
      zoomPage,
      `${scenario.name}@400%-zoom`,
    );
  }
  await zoomContext.close();

  for (const width of TEXT_SCALING_WIDTHS) {
    const textContext = await browser.newContext({
      viewport: { width, height: VIEWPORT_HEIGHT },
    });
    const textPage = await textContext.newPage();
    for (const scenario of ZOOM_SCENARIOS) {
      await openScenario(textPage, scenario, "dark");
      await textPage.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      const label = `${scenario.name}@200%-text-${String(width)}px`;
      await assertNoHorizontalOverflow(textPage, label);
      await assertInteractiveControlsWithinViewport(textPage, label);
    }
    await textContext.close();
  }
});

test("forced-colors and reduced-motion preserve focus visibility and suppress transitions", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Media feature emulation runs once",
  );

  await page.emulateMedia({
    forcedColors: "active",
    reducedMotion: "reduce",
  });
  await openScenario(page, SIGN_IN_SCENARIO, "light");

  const mediaState = await page.evaluate(() => ({
    forcedColors: window.matchMedia("(forced-colors: active)").matches,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches,
  }));
  expect(mediaState).toStrictEqual({
    forcedColors: true,
    reducedMotion: true,
  });

  const button = page.getByRole("button", { name: "Continue with Google" });
  await button.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(button).toBeFocused();

  const styles = await button.evaluate((el) => {
    const computed = window.getComputedStyle(el);
    return {
      outlineStyle: computed.outlineStyle,
      outlineWidth: computed.outlineWidth,
      transitionDuration: computed.transitionDuration,
      animationDuration: computed.animationDuration,
    };
  });
  expect(styles.outlineStyle).not.toBe("none");
  expect(Number.parseFloat(styles.outlineWidth)).toBeGreaterThanOrEqual(
    MIN_FOCUS_OUTLINE_PX,
  );
  expect(Number.parseFloat(styles.transitionDuration)).toBeLessThanOrEqual(
    REDUCED_MOTION_MAX_SECONDS,
  );
  expect(Number.parseFloat(styles.animationDuration)).toBeLessThanOrEqual(
    REDUCED_MOTION_MAX_SECONDS,
  );

  await assertNoBlockingAxeViolations(page, "sign-in (forced-colors)");
});

test("cold-route Chromium transfer sizes stay under D223 config budgets", async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Cold-route budget measurement runs once",
  );

  const indexHtml = readFileSync(join(WEB_DIST_DIR, "index.html"), "utf8");
  expect(indexHtml).not.toContain("dev-gallery");

  const homeBudget = await measurePageLoadBudgets(browser, HOME_SCENARIO);
  const signInBudget = await measurePageLoadBudgets(browser, SIGN_IN_SCENARIO);

  const jsLimit =
    limits.budgets.initialDashboardJsKib * limits.budgets.kibBytes;
  const cssLimit = limits.budgets.initialCssKib * limits.budgets.kibBytes;
  const fontLimit = limits.budgets.initialFontsKib * limits.budgets.kibBytes;

  const BUDGET_DECIMALS = 2;
  testInfo.annotations.push({
    type: "budget",
    description: `Home cold load: JS ${(homeBudget.jsBytes / limits.budgets.kibBytes).toFixed(BUDGET_DECIMALS)} KiB / ${String(limits.budgets.initialDashboardJsKib)} KiB, CSS ${(homeBudget.cssBytes / limits.budgets.kibBytes).toFixed(BUDGET_DECIMALS)} KiB / ${String(limits.budgets.initialCssKib)} KiB, Fonts ${(homeBudget.fontBytes / limits.budgets.kibBytes).toFixed(BUDGET_DECIMALS)} KiB / ${String(limits.budgets.initialFontsKib)} KiB`,
  });

  expect(homeBudget.jsBytes).toBeGreaterThan(0);
  expect(homeBudget.cssBytes).toBeGreaterThan(0);
  expect(homeBudget.jsBytes).toBeLessThanOrEqual(jsLimit);
  expect(homeBudget.cssBytes).toBeLessThanOrEqual(cssLimit);
  expect(homeBudget.fontBytes).toBeLessThanOrEqual(fontLimit);

  expect(signInBudget.jsBytes).toBeLessThanOrEqual(jsLimit);
  expect(signInBudget.cssBytes).toBeLessThanOrEqual(cssLimit);
  expect(signInBudget.fontBytes).toBeLessThanOrEqual(fontLimit);
});
