import { gzipSync } from "node:zlib";

import { AxeBuilder } from "@axe-core/playwright";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { expect, test, type Page } from "@playwright/test";

const FIXTURE_ORIGIN = "http://localhost:4323";
const SMALL_WIDTH = 320;
const MOBILE_WIDTH = 360;
const TABLET_WIDTH = 768;
const DESKTOP_WIDTH = 1280;
const WIDTHS = [
  SMALL_WIDTH,
  MOBILE_WIDTH,
  TABLET_WIDTH,
  DESKTOP_WIDTH,
] as const;
const HEIGHT = 800;
const GZIP_LEVEL = 9;
const MIN_TARGET = 44;
const ACTION_TARGET = 48;
const TEXT_SCALE = 2;
const MATRIX_TIMEOUT_MS = 90_000;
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

async function resizeText(page: Page): Promise<void> {
  const sizes = await page
    .locator("h1, main p, a, footer p")
    .evaluateAll((elements, scale) => {
      const metrics = elements.map((element) => ({
        font: Number.parseFloat(getComputedStyle(element).fontSize),
        line: Number.parseFloat(getComputedStyle(element).lineHeight),
      }));
      return elements.map((element, index) => {
        const metric = metrics[index];
        if (metric === undefined || !(element instanceof HTMLElement))
          throw new Error("Missing text metrics");
        element.style.fontSize = `${String(metric.font * scale)}px`;
        if (Number.isFinite(metric.line))
          element.style.lineHeight = `${String(metric.line * scale)}px`;
        return {
          before: metric.font,
          after: Number.parseFloat(getComputedStyle(element).fontSize),
        };
      });
    }, TEXT_SCALE);
  for (const size of sizes) expect(size.after).toBe(size.before * TEXT_SCALE);
}

async function expectReflow(page: Page): Promise<void> {
  const clipped = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return {
      overflow: document.documentElement.scrollWidth > width,
      elements: [...document.querySelectorAll("h1, main p, footer a, main a")]
        .filter((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.left < 0 || bounds.right > width;
        })
        .map((element) => element.textContent),
    };
  });
  expect(clipped).toEqual({ overflow: false, elements: [] });
}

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
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: HEIGHT });
        await expectReflow(page);
        await resizeText(page);
        await expectReflow(page);
        await page
          .locator("h1, main p, a, footer p")
          .evaluateAll((elements) => {
            for (const element of elements) element.removeAttribute("style");
          });
      }
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(axe.violations).toEqual([]);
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
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/expired/`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Rendered utility template test document.",
  );
  await expect(page.getByText("Fixture slot content")).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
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
    await page.keyboard.press("Tab");
    const link = page.getByRole("link", { name, exact: true });
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute("href", href);
    const metrics = await link.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      outline: getComputedStyle(element).outlineStyle,
    }));
    expect(metrics.height).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(metrics.outline).toBe("solid");
  }
});

for (const [state] of STATES) {
  test(`${state} cold load ships zero JavaScript and stays within route budgets`, async ({
    page,
  }, testInfo) => {
    const bytes = { script: 0, stylesheet: 0, font: 0 };
    const reads: Promise<void>[] = [];
    const failures: string[] = [];
    page.on("requestfailed", (request) => failures.push(request.url()));
    page.on("response", (response) => {
      if (!response.ok()) failures.push(response.url());
      const kind = response.request().resourceType();
      if (kind !== "script" && kind !== "stylesheet" && kind !== "font") return;
      reads.push(
        (async () => {
          const body = await response.body();
          bytes[kind] +=
            kind === "font"
              ? body.byteLength
              : gzipSync(body, { level: GZIP_LEVEL }).byteLength;
        })(),
      );
    });
    await page.goto(`${FIXTURE_ORIGIN}/${state}/`, {
      waitUntil: "networkidle",
    });
    await page.evaluate(() => document.fonts.ready);
    await Promise.all(reads);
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
