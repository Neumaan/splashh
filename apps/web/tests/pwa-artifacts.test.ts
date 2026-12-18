import { readFileSync } from "node:fs";

import { site, type Site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  buildManifest,
  buildOfflineFallback,
  createPwaArtifacts,
} from "../pwa/artifacts";
import enCatalog from "../src/messages/en.json";

const tokensCss = readFileSync(
  new URL("../../../packages/ui/tokens.css", import.meta.url),
  "utf8",
);

function manifestOf(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Manifest must be a JSON object");
  }
  return Object.fromEntries(Object.entries(parsed));
}

describe("generated PWA artifacts", () => {
  it("derives manifest metadata from config and tokens without placeholder icons", () => {
    const manifest = manifestOf(buildManifest(site, tokensCss));
    expect(manifest).toStrictEqual({
      id: site.pwa.startUrl,
      name: site.name,
      short_name: site.name,
      description: site.tagline,
      lang: site.languages.default,
      dir: site.languages.direction,
      start_url: site.pwa.startUrl,
      scope: site.pwa.scope,
      display: site.pwa.display,
      theme_color: "#0f5a3f",
      background_color: "#f4f2ee",
    });
  });

  it("includes manifest icons only once approved icon entries exist", () => {
    const withIcons: Site = {
      ...site,
      assets: {
        ...site.assets,
        pwaIcons: [
          {
            src: "/icons/app-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
        ],
      },
    };
    const manifest = manifestOf(buildManifest(withIcons, tokensCss));
    expect(manifest["icons"]).toEqual([
      {
        src: "/icons/app-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
    ]);
  });

  it("rejects manifest color tokens missing from the shared token sheet", () => {
    const missingTokens: Site = {
      ...site,
      pwa: { ...site.pwa, themeColorToken: "--color-missing" },
    };
    expect(() => buildManifest(missingTokens, tokensCss)).toThrow(
      "--color-missing",
    );
  });

  it("generates an offline fallback from catalog copy and design tokens", () => {
    const html = buildOfflineFallback(site, tokensCss, enCatalog);
    expect(html).toContain(
      `<title>${enCatalog.pwa.offlineDocumentTitle}</title>`,
    );
    expect(html).toContain(
      `<h1 class="pwa-offline__title">${enCatalog.pwa.offlineTitle}</h1>`,
    );
    expect(html).toContain(
      enCatalog.pwa.offlineDescription.replace("{productName}", site.name),
    );
    expect(html).toContain(enCatalog.pwa.offlineRetry);
    expect(html).toContain("--color-bg: #f4f2ee");
    expect(html).not.toContain("/api/");
  });

  it("allowlists public versioned shell assets and the offline fallback only", () => {
    const artifacts = createPwaArtifacts({
      site,
      tokensCss,
      catalog: enCatalog,
      precacheUrls: ["/assets/index-abc.js", "/assets/index-abc.css"],
    });

    expect(artifacts.precacheUrls).toEqual([
      "/assets/index-abc.css",
      "/assets/index-abc.js",
      site.pwa.offlineFallbackPath,
    ]);
    expect(artifacts.serviceWorker).toContain(
      `${site.pwa.cacheNamePrefix}-${artifacts.buildId}`,
    );
    for (const url of artifacts.precacheUrls) {
      expect(artifacts.serviceWorker).toContain(JSON.stringify(url));
    }
    expect(artifacts.serviceWorker).not.toContain("/api/");
    expect(artifacts.serviceWorker).not.toContain("/api/auth");
    expect(artifacts.serviceWorker).not.toContain("index.html");
  });

  it("downloads an update without automatic activation until SKIP_WAITING", () => {
    const { serviceWorker } = createPwaArtifacts({
      site,
      tokensCss,
      catalog: enCatalog,
      precacheUrls: ["/assets/index-abc.js"],
    });
    const skipWaitingCalls = serviceWorker.match(/skipWaiting\(\)/gu) ?? [];
    expect(skipWaitingCalls).toHaveLength(1);
    const installEnd = serviceWorker.indexOf(
      'self.addEventListener("activate"',
    );
    expect(installEnd).toBeGreaterThan(0);
    expect(serviceWorker.slice(0, installEnd)).not.toContain("skipWaiting()");
    expect(serviceWorker).toContain('"SKIP_WAITING"');
    expect(serviceWorker).toContain("event.waitUntil");
  });
});
