import { devices } from "@playwright/test";

const BUILD_TIMEOUT_MS = 480_000;

/** Run the features template contract across Chromium, Firefox, and WebKit. */
export const featuresProjects = [
  {
    name: "features-chromium",
    testMatch: "features.spec.ts",
    use: { ...devices["Desktop Chrome"] },
  },
  {
    name: "features-firefox",
    testMatch: "features.spec.ts",
    use: { ...devices["Desktop Firefox"] },
  },
  {
    name: "features-webkit",
    testMatch: "features.spec.ts",
    use: { ...devices["Desktop Safari"] },
  },
];

/** Test-only build: fixtures never enter the production source route tree. */
export const featuresWebServer = {
  command:
    "pnpm --filter @saas/marketing exec astro build --root tests/fixtures/features && node scripts/serve-static.mjs apps/marketing/tests/fixtures/features/dist 4324",
  url: "http://localhost:4324/features/",
  reuseExistingServer: false,
  timeout: BUILD_TIMEOUT_MS,
};
