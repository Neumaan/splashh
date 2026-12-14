import { site } from "@saas/config/site";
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
});

test("the responsive menu opens, closes on Escape and keeps focus", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Mobile menu assertion");
  await page.goto("/");

  const menu = page.locator("[data-site-menu]");
  const summary = menu.locator("summary");
  await summary.click();
  await expect(menu).toHaveAttribute("open", "");
  await expect(menu.getByRole("link", { name: "Get started" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
});

test("the shared theme cookie is applied without a flash", async ({
  page,
  context,
}) => {
  await context.addCookies([
    {
      name: site.theme.cookieName,
      value: "dark",
      url: "http://localhost:4321",
    },
  ]);

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "dark");
});
