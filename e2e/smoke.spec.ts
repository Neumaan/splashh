import { expect, test } from "@playwright/test";

/**
 * Proves the E2E seam exists: the built landing page loads at both viewports,
 * has the title the scaffold wrote, and raises no client-side error. The real
 * flows arrive with the PRD; this one is replaced, not appended to.
 */
test("the built landing page loads without a page error", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Example");
  expect(pageErrors).toEqual([]);
});
