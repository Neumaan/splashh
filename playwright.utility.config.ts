import { defineConfig } from "@playwright/test";

import {
  utilityProjects,
  utilityWebServer,
} from "./e2e/support/utility-server";

/** Focused T05.08 checks; the main config also includes this suite/server. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "utility.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: utilityProjects,
  webServer: utilityWebServer,
});
