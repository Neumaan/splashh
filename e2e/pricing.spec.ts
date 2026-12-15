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

const FIXTURE_ORIGIN = "http://localhost:4325";
const HTTP_OK = 200;
const MIN_SIGNUP_CTAS = 2;
const EXPECTED_PLAN_CARDS = 1;
const EXPECTED_INCLUDED_ITEMS = 11;
const EXPECTED_FAQ_ITEMS = 4;
const TEXT_SELECTOR =
  "h1, h2, h3, main p, main li, main dt, main dd, main a, main span";
const CONTROL_SELECTOR = "header a, summary, main a, footer a";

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

const EXPECTED_INCLUDED_TEXTS = [
  "Unlimited creator pages",
  "Up to 50 saved versions per page",
  "Up to 5,000 newsletter subscribers",
  "20,000 marketing emails per month",
  "Up to 20 quizzes",
  "Up to 10 booking event types",
  "Page, link, and funnel analytics",
  "1 creator seat",
  "Custom CSS styling",
  "Custom embeds",
  "Uploaded custom fonts",
] as const;

const EXPECTED_FAQ_QUESTIONS = [
  "How does cancellation work?",
  "How do refunds work?",
  "Are taxes included in the price?",
  "Which payment methods are supported?",
] as const;

test("pricing template renders single Pro plan from config, en-US limits, and signup CTA", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/pricing/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Pricing · ${site.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/pricing`,
  );

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "One simple Pro plan for creators",
    }),
  ).toBeVisible();

  const planSection = main.getByRole("region", { name: "Pro plan" });
  await expect(planSection.locator("article")).toHaveCount(EXPECTED_PLAN_CARDS);
  await expect(main.locator("table")).toHaveCount(0);

  await expect(planSection).toContainText(
    "One paid plan — no free plan or trial",
  );
  await expect(planSection).toContainText("$5");
  await expect(planSection).toContainText("per month");
  await expect(planSection).toContainText("$48");
  await expect(planSection).toContainText("per year");
  await expect(planSection).toContainText("$4 / month equivalent");
  await expect(planSection).toContainText("Taxes included in listed prices");
  await expect(planSection).toContainText(
    "Base currency USD; local currency shown at checkout with no added conversion fee",
  );

  const includedList = planSection
    .locator("ul")
    .filter({ hasText: "Unlimited creator pages" });
  await expect(includedList.getByRole("listitem")).toHaveCount(
    EXPECTED_INCLUDED_ITEMS,
  );
  for (const item of EXPECTED_INCLUDED_TEXTS) {
    await expect(includedList).toContainText(item);
  }

  const signUpHref = `${site.urls.app}/sign-up`;
  const signUpLinks = main.getByRole("link", { name: "Get started" });
  expect(await signUpLinks.count()).toBeGreaterThanOrEqual(MIN_SIGNUP_CTAS);
  for (const link of await signUpLinks.all()) {
    await expect(link).toHaveAttribute("href", signUpHref);
  }
});

test("pricing template renders billing FAQ entries with definition-list semantics", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/pricing/`);

  const faqSection = page
    .getByRole("main")
    .getByRole("region", { name: "Billing FAQ" });
  await expect(faqSection.locator("dt")).toHaveCount(EXPECTED_FAQ_ITEMS);
  await expect(faqSection.locator("dd")).toHaveCount(EXPECTED_FAQ_ITEMS);
  for (const question of EXPECTED_FAQ_QUESTIONS) {
    await expect(faqSection).toContainText(question);
  }
});

test("sample-config route reflects alternate plan values and honours explicit noindex", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/pricing/sample-config/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);

  const planSection = page
    .getByRole("main")
    .getByRole("region", { name: "Studio plan" });
  await expect(planSection).toContainText("Includes a trial period");
  await expect(planSection).toContainText("€9.99");
  await expect(planSection).toContainText("€72");
  await expect(planSection).toContainText("€6 / month equivalent");
  await expect(planSection).toContainText(
    "Applicable taxes calculated at checkout",
  );
  await expect(planSection).toContainText("Billed in EUR at checkout");
  await expect(planSection).toContainText(
    "Up to 12,500 newsletter subscribers",
  );
  await expect(planSection).toContainText("50,000 marketing emails per month");
  await expect(planSection).toContainText("3 creator seats");
  await expect(planSection).not.toContainText("Custom CSS styling");
});

test("built sitemap includes pricing fixture and excludes sample-config route", async ({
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
  expect(sitemapXml).toContain(`<loc>${site.urls.marketing}/pricing/</loc>`);
  expect(sitemapXml).not.toContain("/pricing/sample-config/");
});

test("pricing signup actions support keyboard focus and 44px minimum target size", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/pricing/`);

  const primaryCta = page
    .getByRole("main")
    .getByRole("link", { name: "Get started" })
    .first();
  await primaryCta.focus();
  await expect(primaryCta).toHaveCSS("outline-style", "solid");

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
  test(`/pricing/ reflows with enlarged text and passes axe in ${colorScheme}`, async ({
    page,
  }) => {
    test.setTimeout(MATRIX_TIMEOUT_MS);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto(`${FIXTURE_ORIGIN}/pricing/`);
    for (const width of REFLOW_WIDTHS) {
      await checkViewportReflowAndAxe(page, width);
    }
  });
}

test("/pricing/ cold load stays within configured marketing budgets", async ({
  page,
}, testInfo) => {
  const { bytes, graph, failures } = await collectColdRouteResources(
    page,
    `${FIXTURE_ORIGIN}/pricing/`,
    true,
  );
  await testInfo.attach("pricing-cold-resource-graph.json", {
    body: JSON.stringify({ path: "/pricing/", bytes, graph }),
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
