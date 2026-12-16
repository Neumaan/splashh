import { site } from "@saas/config/site";
import { expect, test } from "@playwright/test";

/**
 * Proves the E2E seam exists: the built site root loads at both viewports,
 * carries the shell title, and raises no client-side error. The landing page
 * content arrives with T05.10.
 */
test("the built marketing shell loads without a page error", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.goto("/");

  await expect(page).toHaveTitle(site.name);
  expect(pageErrors).toEqual([]);
});
