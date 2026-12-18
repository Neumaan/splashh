import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { expect, test } from "@playwright/test";

import {
  applyComputedTextScale,
  collectColdRouteResources,
  DOUBLED_TEXT_SCALE,
  expectNoReflowOverflow,
  expectZeroAxeViolations,
  MATRIX_TIMEOUT_MS,
  MIN_TARGET_PX,
  PERCENT_SCALE,
  REFLOW_WIDTHS,
  resetInlineTextScale,
  VIEWPORT_HEIGHT,
} from "./support/marketing-audit";

const FIXTURE_ORIGIN = "http://localhost:4323";
const ACTION_TARGET = 48;
const TEXT_SELECTOR = "h1, main p, a, footer p";
const CONTROL_SELECTOR = "h1, main p, footer a, main a";
const STATES = [
  [
    "success",
    "Success",
    "You're all set",
    "Your request was completed successfully.",
  ],
  [
    "expired",
    "Expired link",
    "This link has expired",
    "Request a new link from the sender and try again.",
  ],
  [
    "used",
    "Already used",
    "This link was already used",
    "This link works only once. Request a new one if you still need it.",
  ],
  [
    "error",
    "Error",
    "Something went wrong",
    "We couldn't complete that request. Please try again in a moment.",
  ],
  [
    "rateLimited",
    "Too many attempts",
    "Please wait a moment",
    "There have been too many attempts. Try again in a little while.",
  ],
] as const;

for (const colorScheme of ["light", "dark"] as const) {
  for (const [state, label, title, description] of STATES) {
    test(`${state} renders readable catalog copy and reflows in ${colorScheme}`, async ({
      page,
    }) => {
      test.setTimeout(MATRIX_TIMEOUT_MS);
      await page.emulateMedia({ colorScheme });
      await page.goto(`${FIXTURE_ORIGIN}/${state}/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.getByText(label, { exact: true })).toBeVisible();
      await expect(page.getByText(description, { exact: true })).toBeVisible();
      for (const width of REFLOW_WIDTHS) {
        await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
        await expectNoReflowOverflow(
          page,
          CONTROL_SELECTOR,
          `${String(width)}px at ${String(PERCENT_SCALE)}% text`,
        );
        await applyComputedTextScale(
          page,
          TEXT_SELECTOR,
          DOUBLED_TEXT_SCALE,
          true,
        );
        await expectNoReflowOverflow(
          page,
          CONTROL_SELECTOR,
          `${String(width)}px at ${String(DOUBLED_TEXT_SCALE * PERCENT_SCALE)}% text`,
        );
        await resetInlineTextScale(page, TEXT_SELECTOR);
      }
      await expectZeroAxeViolations(page);
    });
  }
}

test("optional slots stay absent until supplied and the neutral shell is noindex", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/bare/`);
  await expect(page).toHaveTitle("Utility template fixture");
  await expect(page.locator("html")).toHaveAttribute(
    "lang",
    site.languages.default,
  );
  await expect(page.locator("html")).toHaveAttribute(
    "dir",
    site.languages.direction,
  );
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('meta[name="description"]')).toHaveCount(0);
  await expect(
    page.locator(
      "footer nav, footer a, main a, main #details, main #legal, main #report, header",
    ),
  ).toHaveCount(0);
  await expect(page.locator("footer")).toHaveText(`Made with ${site.name}`);
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await page.goto(`${FIXTURE_ORIGIN}/indexable/`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("public card retains the approved shape, typography and action target", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/success/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-size",
    "26px",
  );
  await expect(page.locator("main section")).toHaveCSS("border-radius", "28px");
  const action = page.getByRole("link", { name: "View fixture details" });
  expect(
    await action.evaluate((element) => element.getBoundingClientRect().height),
  ).toBeGreaterThanOrEqual(ACTION_TARGET);
  await expect(action).toHaveCSS("border-radius", "999px");
  for (const name of ["Fixture legal information", "Report this page"]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveCSS(
      "text-decoration-line",
      "underline",
    );
  }
});

test("action, legal and report destinations can be opened with Enter", async ({
  page,
}) => {
  const destinations = [
    ["View fixture details", "details", "Fixture slot content"],
    ["Fixture legal information", "legal", "Fixture legal destination"],
    ["Report this page", "report", "Fixture report destination"],
  ] as const;
  for (const [name, target, text] of destinations) {
    await page.goto(`${FIXTURE_ORIGIN}/success/`);
    await page.getByRole("link", { name, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/success/#${target}`);
    await expect(page.locator(`#${target}`)).toHaveText(text);
    await expect(page.locator(`#${target}`)).toBeVisible();
  }
});

test("supplied action, legal and report links work with keyboard and visible focus", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/expired/`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Rendered utility template test document.",
  );
  await expect(page.getByText("Fixture slot content")).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip to main content" });
  if (browserName === "webkit") {
    // Headless WebKit follows Safari's default Tab order, which skips links.
    await skip.focus();
  } else {
    await page.keyboard.press("Tab");
  }
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const links = [
    ["View fixture details", "#details"],
    ["Fixture legal information", "#legal"],
    ["Report this page", "#report"],
  ] as const;
  for (const [name, href] of links) {
    const link = page.getByRole("link", { name, exact: true });
    if (browserName === "webkit") {
      await link.focus();
    } else {
      await page.keyboard.press("Tab");
    }
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute("href", href);
    const metrics = await link.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return {
        height: bounds.height,
        width: bounds.width,
        outline: getComputedStyle(element).outlineStyle,
      };
    });
    expect(metrics.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(metrics.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(metrics.outline).toBe("solid");
  }
});

for (const [state] of STATES) {
  test(`${state} cold load ships zero JavaScript and stays within route budgets`, async ({
    page,
  }, testInfo) => {
    const { bytes, failures } = await collectColdRouteResources(
      page,
      `${FIXTURE_ORIGIN}/${state}/`,
      false,
    );
    expect(failures).toEqual([]);
    await expect(
      page.locator("script, astro-island, link[rel='modulepreload']"),
    ).toHaveCount(0);
    expect(bytes.script).toBe(0);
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
    await testInfo.attach("cold-route-bytes.json", {
      body: JSON.stringify(bytes),
      contentType: "application/json",
    });
    expect(await page.context().cookies()).toEqual([]);
    expect(
      await page.evaluate(() => ({
        local: localStorage.length,
        session: sessionStorage.length,
      })),
    ).toEqual({ local: 0, session: 0 });
  });
}
