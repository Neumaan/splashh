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
  PERCENT_SCALE,
  REFLOW_WIDTHS,
  resetInlineTextScale,
  SMALL_WIDTH,
  TEXT_SCALES,
  VIEWPORT_HEIGHT,
} from "./support/marketing-audit";

const FIXTURE_ORIGIN = "http://localhost:4324";
const HTTP_OK = 200;
const MIN_SIGNUP_CTAS = 2;
const EXPECTED_BENEFIT_COUNT = 1;
const EXPECTED_STEP_COUNT = 3;
const EXPECTED_IMAGE_WIDTH = 800;
const EXPECTED_IMAGE_HEIGHT = 520;
const TEXT_SELECTOR = "h1, h2, h3, main p, main li, main a, main span";
const CONTROL_SELECTOR = "header a, summary, main a, footer a";

const FEATURE_AREAS = [
  {
    id: "pages",
    name: "Pages and customization",
    headline: "Pages and customization template",
    relatedNames: ["Newsletter", "Analytics"],
  },
  {
    id: "newsletter",
    name: "Newsletter",
    headline: "Newsletter template",
    relatedNames: ["Pages and customization", "Quizzes"],
  },
  {
    id: "quizzes",
    name: "Quizzes",
    headline: "Quizzes template",
    relatedNames: ["Newsletter", "Booking"],
  },
  {
    id: "booking",
    name: "Booking",
    headline: "Booking template",
    relatedNames: ["Pages and customization", "Analytics"],
  },
  {
    id: "analytics",
    name: "Analytics",
    headline: "Analytics template",
    relatedNames: ["Pages and customization", "Booking"],
  },
] as const;

async function checkViewportReflowAndAxe(
  page: Page,
  width: number,
): Promise<void> {
  await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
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
}

async function verifySizedLoadedImages(page: Page): Promise<void> {
  const images = await page.locator("main img").evaluateAll((elements) =>
    elements.map((element) => {
      if (!(element instanceof HTMLImageElement)) {
        throw new Error("Expected image element");
      }
      return {
        alt: element.getAttribute("alt"),
        widthAttr: Number(element.getAttribute("width")),
        heightAttr: Number(element.getAttribute("height")),
        complete: element.complete,
        naturalWidth: element.naturalWidth,
      };
    }),
  );
  expect(images.length).toBeGreaterThan(0);
  for (const img of images) {
    expect(img.alt?.trim().length).toBeGreaterThan(0);
    expect(img.widthAttr).toBe(EXPECTED_IMAGE_WIDTH);
    expect(img.heightAttr).toBe(EXPECTED_IMAGE_HEIGHT);
    expect(img.complete).toBe(true);
    expect(img.naturalWidth).toBeGreaterThan(0);
  }
}

