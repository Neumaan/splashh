import { devices } from "@playwright/test";

const BUILD_TIMEOUT_MS = 120_000;

/** Run the utility contract in every required Playwright browser engine. */
export const utilityProjects = [
  {
    name: "utility-chromium",
    testMatch: "utility.spec.ts",
    use: { ...devices["Desktop Chrome"] },
  },
  {
    name: "utility-firefox",
    testMatch: "utility.spec.ts",
    use: { ...devices["Desktop Firefox"] },
  },
  {
    name: "utility-webkit",
    testMatch: "utility.spec.ts",
    use: { ...devices["Desktop Safari"] },
  },
];

/** Test-only build: fixtures never enter the production source route tree. */
export const utilityWebServer = {
  command:
    "pnpm --filter @saas/marketing exec astro build --root tests/fixtures/utility && node scripts/serve-static.mjs apps/marketing/tests/fixtures/utility/dist 4323",
  url: "http://localhost:4323/bare/",
  // Always rebuild this checkout; reusing an old fixture server can silently
  // test another branch's output instead of the components under review.
  reuseExistingServer: false,
  timeout: BUILD_TIMEOUT_MS,
};
