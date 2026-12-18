import { readFileSync } from "node:fs";
import { join } from "node:path";

import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import enCatalog from "../apps/web/src/messages/en.json" with { type: "json" };
import {
  WEB_DIST_DIR,
  buildCompletedSession,
  installWebApiRoutes,
  startWebDistServer,
  stopWebDistServer,
  type WebDistServerOptions,
} from "./support/web-harness";

const HTTP_OK = 200;
const HTTP_SERVER_ERROR = 500;
const BUILT_SW_SOURCE = readFileSync(join(WEB_DIST_DIR, "sw.js"), "utf8");
const NEXT_CACHE_NAME = "splashh-public-shell-next";
const CACHE_NAME_PATTERN = /const CACHE_NAME = "([^"]+)";/u;
const PRECACHE_PATTERN =
  /const PRECACHE_URLS = Object\.freeze\((\[[^\]]*\])\);/u;
const IOS_SAFARI_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const SETTINGS_HEADING = "Account settings";
const BUSY_STORAGE_KEY = "pwa-test-busy";
const BUSY_DURATION_MS = 5_000;
const NOOP = (): void => undefined;

interface CacheInventory {
  readonly names: readonly string[];
  readonly entries: Readonly<Record<string, readonly string[]>>;
}

interface Deferred {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
}

function createDeferred(): Deferred {
  let resolvePromise = NOOP;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return {
    promise,
    resolve: () => {
      resolvePromise();
    },
  };
}

function builtCacheName(): string {
  const match = CACHE_NAME_PATTERN.exec(BUILT_SW_SOURCE);
  if (match?.[1] === undefined) {
    throw new Error("Built service worker has no CACHE_NAME");
  }
  return match[1];
}

function builtPrecacheUrls(): readonly string[] {
  const match = PRECACHE_PATTERN.exec(BUILT_SW_SOURCE);
  if (match?.[1] === undefined) {
    throw new Error("Built service worker has no PRECACHE_URLS");
  }
  const parsed: unknown = JSON.parse(match[1]);
  if (
    !Array.isArray(parsed) ||
    parsed.some((item) => typeof item !== "string")
  ) {
    throw new Error("Built service worker precache list is malformed");
  }
  return parsed.map((item: string) => item).toSorted();
}

function updatedServiceWorker(): string {
  const next = BUILT_SW_SOURCE.replace(
    CACHE_NAME_PATTERN,
    `const CACHE_NAME = "${NEXT_CACHE_NAME}";`,
  );
  if (next === BUILT_SW_SOURCE) {
    throw new Error("Could not produce an updated service worker");
  }
  return next;
}

async function readCacheInventory(page: Page): Promise<CacheInventory> {
  return page.evaluate(async () => {
    const names = (await caches.keys()).toSorted();
    const entries: Record<string, string[]> = {};
    for (const name of names) {
      const cache = await caches.open(name);
      entries[name] = (await cache.keys())
        .map((request) => new URL(request.url).pathname)
        .toSorted();
    }
    return { names, entries };
  });
}

async function waitForServiceWorkerControl(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    if (!("serviceWorker" in navigator)) {
      return false;
    }
    const registration = await navigator.serviceWorker.ready;
    return (
      registration.active?.state === "activated" &&
      navigator.serviceWorker.controller !== null
    );
  });
}

async function waitForPresenceLock(
  page: Page,
  state: "clean" | "blocked",
): Promise<void> {
  await page.waitForFunction(
    ({ prefix, suffix }) => {
      return navigator.locks
        .query()
        .then((snapshot) =>
          snapshot.held.some(
            (lock) =>
              typeof lock.name === "string" &&
              lock.name.startsWith(`${prefix}:`) &&
              lock.name.endsWith(`:${suffix}`),
          ),
        );
    },
    { prefix: site.pwa.clientLockPrefix, suffix: state },
  );
}

async function waitForHome(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: `Welcome to ${site.name}`,
    }),
  ).toBeVisible();
}

async function waitForSettings(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 1, name: SETTINGS_HEADING }),
  ).toBeVisible();
}

async function loadApp(
  page: Page,
  baseUrl: string,
  path = routes.app.home(),
): Promise<void> {
  await installWebApiRoutes(page, baseUrl, buildCompletedSession());
  await page.goto(`${baseUrl}${path}`);
}

function startPwaServer(
  options: WebDistServerOptions = {},
): Promise<Awaited<ReturnType<typeof startWebDistServer>>> {
  return startWebDistServer(options);
}