test("features overview links to sign-up and all five detail pages with metadata", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/features/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Features · ${site.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/features`,
  );
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Feature templates for every creator workflow",
    }),
  ).toBeVisible();

  const signUpHref = `${site.urls.app}/sign-up`;
  const signUpLinks = page
    .getByRole("main")
    .getByRole("link", { name: "Get started" });
  expect(await signUpLinks.count()).toBeGreaterThanOrEqual(MIN_SIGNUP_CTAS);
  for (const link of await signUpLinks.all()) {
    await expect(link).toHaveAttribute("href", signUpHref);
  }

  for (const area of FEATURE_AREAS) {
    const exploreLink = page
      .getByRole("main")
      .getByRole("link", { name: `Explore ${area.name}` });
    await expect(exploreLink).toHaveAttribute("href", `/features/${area.id}/`);
  }

  await verifySizedLoadedImages(page);
});

test("built sitemap includes features overview and all five detail pages", async ({
  request,
}) => {
  const indexResponse = await request.get(
    `${FIXTURE_ORIGIN}/sitemap-index.xml`,
  );
  expect(indexResponse.status()).toBe(HTTP_OK);
  const indexXml = await indexResponse.text();
  expect(indexXml).toContain(`${site.urls.marketing}/sitemap-0.xml`);

  const sitemapResponse = await request.get(`${FIXTURE_ORIGIN}/sitemap-0.xml`);
  expect(sitemapResponse.status()).toBe(HTTP_OK);
  const sitemapXml = await sitemapResponse.text();

  expect(sitemapXml).toContain(`<loc>${site.urls.marketing}/features/</loc>`);
  for (const area of FEATURE_AREAS) {
    expect(sitemapXml).toContain(
      `<loc>${site.urls.marketing}/features/${area.id}/</loc>`,
    );
  }
  expect(sitemapXml).not.toContain("/features/minimal/");
});

for (const area of FEATURE_AREAS) {
  test(`${area.id} detail template renders sections, metadata, sized visual, and working related links`, async ({
    page,
  }) => {
    const response = await page.goto(`${FIXTURE_ORIGIN}/features/${area.id}/`);

    expect(response?.status()).toBe(HTTP_OK);
    await expect(page).toHaveTitle(`${area.name} · ${site.name}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${site.urls.marketing}/features/${area.id}`,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: area.headline }),
    ).toBeVisible();

    const main = page.getByRole("main");
    await expect(
      main.getByRole("navigation", { name: "Breadcrumb" }),
    ).toBeVisible();
    await expect(
      main.getByRole("region", { name: "Benefits" }).locator("article"),
    ).toHaveCount(EXPECTED_BENEFIT_COUNT);
    await expect(
      main.getByRole("region", { name: "How it works" }).getByRole("listitem"),
    ).toHaveCount(EXPECTED_STEP_COUNT);
    await expect(
      main.getByRole("heading", { level: 2, name: "Related features" }),
    ).toBeVisible();

    const signUpLinks = main.getByRole("link", { name: "Get started" });
    expect(await signUpLinks.count()).toBeGreaterThanOrEqual(MIN_SIGNUP_CTAS);
    for (const link of await signUpLinks.all()) {
      await expect(link).toHaveAttribute("href", `${site.urls.app}/sign-up`);
    }

    await verifySizedLoadedImages(page);

    for (const relatedName of area.relatedNames) {
      await expect(
        main
          .getByRole("navigation", { name: "Related features" })
          .getByRole("link", { name: `Explore ${relatedName}` }),
      ).toBeVisible();
    }

    const firstRelated = area.relatedNames[0];
    await main
      .getByRole("navigation", { name: "Related features" })
      .getByRole("link", { name: `Explore ${firstRelated}` })
      .click();
    await expect(page).toHaveTitle(`${firstRelated} · ${site.name}`);
  });
}

test("detail template omits visual cleanly when image is null and honours explicit noindex", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/features/minimal/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator("main img")).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Minimal fixture without artwork",
    }),
  ).toBeVisible();
});

test("breadcrumb navigation and action targets support keyboard access", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/features/pages/`);

  const breadcrumbOverview = page
    .getByRole("main")
    .getByRole("link", { name: "All features" });
  await breadcrumbOverview.focus();
  await expect(breadcrumbOverview).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/features/`);
  await expect(page).toHaveTitle(`Features · ${site.name}`);
  await page.waitForLoadState("load");

  for (const control of await page.locator("main a").all()) {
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

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/features/", "/features/pages/"] as const) {
    test(`${path} reflows with enlarged text and passes axe in ${colorScheme}`, async ({
      page,
    }) => {
      test.setTimeout(MATRIX_TIMEOUT_MS);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(`${FIXTURE_ORIGIN}${path}`);
      for (const width of REFLOW_WIDTHS) {
        await checkViewportReflowAndAxe(page, width);
      }
    });
  }
}

for (const path of ["/features/", "/features/pages/"] as const) {
  test(`${path} cold load stays within configured marketing budgets`, async ({
    page,
  }, testInfo) => {
    const { bytes, graph, failures } = await collectColdRouteResources(
      page,
      `${FIXTURE_ORIGIN}${path}`,
      true,
    );
    await testInfo.attach("features-cold-resource-graph.json", {
      body: JSON.stringify({ path, bytes, graph }),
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
}
