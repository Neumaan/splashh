import type { Site, SitePwaIcon } from "@saas/config/site";

import type enCatalog from "../src/messages/en.json";

export type PwaCatalog = typeof enCatalog;

export interface PwaArtifactInput {
  readonly site: Site;
  readonly tokensCss: string;
  readonly catalog: PwaCatalog;
  readonly precacheUrls: readonly string[];
}

export interface PwaArtifacts {
  readonly manifest: string;
  readonly serviceWorker: string;
  readonly offlineFallback: string;
  readonly buildId: string;
  readonly precacheUrls: readonly string[];
}

const TOKEN_DECLARATION = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gu;
const WHITESPACE = /\s+/gu;
const FNV_OFFSET_BASIS = 2_166_136_261;
const FNV_PRIME = 16_777_619;
const HASH_RADIX = 36;
const MANIFEST_INDENT = 2;

const OFFLINE_LAYOUT_CSS = `
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: var(--space-xl);
  background: var(--color-bg);
  color: var(--color-ink);
  font-family: var(--font-sans);
  font-size: var(--text-body);
}
.pwa-offline {
  width: 100%;
  max-width: var(--spacing-content);
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-2xl);
  border: var(--space-2xs) solid var(--color-line);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
.pwa-offline__brand {
  margin: 0;
  font-family: var(--font-heading);
  font-size: var(--text-overline);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-forest);
}
.pwa-offline__title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: var(--text-h1);
  color: var(--color-ink);
}
.pwa-offline__description {
  margin: 0;
  color: var(--color-muted);
}
.pwa-offline__retry {
  align-self: flex-start;
  min-height: var(--spacing-target);
  padding: var(--space-sm) var(--space-lg);
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--color-forest);
  color: var(--color-on-forest);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.pwa-offline__retry:focus-visible {
  outline: var(--space-2xs) solid var(--color-focus-ring);
  outline-offset: var(--space-2xs);
}
`;

function parseTokens(tokensCss: string): ReadonlyMap<string, string> {
  const tokens = new Map<string, string>();
  for (const match of tokensCss.matchAll(TOKEN_DECLARATION)) {
    const name = match[1];
    const value = match[2];
    if (name === undefined || value === undefined || tokens.has(name)) {
      continue;
    }
    tokens.set(name, value.replace(WHITESPACE, " ").trim());
  }
  return tokens;
}

function resolveToken(
  site: Site,
  tokensCss: string,
  tokenName: string,
): string {
  const value = parseTokens(tokensCss).get(tokenName);
  if (value === undefined) {
    throw new Error(
      `Missing design token ${tokenName} for ${site.pwa.manifestPath}`,
    );
  }
  return value;
}

function formatMessage(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    return values[key] ?? match;
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function manifestIcons(
  icons: readonly SitePwaIcon[],
): readonly SitePwaIcon[] | undefined {
  if (icons.length === 0) {
    return undefined;
  }
  return icons.map((icon) => ({
    src: icon.src,
    sizes: icon.sizes,
    type: icon.type,
    ...(icon.purpose !== undefined ? { purpose: icon.purpose } : {}),
  }));
}

export interface ManifestColors {
  readonly themeColor: string;
  readonly backgroundColor: string;
}

export function resolveManifestColors(
  site: Site,
  tokensCss: string,
): ManifestColors {
  return {
    themeColor: resolveToken(site, tokensCss, site.pwa.themeColorToken),
    backgroundColor: resolveToken(
      site,
      tokensCss,
      site.pwa.backgroundColorToken,
    ),
  };
}

export function buildManifest(site: Site, tokensCss: string): string {
  const icons = manifestIcons(site.assets.pwaIcons);
  const colors = resolveManifestColors(site, tokensCss);
  const manifest = {
    id: site.pwa.startUrl,
    name: site.name,
    short_name: site.name,
    description: site.tagline,
    lang: site.languages.default,
    dir: site.languages.direction,
    start_url: site.pwa.startUrl,
    scope: site.pwa.scope,
    display: site.pwa.display,
    theme_color: colors.themeColor,
    background_color: colors.backgroundColor,
    ...(icons !== undefined ? { icons } : {}),
  };
  return `${JSON.stringify(manifest, null, MANIFEST_INDENT)}\n`;
}

export function buildOfflineFallback(
  site: Site,
  tokensCss: string,
  catalog: PwaCatalog,
): string {
  const copy = catalog.pwa;
  const values = { productName: site.name };
  const title = escapeHtml(formatMessage(copy.offlineTitle, values));
  const description = escapeHtml(
    formatMessage(copy.offlineDescription, values),
  );
  const documentTitle = escapeHtml(
    formatMessage(copy.offlineDocumentTitle, values),
  );
  const retryLabel = escapeHtml(copy.offlineRetry);
  const brand = escapeHtml(site.name);
  const tokens = tokensCss.replaceAll("@theme", ":root");
  return `<!doctype html>
<html lang="${site.languages.default}" dir="${site.languages.direction}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${documentTitle}</title>
    <style>
${tokens}
${OFFLINE_LAYOUT_CSS}
    </style>
  </head>
  <body>
    <main class="pwa-offline" id="main-content">
      <p class="pwa-offline__brand">${brand}</p>
      <h1 class="pwa-offline__title">${title}</h1>
      <p class="pwa-offline__description">${description}</p>
      <button class="pwa-offline__retry" id="pwa-offline-retry" type="button">${retryLabel}</button>
    </main>
    <script>
      document.getElementById("pwa-offline-retry")?.addEventListener("click", function () {
        window.location.reload();
      });
    </script>
  </body>
</html>
`;
}

function fingerprint(value: string): string {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    hash ^= code;
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(HASH_RADIX);
}

const SERVICE_WORKER_EVENTS = `self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const stale = keys.filter(
        (key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME,
      );
      await Promise.all(stale.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const fallback = await caches.match(OFFLINE_URL);
        if (fallback) {
          return fallback;
        }
        return new Response("Offline", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }),
    );
    return;
  }
  if (!PRECACHE_URLS.includes(url.pathname)) {
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) => cached ?? fetch(request)),
  );
});
`;

export function buildServiceWorker(
  site: Site,
  precacheUrls: readonly string[],
  buildId: string,
): string {
  const cacheName = `${site.pwa.cacheNamePrefix}-${buildId}`;
  const urls = JSON.stringify(precacheUrls);
  const offlineUrl = JSON.stringify(site.pwa.offlineFallbackPath);
  const cachePrefix = JSON.stringify(`${site.pwa.cacheNamePrefix}-`);
  return `/* Generated by @saas/web. Public shell assets and offline fallback only. */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const CACHE_PREFIX = ${cachePrefix};
const OFFLINE_URL = ${offlineUrl};
const PRECACHE_URLS = Object.freeze(${urls});

${SERVICE_WORKER_EVENTS}`;
}

export function createPwaArtifacts(input: PwaArtifactInput): PwaArtifacts {
  const manifest = buildManifest(input.site, input.tokensCss);
  const offlineFallback = buildOfflineFallback(
    input.site,
    input.tokensCss,
    input.catalog,
  );
  const precacheUrls = Object.freeze(
    [
      ...new Set([...input.precacheUrls, input.site.pwa.offlineFallbackPath]),
    ].toSorted(),
  );
  const buildId = fingerprint(
    JSON.stringify({ manifest, offlineFallback, precacheUrls }),
  );
  const serviceWorker = buildServiceWorker(input.site, precacheUrls, buildId);
  return { manifest, serviceWorker, offlineFallback, buildId, precacheUrls };
}
