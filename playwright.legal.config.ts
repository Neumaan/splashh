import { defineConfig } from "@playwright/test";

import { legalProjects, legalWebServer } from "./e2e/support/legal-server";

/** Focused T05.14 template checks; the main config also includes this suite. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "legal.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: legalProjects,
  webServer: legalWebServer,
});