function startUpdatableServer(): {
  readonly overrides: { currentSw: string };
  readonly started: Promise<Awaited<ReturnType<typeof startWebDistServer>>>;
} {
  const overrides = { currentSw: BUILT_SW_SOURCE };
  const started = startPwaServer({
    overrides: {
      [site.pwa.serviceWorkerPath]: () => overrides.currentSw,
    },
  });
  return { overrides, started };
}

async function publishUpdateAndWaitForNotice(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
  });
  await expect(
    page.getByRole("heading", { name: enCatalog.pwa.updateTitle }),
  ).toBeVisible();
}

function assertNoPrivateCacheEntries(inventory: CacheInventory): void {
  const allEntries = Object.values(inventory.entries).flat();
  expect(allEntries.some((entry) => entry.startsWith("/api/"))).toBe(false);
  expect(allEntries).not.toContain("/index.html");
  expect(allEntries).not.toContain("/");
  expect(allEntries.every((entry) => !entry.endsWith(".map"))).toBe(true);
}

async function markSession(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.dataset["pwaMarker"] = "kept";
  });
}

async function markerPresent(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.dataset["pwaMarker"] === "kept",
  );
}

async function serviceWorkerWaiting(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return (
      registration?.waiting !== null && registration?.waiting !== undefined
    );
  });
}

async function expectNotActivated(page: Page): Promise<void> {
  expect(await serviceWorkerWaiting(page)).toBe(true);
  expect(await markerPresent(page)).toBe(true);
  expect((await readCacheInventory(page)).names).toContain(builtCacheName());
}

async function expectWaitNotice(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", {
      name: enCatalog.pwa.updateWaitingTitle,
    }),
  ).toBeVisible();
}

async function openHomeAndSettings(
  context: BrowserContext,
  baseUrl: string,
): Promise<{ readonly pageA: Page; readonly pageB: Page }> {
  const pageA = await context.newPage();
  const pageB = await context.newPage();
  await loadApp(pageA, baseUrl);
  await loadApp(pageB, baseUrl, routes.app.settings());
  await waitForHome(pageA);
  await waitForSettings(pageB);
  await waitForServiceWorkerControl(pageA);
  await waitForServiceWorkerControl(pageB);
  await waitForPresenceLock(pageA, "clean");
  await waitForPresenceLock(pageB, "clean");
  return { pageA, pageB };
}

async function assertManifestAndHeadMetadata(page: Page): Promise<void> {
  await waitForHome(page);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    site.pwa.manifestPath,
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#0f5a3f",
  );
  await expect(
    page.locator('meta[name="apple-mobile-web-app-capable"]'),
  ).toHaveAttribute("content", "yes");
  const manifestResponse = await page.evaluate(async (path) => {
    const response = await fetch(path);
    const body: unknown = await response.json();
    return {
      status: response.status,
      contentType: response.headers.get("content-type"),
      body,
    };
  }, site.pwa.manifestPath);
  expect(manifestResponse.status).toBe(HTTP_OK);
  expect(manifestResponse.contentType).toContain("application/manifest+json");
  expect(manifestResponse.body).toEqual({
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
}

async function assertFreshCacheAndOfflineFallback(
  page: Page,
  baseUrl: string,
): Promise<void> {
  await waitForServiceWorkerControl(page);
  await waitForPresenceLock(page, "clean");
  await expect
    .poll(async () => (await readCacheInventory(page)).names)
    .toEqual([builtCacheName()]);
  const inventory = await readCacheInventory(page);
  expect(inventory.entries[builtCacheName()]).toEqual(builtPrecacheUrls());
  assertNoPrivateCacheEntries(inventory);

  await page.context().setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: enCatalog.pwa.offlineTitle }),
  ).toBeVisible();
  await expect(
    page.getByText(
      enCatalog.pwa.offlineDescription.replace("{productName}", site.name),
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: enCatalog.pwa.offlineRetry }),
  ).toBeVisible();
  const offlineBody = await page.locator("body").innerText();
  expect(offlineBody).not.toContain("asha@example.com");
  expect(offlineBody).not.toContain(SETTINGS_HEADING);

  await page.context().setOffline(false);
  await page.goto(`${baseUrl}${routes.app.settings()}`);
  await waitForSettings(page);
  const afterPrivateRoute = await readCacheInventory(page);
  assertNoPrivateCacheEntries(afterPrivateRoute);
  expect(afterPrivateRoute.entries[builtCacheName()]).toEqual(
    builtPrecacheUrls(),
  );
}

