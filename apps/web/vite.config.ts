import { readFileSync } from "node:fs";

import { site } from "@saas/config/site";
import { getThemePrepaintScript } from "@saas/ui/theme";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

import { injectDocumentLanguage } from "./src/lib/document-shell";
import { createPwaPlugin } from "./pwa/plugin.ts";
import enCatalog from "./src/messages/en.json" with { type: "json" };

const tokensCss = readFileSync(
  new URL("../../packages/ui/tokens.css", import.meta.url),
  "utf8",
);

/**
 * The document shell owns the values that must exist before React mounts:
 * language/direction, the product title and the synchronous theme prepaint
 * script generated from `site.theme` (D206, ADR 0013). No component and no
 * static HTML file duplicates those config values.
 */
function documentShell(): Plugin {
  return {
    name: "saas-document-shell",
    transformIndexHtml(html) {
      const withLanguage = injectDocumentLanguage(html);
      return {
        html: withLanguage,
        tags: [
          {
            tag: "title",
            children: site.name,
            injectTo: "head-prepend",
          },
          {
            tag: "script",
            children: getThemePrepaintScript(),
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [
    documentShell(),
    createPwaPlugin({ site, tokensCss, catalog: enCatalog }),
    tailwindcss(),
    react(),
  ],
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      // Two documents, two bundles: the dashboard entry and the sandboxed
      // preview entry (D230). The preview entry owns the page renderer, so
      // nothing it pulls may leak into the dashboard's initial budget.
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        preview: fileURLToPath(new URL("./preview.html", import.meta.url)),
      },
    },
  },
});
