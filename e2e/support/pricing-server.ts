import { devices } from "@playwright/test";

const BUILD_TIMEOUT_MS = 480_000;

/** Run the pricing template contract across Chromium, Firefox, and WebKit. */
export const pricingProjects = [
  {
    name: "pricing-chromium",
    testMatch: "pricing.spec.ts",
    use: { ...devices["Desktop Chrome"] },
  },
  {
    name: "pricing-firefox",
    testMatch: "pricing.spec.ts",
    use: { ...devices["Desktop Firefox"] },
  },
  {
    name: "pricing-webkit",
    testMatch: "pricing.spec.ts",
    use: { ...devices["Desktop Safari"] },
  },
];

/** Test-only build: fixtures never enter the production source route tree. */
export const pricingWebServer = {
  command:
    "pnpm --filter @saas/marketing exec astro build --root tests/fixtures/pricing && node scripts/serve-static.mjs apps/marketing/tests/fixtures/pricing/dist 4325",
  url: "http://localhost:4325/pricing/",
  reuseExistingServer: false,
  timeout: BUILD_TIMEOUT_MS,
};
