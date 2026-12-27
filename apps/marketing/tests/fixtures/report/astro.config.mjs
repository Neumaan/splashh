import { defineConfig } from "astro/config";

import marketingConfig from "../../../astro.config.mjs";

// Separate test application: none of these routes enter src/pages or the
// Cloudflare deployment. Compile the actual production report component.
export default defineConfig({
  ...marketingConfig,
  root: new URL(".", import.meta.url),
  srcDir: ".",
  adapter: undefined,
  output: "static",
  build: { inlineStylesheets: "never" },
});
