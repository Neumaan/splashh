import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { expect, test } from "@playwright/test";

import {
  checkViewportReflowAndAxe,
  collectColdRouteResources,
  MATRIX_TIMEOUT_MS,
  MIN_TARGET_PX,
  REFLOW_WIDTHS,
} from "./support/marketing-audit";

const FIXTURE_ORIGIN = "http://localhost:4327";
const HTTP_OK = 200;
const EXPECTED_TERMS_RELATED_LINKS = 3;
const EXPECTED_PRIVACY_SECTIONS = 3;
const TEXT_SELECTOR =
  "h1, h2, h3, main p, main li, main a, main span, main time";
const TRAILING_SLASH = /\/$/u;
const FIXTURE_ROUTE_PATHS = [
  "/terms/",
  "/privacy/",
  "/content/",
  "/cookie/",
  "/refund/",
  "/contact/",
] as const;

const DOCUMENT_ROUTES = [
  {
    path: "/terms/",
    title: "Terms of service fixture",
    sampleText:
      "Test-only fixture paragraph describing the first legal section.",
    effectiveDate: "2026-12-01",
    effectiveLabel: "December 1, 2026",
    version: "Version 2026.12-fixture",
  },
  {
    path: "/privacy/",
    title: "Privacy notice fixture",
    sampleText: "Test-only fixture paragraph about information categories.",
    effectiveDate: "2026-11-15",
    effectiveLabel: "November 15, 2026",
    version: "Version 2026.11-fixture",
  },
  {
    path: "/content/",
    title: "Content policy fixture",
    sampleText: "Test-only fixture paragraph about content standards.",
    effectiveDate: "2026-10-01",
    effectiveLabel: "October 1, 2026",
    version: "Version 2026.10-fixture",
  },
  {
    path: "/cookie/",
    title: "Cookie notice fixture",
    sampleText: "Test-only fixture paragraph about storage categories.",
    effectiveDate: "2026-09-20",
    effectiveLabel: "September 20, 2026",
    version: "Version 2026.09-fixture",
  },
  {
    path: "/refund/",
    title: "Refund policy fixture",
    sampleText: "Test-only fixture paragraph about refund eligibility.",
    effectiveDate: "2026-08-05",
    effectiveLabel: "August 5, 2026",
    version: "Version 2026.08-fixture",
  },
] as const;

function canonicalFor(path: string): string {
  return `${site.urls.marketing}${path.replace(TRAILING_SLASH, "")}`;
}

for (const route of DOCUMENT_ROUTES) {
  test(`${route.path} renders legal document metadata, sections and unverified default identity`, async ({
    page,
  }) => {
    const response = await page.goto(`${FIXTURE_ORIGIN}${route.path}`);

    expect(response?.status()).toBe(HTTP_OK);
    await expect(page).toHaveTitle(`${route.title} · ${site.name}`);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      canonicalFor(route.path),
    );

    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { level: 1, name: route.title }),
    ).toBeVisible();
    await expect(main).toContainText(route.sampleText);
    await expect(main).toContainText(route.version);

    const time = main.locator("time");
    await expect(time).toHaveCount(1);
    await expect(time).toHaveAttribute("datetime", route.effectiveDate);
    await expect(time).toHaveText(route.effectiveLabel);

    const supportSection = main.getByRole("region", {
      name: "Questions about this document",
    });
    const emailLink = supportSection.getByRole("link", {
      name: site.supportEmail,
    });
    await expect(emailLink).toHaveAttribute(
      "href",
      `mailto:${site.supportEmail}`,
    );
    await expect(main.locator("address")).toHaveCount(0);
  });
}

test("legal table of contents links target matching section headings and navigate in-page", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/terms/`);

  const main = page.getByRole("main");
  const toc = main.getByRole("navigation", { name: "Table of contents" });
  const links = toc.getByRole("link");
  const targets = await links.evaluateAll((anchors) =>
    anchors.map((anchor) => {
      const href = anchor.getAttribute("href") ?? "";
      const sectionId = href.startsWith("#") ? href.slice(1) : "";
      const headingId = sectionId.replace("legal-section-", "legal-heading-");
      return {
        href,
        section:
          sectionId.length === 0
            ? ""
            : (document.getElementById(sectionId)?.tagName ?? ""),
        heading:
          headingId.length === 0
            ? ""
            : (document.getElementById(headingId)?.tagName ?? ""),
      };
    }),
  );

  expect(targets.length).toBeGreaterThan(1);
  for (const target of targets) {
    expect(target.href.startsWith("#legal-section-")).toBe(true);
    expect(target.section).toBe("SECTION");
    expect(target.heading).toBe("H2");
  }

  const lastLink = links.last();
  await expect(lastLink).toHaveAttribute(
    "href",
    "#legal-section-contact-and-notices",
  );
  await lastLink.click();
  await expect(page).toHaveURL(
    `${FIXTURE_ORIGIN}/terms/#legal-section-contact-and-notices`,
  );
  await expect(
    page
      .locator("#legal-section-contact-and-notices")
      .getByRole("heading", { level: 2 }),
  ).toBeInViewport();
});

