import { defineConfig } from "@playwright/test";

import {
  featuresProjects,
  featuresWebServer,
} from "./e2e/support/features-server";

/** Focused T05.11 template checks; the main config also includes this suite. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "features.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: featuresProjects,
  webServer: featuresWebServer,
});
