import { defineConfig } from "@playwright/test";

import { blogProjects, blogWebServer } from "./e2e/support/blog-server";

/** Focused T05.13 template checks; the main config also includes this suite. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "blog.spec.ts",
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  projects: blogProjects,
  webServer: blogWebServer,
});
