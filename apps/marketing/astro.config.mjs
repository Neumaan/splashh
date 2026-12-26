import cloudflare from "@astrojs/cloudflare";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { sentryAstro } from "@sentry/astro/integration";

import { site as siteConfig } from "@saas/config/site";

// The canonical host is the one config value (D95, D108); no literal domain.
const site = siteConfig.urls.marketing;

export default defineConfig({
  site,

  // Static by default. The creator profile and visitor report routes opt into
  // SSR with `export const prerender = false`; they are the only
  // server-rendered pages.
  output: "static",

  adapter: cloudflare({ imageService: "compile" }),

  // No Astro sessions: auth lives in Clerk on the API and SPA, so the adapter
  // must not provision a KV namespace for this site.
  session: false,

  integrations: [
    // The integration reads PUBLIC_SENTRY_* from Vite's build env; no source
    // file hardcodes a DSN or reads a raw process.env key.
    // Client monitoring is loaded explicitly by BaseLayout. Global client or
    // release injection would add scripts to zero-JS utility/profile pages.
    // Both SDK init files already read the validated PUBLIC_SENTRY_RELEASE.
    sentryAstro({
      enabled: { client: false, server: true },
      release: { inject: false },
    }),
    react(),
    mdx(),
    sitemap({
      // Build-time index. The creator half is served by the API and purged on
      // publish, because it changes without a deploy.
      customSitemaps: [`${siteConfig.urls.api}/sitemap-creators.xml`],
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
    build: {
      // Keep the public-profile beacon and embed activation scripts external
      // first-party assets so `script-src 'self'` holds without inline scripts.
      assetsInlineLimit: 0,
    },
  },
});
