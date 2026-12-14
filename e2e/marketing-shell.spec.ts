import { gzipSync } from "node:zlib";

import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Real-build shell contract (D219, D220, D224): working header/footer
 * destinations, approved-asset and verified-identity tags absent until the
 * blockers resolve, and an unknown route served as the built 404 document.
 */
test("marketing shell exposes metadata and working destinations", async ({
  page,
}) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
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

  expect(response?.status()).toBe(404);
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

test("the responsive menu opens, closes on Escape and keeps focus", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile menu assertion");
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
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  const skipSize = await skip.boundingBox();
  expect(skipSize?.height).toBeGreaterThanOrEqual(44);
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
    ).toBeGreaterThanOrEqual(44);
    expect(
      bounds?.width,
      (await control.textContent()) ?? "",
    ).toBeGreaterThanOrEqual(44);
  }
});

test("the shared theme cookie is applied without a flash", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await context.addCookies([
    {
      name: site.theme.cookieName,
      value: "dark",
      url: "http://localhost:4321",
    },
  ]);

  // Observe the earliest render frame, before waiting for bundled client code.
  await page.addInitScript(() => {
    function observeFrame(): void {
      if (document.body === null) {
        requestAnimationFrame(observeFrame);
        return;
      }
      document.documentElement.setAttribute(
        "data-test-first-frame-theme",
        document.documentElement.getAttribute("data-theme") ?? "missing",
      );
    }
    requestAnimationFrame(observeFrame);
  });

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
}) => {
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
      test.setTimeout(90_000);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      for (const width of [320, 360, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        const menu = page.locator("[data-site-menu]");
        if (await menu.isVisible()) await menu.locator("summary").click();
        for (const scale of [1, 2]) {
          // Doubled computed text is a simulation; actual browser zoom and
          // browser text-resizing acceptance still require release evidence.
          await page
            .locator("h1, h2, p, a, summary, header span")
            .evaluateAll((elements, factor) => {
              const sizes = elements.map((element) => {
                const style = getComputedStyle(element);
                return {
                  font: Number.parseFloat(style.fontSize),
                  line: Number.parseFloat(style.lineHeight),
                };
              });
              for (const [index, element] of elements.entries()) {
                const size = sizes[index];
                if (!(element instanceof HTMLElement) || size === undefined)
                  continue;
                element.style.fontSize = `${String(size.font * factor)}px`;
                element.style.lineHeight = `${String(size.line * factor)}px`;
              }
            }, scale);
          const overflow = await page.evaluate(() => {
            const viewport = document.documentElement.clientWidth;
            return {
              page: document.documentElement.scrollWidth > viewport,
              controls: [
                ...document.querySelectorAll(
                  "header a, summary, main a, footer a",
                ),
              ]
                .filter((element) => {
                  const bounds = element.getBoundingClientRect();
                  return (
                    bounds.width > 0 &&
                    (bounds.left < 0 ||
                      bounds.right > viewport ||
                      element.scrollWidth > element.clientWidth)
                  );
                })
                .map((element) => element.textContent?.trim()),
            };
          });
          expect(
            overflow,
            `${String(width)}px at ${String(scale * 100)}% text`,
          ).toEqual({ page: false, controls: [] });
          await page.locator("[style]").evaluateAll((elements) => {
            for (const element of elements) {
              if (element instanceof HTMLElement) {
                element.style.removeProperty("font-size");
                element.style.removeProperty("line-height");
              }
            }
          });
        }
        if (width === 320 || width === 1280) {
          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(axe.violations).toEqual([]);
        }
        if (await menu.isVisible()) await page.keyboard.press("Escape");
      }
    });
  }
}

test("cold marketing resources stay within configured initial budgets", async ({
  page,
}, testInfo) => {
  const bytes = { script: 0, stylesheet: 0, font: 0 };
  const graph: { url: string; kind: string; bytes: number }[] = [];
  const reads: Promise<void>[] = [];
  const failures: string[] = [];
  page.on("requestfailed", (request) => failures.push(request.url()));
  page.on("response", (response) => {
    if (!response.ok()) failures.push(response.url());
    const resource = response.request().resourceType();
    const mime = response.headers()["content-type"] ?? "";
    // A modulepreload may be classified as "other"; count it as JavaScript.
    const kind = /javascript/u.test(mime) ? "script" : resource;
    if (kind !== "script" && kind !== "stylesheet" && kind !== "font") return;
    reads.push(
      response.body().then((body) => {
        const size =
          kind === "font"
            ? body.byteLength
            : gzipSync(body, { level: 9 }).byteLength;
        bytes[kind] += size;
        graph.push({ url: response.url(), kind, bytes: size });
      }),
    );
  });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await Promise.all(reads);
  const inline = await page
    .locator("script:not([src])")
    .evaluateAll((scripts) =>
      scripts
        .filter(
          (script) => script.getAttribute("type") !== "application/ld+json",
        )
        .map((script) => script.textContent ?? "")
        .join("\n"),
    );
  if (inline.length > 0)
    bytes.script += gzipSync(inline, { level: 9 }).byteLength;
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