function failedProfileSaveResponse(baseUrl: string) {
  return {
    status: HTTP_SERVER_ERROR,
    contentType: "application/json",
    headers: {
      "access-control-allow-origin": baseUrl,
      "access-control-allow-credentials": "true",
    },
    body: JSON.stringify({
      json: {
        defined: true,
        code: "INTERNAL",
        status: HTTP_SERVER_ERROR,
        message: "Save failed",
        data: {
          error: {
            code: "INTERNAL",
            message: "Save failed",
            requestId: "req_pwa",
          },
        },
      },
    }),
  };
}

async function interceptFailingProfileSave(
  page: Page,
  baseUrl: string,
  started: Deferred,
  release: Deferred,
): Promise<void> {
  await page.route("**/api/rpc/account/updateProfile", async (route) => {
    started.resolve();
    await release.promise;
    await route.fulfill(failedProfileSaveResponse(baseUrl));
  });
}

test("serves manifest metadata, registers public-shell-only caches and shows offline fallback", async ({
  page,
}) => {
  const started = await startPwaServer();
  try {
    await loadApp(page, started.baseUrl);
    await assertManifestAndHeadMetadata(page);
    await assertFreshCacheAndOfflineFallback(page, started.baseUrl);
  } finally {
    await stopWebDistServer(started.server);
  }
});

test("downloads an update without activation and dismisses it with Later", async ({
  page,
}) => {
  const { overrides, started } = startUpdatableServer();
  const server = await started;
  try {
    await loadApp(page, server.baseUrl);
    await waitForHome(page);
    await waitForServiceWorkerControl(page);
    await waitForPresenceLock(page, "clean");
    await markSession(page);

    overrides.currentSw = updatedServiceWorker();
    await publishUpdateAndWaitForNotice(page);
    await expect.poll(() => serviceWorkerWaiting(page)).toBe(true);
    await expectNotActivated(page);
    const whileWaiting = await readCacheInventory(page);
    expect(whileWaiting.names).toContain(builtCacheName());
    expect(whileWaiting.names).toContain(NEXT_CACHE_NAME);

    await page.getByRole("button", { name: enCatalog.pwa.updateLater }).click();
    await expect(
      page.getByRole("heading", { name: enCatalog.pwa.updateTitle }),
    ).toBeHidden();
    await expectNotActivated(page);
  } finally {
    await stopWebDistServer(server.server);
  }
});

test("applies an approved update after reload and removes the old cache", async ({
  page,
}) => {
  const { overrides, started } = startUpdatableServer();
  const server = await started;
  try {
    await loadApp(page, server.baseUrl);
    await waitForHome(page);
    await waitForServiceWorkerControl(page);
    await waitForPresenceLock(page, "clean");
    await markSession(page);

    overrides.currentSw = updatedServiceWorker();
    await publishUpdateAndWaitForNotice(page);
    const reload = page.waitForEvent("load");
    await page.getByRole("button", { name: enCatalog.pwa.updateNow }).click();
    await reload;
    await waitForHome(page);
    expect(await markerPresent(page)).toBe(false);
    await expect
      .poll(async () => (await readCacheInventory(page)).names)
      .toEqual([NEXT_CACHE_NAME]);
    const inventory = await readCacheInventory(page);
    expect(inventory.entries[NEXT_CACHE_NAME]).toEqual(builtPrecacheUrls());
    assertNoPrivateCacheEntries(inventory);
  } finally {
    await stopWebDistServer(server.server);
  }
});

test("waits for dirty, pending and failed work in another tab, then re-evaluates when resolved", async ({
  context,
}) => {
  const { overrides, started } = startUpdatableServer();
  const server = await started;
  try {
    const { pageA, pageB } = await openHomeAndSettings(context, server.baseUrl);
    const saveStarted = createDeferred();
    const releaseSave = createDeferred();
    await interceptFailingProfileSave(
      pageB,
      server.baseUrl,
      saveStarted,
      releaseSave,
    );
    const nameInput = pageB.getByLabel("Full name");
    await nameInput.fill("Asha Updated");
    await waitForPresenceLock(pageB, "blocked");
    await markSession(pageA);

    overrides.currentSw = updatedServiceWorker();
    await publishUpdateAndWaitForNotice(pageA);
    await pageA.getByRole("button", { name: enCatalog.pwa.updateNow }).click();
    await expectWaitNotice(pageA);
    await expectNotActivated(pageA);

    await pageB
      .getByRole("button", { name: enCatalog.settings.saveProfile })
      .click();
    await saveStarted.promise;
    await expectNotActivated(pageA);

    releaseSave.resolve();
    await expect(
      pageB.getByRole("button", { name: enCatalog.settings.saveProfile }),
    ).toBeEnabled();
    await expectNotActivated(pageA);

    const reload = pageA.waitForEvent("load");
    await nameInput.fill("Asha");
    await reload;
    await waitForHome(pageA);
    await expect
      .poll(async () => (await readCacheInventory(pageA)).names)
      .toEqual([NEXT_CACHE_NAME]);
    await waitForSettings(pageB);
    expect(await markerPresent(pageA)).toBe(false);
  } finally {
    await stopWebDistServer(server.server);
  }
});

