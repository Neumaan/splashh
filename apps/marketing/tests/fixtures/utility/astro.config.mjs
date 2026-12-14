import { defineConfig } from "astro/config";

import marketingConfig from "../../../astro.config.mjs";

// Separate test application: none of these routes enter src/pages or the
// Cloudflare deployment. Compile the actual production components and CSS.
export default defineConfig({
  ...marketingConfig,
  root: new URL(".", import.meta.url),
  srcDir: ".",
  // Static fixture serving needs no Worker; keep every production integration
  // so globally injected JavaScript cannot escape the zero-JS regression test.
  adapter: undefined,
  output: "static",
  build: { inlineStylesheets: "never" },
});
