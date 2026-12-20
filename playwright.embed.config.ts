import { defineConfig } from "@playwright/test";

import { embedProjects, embedWebServer } from "./e2e/support/embed-server";

/** Focused T06.07 provider embed checks; the main config also includes this suite. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "embed.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: embedProjects,
  webServer: embedWebServer,
});