test("related legal links navigate between fixture routes", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/terms/`);

  const related = page
    .getByRole("main")
    .getByRole("navigation", { name: "Related legal documents" });
  await expect(related.getByRole("link")).toHaveCount(
    EXPECTED_TERMS_RELATED_LINKS,
  );
  await related.getByRole("link", { name: "Privacy fixture notice" }).click();

  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/privacy/`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Privacy notice fixture" }),
  ).toBeVisible();
  await expect(page.locator("main nav ol a")).toHaveCount(
    EXPECTED_PRIVACY_SECTIONS,
  );
});

test("contact template renders sections, configured support email and omits unverified identity", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/contact/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Contact fixture support page · ${site.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    canonicalFor("/contact/"),
  );

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "Contact fixture support page",
    }),
  ).toBeVisible();
  await expect(main).toContainText(
    "Test-only contact template summary for the legal and information fixture.",
  );
  await expect(main).toContainText("Test-only contact fixture bullet one.");

  const supportSection = main.getByRole("region", { name: "Contact support" });
  const emailLink = supportSection.getByRole("link", {
    name: site.supportEmail,
  });
  await expect(emailLink).toHaveAttribute(
    "href",
    `mailto:${site.supportEmail}`,
  );
  await expect(main.locator("address")).toHaveCount(0);

  await main.getByRole("link", { name: "Terms fixture" }).click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/terms/`);
  await expect(page).toHaveTitle(`Terms of service fixture · ${site.name}`);
});

test("verified fixture route renders operator identity with explicit noindex", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/verified/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(
    `Terms of service fixture (verified) · ${site.name}`,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);

  const main = page.getByRole("main");
  const address = main.locator("address");
  await expect(address).toHaveCount(1);
  await expect(address).toContainText("Fixture Legal Entity LLC");
  await expect(address).toContainText(
    "100 Fixture Avenue, Test City, Testland",
  );
  await expect(
    main
      .getByRole("region", { name: "Questions about this document" })
      .getByRole("link", { name: site.supportEmail }),
  ).toHaveAttribute("href", `mailto:${site.supportEmail}`);
});

test("built sitemap includes legal and contact fixture routes and excludes verified route", async ({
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
  for (const path of FIXTURE_ROUTE_PATHS) {
    expect(sitemapXml).toContain(`<loc>${site.urls.marketing}${path}</loc>`);
  }
  expect(sitemapXml).not.toContain("/verified/");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`/terms/ print styles hide shell chrome and render black-on-white content in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ media: "print", colorScheme });
    await page.goto(`${FIXTURE_ORIGIN}/terms/`);

    await expect(page.locator("[data-site-header]")).toBeHidden();
    await expect(page.locator("[data-site-footer]")).toBeHidden();
    await expect(page.locator("[data-skip-link]")).toBeHidden();
    await expect(page.getByRole("article")).toBeVisible();

    const styles = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const heading = document.querySelector("main h1");
      return {
        bodyBackground: body.backgroundColor,
        bodyColor: body.color,
        headingColor: heading === null ? null : getComputedStyle(heading).color,
        headingVisible:
          heading === null || heading.getBoundingClientRect().width > 0,
      };
    });
    expect(styles.bodyBackground).toBe("rgb(255, 255, 255)");
    expect(styles.bodyColor).toBe("rgb(0, 0, 0)");
    expect(styles.headingColor).toBe("rgb(0, 0, 0)");
    expect(styles.headingVisible).toBe(true);
  });
}

test("/contact/ print styles hide shell chrome and keep contact content visible", async ({
  page,
}) => {
  await page.emulateMedia({ media: "print" });
  await page.goto(`${FIXTURE_ORIGIN}/contact/`);

  await expect(page.locator("[data-site-header]")).toBeHidden();
  await expect(page.locator("[data-site-footer]")).toBeHidden();
  await expect(page.locator("[data-skip-link]")).toBeHidden();
  await expect(page.getByRole("article")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Contact fixture support page",
    }),
  ).toBeVisible();
});

test("legal links support keyboard activation and 44px targets under forced colors", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/contact/`);

  const main = page.getByRole("main");
  const termsLink = main.getByRole("link", { name: "Terms fixture" }).first();
  await termsLink.focus();
  await expect(termsLink).toHaveCSS("outline-style", "solid");

  for (const control of await main.locator("a").all()) {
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

  await termsLink.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/terms/`);
  await expect(page).toHaveTitle(`Terms of service fixture · ${site.name}`);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of [...FIXTURE_ROUTE_PATHS, "/verified/"] as const) {
    test(`${path} reflows with enlarged text and passes axe in ${colorScheme}`, async ({
      page,
    }) => {
      test.setTimeout(MATRIX_TIMEOUT_MS);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(`${FIXTURE_ORIGIN}${path}`);
      for (const width of REFLOW_WIDTHS) {
        await checkViewportReflowAndAxe(page, width, TEXT_SELECTOR);
      }
    });
  }
}

for (const path of ["/terms/", "/contact/"] as const) {
  test(`${path} cold load stays within budgets with no template client JavaScript`, async ({
    page,
  }, testInfo) => {
    const { bytes, graph, failures } = await collectColdRouteResources(
      page,
      `${FIXTURE_ORIGIN}${path}`,
      true,
    );
    await testInfo.attach("legal-cold-resource-graph.json", {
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
    await expect(page.locator("main script")).toHaveCount(0);
  });
}
