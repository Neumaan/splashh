import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

import { site as siteConfig } from "@saas/config/site";

import marketingConfig from "../../../astro.config.mjs";

// Separate test application: none of these routes enter src/pages or the
// Cloudflare deployment. Compile the actual production legal/contact
// templates, CSS, and sitemap integration so prior-art checks, print rules,
// accessibility, and budgets run against a real Astro static build.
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
      filter: (page) => !page.endsWith("/verified/"),
      customSitemaps: [`${siteConfig.urls.api}/sitemap-creators.xml`],
    }),
  ],
});