async function holdClientBusy(page: Page): Promise<void> {
  await page.evaluate(
    ({ key, durationMs }) => {
      localStorage.setItem(key, "started");
      const stopAt = Date.now() + durationMs;
      while (Date.now() < stopAt) {
        // Hold the event loop so queued cross-tab messages cannot be handled.
      }
    },
    { key: BUSY_STORAGE_KEY, durationMs: BUSY_DURATION_MS },
  );
}

async function waitForBusyClientStart(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate((key) => localStorage.getItem(key), BUSY_STORAGE_KEY),
    )
    .toBe("started");
}

test("does not force activation while another client has not acknowledged", async ({
  context,
}) => {
  const { overrides, started } = startUpdatableServer();
  const server = await started;
  try {
    const pageA = await context.newPage();
    const pageB = await context.newPage();
    await loadApp(pageA, server.baseUrl);
    await loadApp(pageB, server.baseUrl);
    await waitForHome(pageA);
    await waitForHome(pageB);
    await waitForServiceWorkerControl(pageA);
    await waitForServiceWorkerControl(pageB);
    await waitForPresenceLock(pageA, "clean");
    await waitForPresenceLock(pageB, "clean");
    await markSession(pageA);

    overrides.currentSw = updatedServiceWorker();
    await publishUpdateAndWaitForNotice(pageA);

    const busy = holdClientBusy(pageB);
    await waitForBusyClientStart(pageA);
    try {
      await pageA
        .getByRole("button", { name: enCatalog.pwa.updateNow })
        .click();
      await expectWaitNotice(pageA);
      await expectNotActivated(pageA);
      const reload = pageA.waitForEvent("load", { timeout: 15_000 });
      await busy;
      await reload;
      await waitForHome(pageA);
      await expect
        .poll(async () => (await readCacheInventory(pageA)).names)
        .toEqual([NEXT_CACHE_NAME]);
      await waitForHome(pageB);
    } finally {
      await busy.catch(() => undefined);
    }
  } finally {
    await stopWebDistServer(server.server);
  }
});

test("re-evaluates when the dirty client closes", async ({ context }) => {
  const { overrides, started } = startUpdatableServer();
  const server = await started;
  try {
    const { pageA, pageB } = await openHomeAndSettings(context, server.baseUrl);
    await pageB.getByLabel("Full name").fill("Asha Updated");
    await waitForPresenceLock(pageB, "blocked");
    await markSession(pageA);

    overrides.currentSw = updatedServiceWorker();
    await publishUpdateAndWaitForNotice(pageA);
    await pageA.getByRole("button", { name: enCatalog.pwa.updateNow }).click();
    await expectWaitNotice(pageA);

    const reload = pageA.waitForEvent("load");
    await pageB.close();
    await reload;
    await waitForHome(pageA);
    await expect
      .poll(async () => (await readCacheInventory(pageA)).names)
      .toEqual([NEXT_CACHE_NAME]);
    expect(await markerPresent(pageA)).toBe(false);
  } finally {
    await stopWebDistServer(server.server);
  }
});

test("shows iOS install guidance without requiring installation", async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "One iOS guidance run");
  const started = await startPwaServer();
  try {
    const context = await browser.newContext({
      userAgent: IOS_SAFARI_USER_AGENT,
    });
    const page = await context.newPage();
    await loadApp(page, started.baseUrl);
    await waitForHome(page);
    await expect(
      page.getByRole("heading", {
        name: `Add ${site.name} to Home Screen`,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(enCatalog.pwa.iosInstallDescription),
    ).toBeVisible();
    await page
      .getByRole("button", { name: enCatalog.pwa.installLater })
      .click();
    await expect(
      page.getByRole("heading", {
        name: `Add ${site.name} to Home Screen`,
      }),
    ).toBeHidden();
    await waitForHome(page);
    await context.close();
  } finally {
    await stopWebDistServer(started.server);
  }
});
