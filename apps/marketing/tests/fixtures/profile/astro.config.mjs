import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

import { site as siteConfig } from "@saas/config/site";

import marketingConfig from "../../../astro.config.mjs";

// Separate test application: none of these routes enter src/pages or the
// Cloudflare deployment. Compile the actual production profile layout,
// renderer registry, embed activation and beacon for real-browser tests.
export default defineConfig({
  ...marketingConfig,
  root: new URL(".", import.meta.url),
  srcDir: ".",
  adapter: undefined,
  output: "static",
  build: { inlineStylesheets: "never" },
  vite: {
    ...marketingConfig.vite,
    build: { ...marketingConfig.vite?.build, assetsInlineLimit: 0 },
  },
  integrations: [
    ...(marketingConfig.integrations?.slice(0, -1) ?? []),
    sitemap({
      filter: () => false,
      customSitemaps: [`${siteConfig.urls.api}/sitemap-creators.xml`],
    }),
  ],
});
