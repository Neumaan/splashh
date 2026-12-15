import { defineConfig } from "@playwright/test";

import {
  pricingProjects,
  pricingWebServer,
} from "./e2e/support/pricing-server";

/** Focused T05.12 template checks; the main config also includes this suite. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "pricing.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: pricingProjects,
  webServer: pricingWebServer,
});
