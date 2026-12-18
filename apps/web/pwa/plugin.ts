import type { Site } from "@saas/config/site";
import type { Plugin, ViteDevServer } from "vite";

import {
  createPwaArtifacts,
  resolveManifestColors,
  type PwaCatalog,
} from "./artifacts.ts";

export interface PwaPluginInput {
  readonly site: Site;
  readonly tokensCss: string;
  readonly catalog: PwaCatalog;
}

interface HtmlTag {
  readonly tag: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly injectTo: "head";
}

const SOURCE_MAP_SUFFIX = ".map";
const ASSET_PREFIX = "assets/";
const MANIFEST_CONTENT_TYPE = "application/manifest+json; charset=utf-8";
const JAVASCRIPT_CONTENT_TYPE = "text/javascript; charset=utf-8";
const HTML_CONTENT_TYPE = "text/html; charset=utf-8";
const HTTP_OK = 200;

function toBundlePath(publicPath: string): string {
  return publicPath.replace(/^\/+/u, "");
}

function isVersionedShellAsset(fileName: string): boolean {
  return (
    fileName.startsWith(ASSET_PREFIX) && !fileName.endsWith(SOURCE_MAP_SUFFIX)
  );
}

function buildHeadTags(site: Site, tokensCss: string): HtmlTag[] {
  const colors = resolveManifestColors(site, tokensCss);
  const tags: HtmlTag[] = [
    {
      tag: "link",
      attrs: { rel: "manifest", href: site.pwa.manifestPath },
      injectTo: "head",
    },
    {
      tag: "meta",
      attrs: { name: "theme-color", content: colors.themeColor },
      injectTo: "head",
    },
    {
      tag: "meta",
      attrs: { name: "mobile-web-app-capable", content: "yes" },
      injectTo: "head",
    },
    {
      tag: "meta",
      attrs: { name: "apple-mobile-web-app-capable", content: "yes" },
      injectTo: "head",
    },
    {
      tag: "meta",
      attrs: { name: "apple-mobile-web-app-title", content: site.name },
      injectTo: "head",
    },
  ];
  if (site.assets.favicon !== null) {
    tags.push({
      tag: "link",
      attrs: { rel: "icon", href: site.assets.favicon },
      injectTo: "head",
    });
  }
  if (site.assets.appleTouchIcon !== null) {
    tags.push({
      tag: "link",
      attrs: { rel: "apple-touch-icon", href: site.assets.appleTouchIcon },
      injectTo: "head",
    });
  }
  return tags;
}

function requestPathname(url: string | undefined): string {
  const path = (url ?? "/").split("?")[0] ?? "/";
  return path;
}

function devAssetResponse(
  site: Site,
  pathname: string,
  artifacts: ReturnType<typeof createPwaArtifacts>,
): { readonly body: string; readonly contentType: string } | null {
  if (pathname === site.pwa.manifestPath) {
    return { body: artifacts.manifest, contentType: MANIFEST_CONTENT_TYPE };
  }
  if (pathname === site.pwa.serviceWorkerPath) {
    return {
      body: artifacts.serviceWorker,
      contentType: JAVASCRIPT_CONTENT_TYPE,
    };
  }
  if (pathname === site.pwa.offlineFallbackPath) {
    return { body: artifacts.offlineFallback, contentType: HTML_CONTENT_TYPE };
  }
  return null;
}

function installDevMiddleware(
  server: ViteDevServer,
  input: PwaPluginInput,
): void {
  const artifacts = createPwaArtifacts({
    site: input.site,
    tokensCss: input.tokensCss,
    catalog: input.catalog,
    precacheUrls: [],
  });
  server.middlewares.use((request, response, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      next();
      return;
    }
    const asset = devAssetResponse(
      input.site,
      requestPathname(request.url),
      artifacts,
    );
    if (asset === null) {
      next();
      return;
    }
    response.statusCode = HTTP_OK;
    response.setHeader("content-type", asset.contentType);
    response.end(asset.body);
  });
}

export function createPwaPlugin(input: PwaPluginInput): Plugin {
  const { site, tokensCss, catalog } = input;
  return {
    name: "saas-pwa",
    transformIndexHtml(html) {
      return { html, tags: buildHeadTags(site, tokensCss) };
    },
    configureServer(server) {
      installDevMiddleware(server, input);
    },
    generateBundle(_options, bundle) {
      const precacheUrls = Object.keys(bundle)
        .filter(isVersionedShellAsset)
        .toSorted()
        .map((fileName) => `/${fileName}`);
      const artifacts = createPwaArtifacts({
        site,
        tokensCss,
        catalog,
        precacheUrls,
      });
      this.emitFile({
        type: "asset",
        fileName: toBundlePath(site.pwa.manifestPath),
        source: artifacts.manifest,
      });
      this.emitFile({
        type: "asset",
        fileName: toBundlePath(site.pwa.serviceWorkerPath),
        source: artifacts.serviceWorker,
      });
      this.emitFile({
        type: "asset",
        fileName: toBundlePath(site.pwa.offlineFallbackPath),
        source: artifacts.offlineFallback,
      });
    },
  };
}
