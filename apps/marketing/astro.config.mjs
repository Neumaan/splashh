import cloudflare from "@astrojs/cloudflare";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Stand-in until the real domain (D12) lands and `@saas/config` exports
// `site.ts`. Everything that builds a URL must then read it from there.
const site = "https://www.example.com";

export default defineConfig({
  site,

  // Static by default. The creator profile route opts into SSR with
  // `export const prerender = false`, which is the only server-rendered page.
  output: "static",

  adapter: cloudflare({ imageService: "compile" }),

  // No Astro sessions: auth lives in Better Auth on the API, so the adapter
  // must not provision a KV namespace for this site.
  session: false,

  integrations: [
    react(),
    mdx(),
    sitemap({
      // Build-time index. The creator half is served by the API and purged on
      // publish, because it changes without a deploy.
      customSitemaps: ["https://www.example.com/sitemap-creators.xml"],
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
  },
});
