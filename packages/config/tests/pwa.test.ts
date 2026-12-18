import { describe, expect, it } from "vitest";

import { site } from "../site";

/**
 * PWA metadata and policy (D214, D215, D219, D226): every path, install value
 * and generated-asset name lives in config, while approved icons remain absent
 * until O-S5-02 lands.
 */
describe("site PWA policy", () => {
  it("declares stable public paths, install metadata and token mappings", () => {
    expect(site.pwa).toStrictEqual({
      manifestPath: "/manifest.webmanifest",
      serviceWorkerPath: "/sw.js",
      offlineFallbackPath: "/offline.html",
      scope: "/",
      startUrl: "/",
      display: "standalone",
      cacheNamePrefix: "splashh-public-shell",
      updateChannelName: "splashh-pwa-update",
      clientLockPrefix: "splashh-pwa-client",
      themeColorToken: "--color-forest",
      backgroundColorToken: "--color-bg",
    });
  });

  it("keeps PWA asset paths unique, root-relative and disjoint from API paths", () => {
    const assetPaths = [
      site.pwa.manifestPath,
      site.pwa.serviceWorkerPath,
      site.pwa.offlineFallbackPath,
    ];
    expect(new Set(assetPaths).size).toBe(assetPaths.length);
    for (const path of [...assetPaths, site.pwa.scope, site.pwa.startUrl]) {
      expect(path.startsWith("/")).toBe(true);
      expect(path.startsWith("/api/")).toBe(false);
    }
  });

  it("keeps approved PWA icons empty until O-S5-02 is signed off", () => {
    expect(site.assets.pwaIcons).toEqual([]);
  });
});
