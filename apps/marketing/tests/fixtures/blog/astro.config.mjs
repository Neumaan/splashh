import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

import { site as siteConfig } from "@saas/config/site";

import marketingConfig from "../../../astro.config.mjs";

// Separate test application: none of these routes enter src/pages, the
// production content collection, or the Cloudflare deployment. Compile the
// actual production blog schema, templates, CSS, and sitemap integration so
// pagination, draft resolution, metadata, RSS, and budgets run against a real
// Astro static build.
export default defineConfig({
  ...marketingConfig,
  root: new URL(".", import.meta.url),
  srcDir: ".",
  adapter: undefined,
  output: "static",
  build: { inlineStylesheets: "never" },
  integrations: [
    ...(marketingConfig.integrations?.slice(0, -1) ?? []),
    sitemap({
      filter: (page) =>
        !page.endsWith("/404/") &&
        !page.endsWith("/404") &&
        !page.endsWith("/rss.xml"),
      customSitemaps: [`${siteConfig.urls.api}/sitemap-creators.xml`],
    }),
  ],
});
