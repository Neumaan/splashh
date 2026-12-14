import { defineConfig, devices } from "@playwright/test";

import { utilityWebServer } from "./e2e/support/utility-server";

/** Focused T05.08 checks; the main config also includes this suite/server. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "utility.spec.ts",
  retries: 0,
  use: { ...devices["Desktop Chrome"] },
  webServer: utilityWebServer,
});
