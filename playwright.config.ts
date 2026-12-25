import { defineConfig, devices } from "@playwright/test";

import { blogProjects, blogWebServer } from "./e2e/support/blog-server";
import { embedProjects, embedWebServer } from "./e2e/support/embed-server";
import {
  featuresProjects,
  featuresWebServer,
} from "./e2e/support/features-server";
import { legalProjects, legalWebServer } from "./e2e/support/legal-server";
import {
  pricingProjects,
  pricingWebServer,
} from "./e2e/support/pricing-server";
import {
  profileProjects,
  profileWebServer,
} from "./e2e/support/profile-server";
import {
  utilityProjects,
  utilityWebServer,
} from "./e2e/support/utility-server";

/**
 * End-to-end runs against the production build, not a dev server: `pnpm build`
 * is step 12 of `pnpm verify` and step 13 is this suite. The static server is
 * a dependency-free helper so a smoke failure cannot be blamed on tooling.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  // A flaky test is quarantined, never retried until green (D63).
  retries: 0,
  reporter: process.env["CI"] === undefined ? "list" : "github",
  use: {
    baseURL: process.env["E2E_BASE_URL"] ?? "http://localhost:4321",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: [
        "utility.spec.ts",
        "features.spec.ts",
        "pricing.spec.ts",
        "blog.spec.ts",
        "legal.spec.ts",
        "embed.spec.ts",
        "profile.spec.ts",
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile",
      testIgnore: [
        "utility.spec.ts",
        "features.spec.ts",
        "pricing.spec.ts",
        "blog.spec.ts",
        "legal.spec.ts",
        "embed.spec.ts",
        "profile.spec.ts",
      ],
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "marketing-firefox",
      testMatch: "marketing-shell.spec.ts",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "marketing-webkit",
      testMatch: "marketing-shell.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
    ...utilityProjects,
    ...featuresProjects,
    ...pricingProjects,
    ...blogProjects,
    ...legalProjects,
    ...embedProjects,
    ...profileProjects,
  ],
  webServer: [
    {
      command: "node scripts/serve-static.mjs apps/marketing/dist/client 4321",
      url: "http://localhost:4321",
      reuseExistingServer: process.env["CI"] === undefined,
      timeout: 30_000,
    },
    utilityWebServer,
    featuresWebServer,
    pricingWebServer,
    blogWebServer,
    legalWebServer,
    embedWebServer,
    profileWebServer,
  ],
});
