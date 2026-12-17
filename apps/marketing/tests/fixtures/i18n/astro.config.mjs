import { defineConfig } from "astro/config";

// Test-only Astro application for the T05.15 localization render proof.
// Compiled by apps/marketing/tests/i18n-astro.test.ts; none of these routes
// enter src/pages or the Cloudflare deployment.
export default defineConfig({
  root: new URL(".", import.meta.url),
  srcDir: ".",
  output: "static",
  logLevel: "silent",
});
