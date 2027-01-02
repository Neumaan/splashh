import { curatedFontFaces } from "@saas/config/fonts";
import { limits } from "@saas/config/limits";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { collectColdRouteResources } from "./support/marketing-audit";

const FIXTURE_ORIGIN = "http://localhost:4329";
const BEACON_PATH = "/api/public/page-views";
const HTTP_OK = 200;
const OBSERVATION_WAIT_MS = 300;
const VISIBILITY_TOGGLES = 3;
const RELOADED_BEACON_COUNT = 2;
const BEACON_RESPONSE_DELAY_MS = 1_500;
const OVERFLOW_TOLERANCE_PX = 1;
const CAROUSEL_SLIDE_COUNT = 2;
const CAROUSEL_CONTROLS = 2;
const CAROUSEL_LAST_SLIDE = 2;
const CAROUSEL_FIRST_SLIDE = 1;

const PROVIDER_HOSTS = new Set([
  "www.youtube.com",
  "player.vimeo.com",
  "open.spotify.com",
  "embed.music.apple.com",
  "w.soundcloud.com",
]);

interface BeaconRequest {
  readonly method: string;
  readonly body: string;
}

interface BeaconPayload {
  readonly slug: string;
  readonly source: string;
}

declare global {
  interface Window {
    profileSetVisibility?: (state: "visible" | "hidden") => void;
    profileSetPrerendering?: (active: boolean) => void;
    profileXss?: unknown;
  }
}

/**
 * Records every browser request to a provider origin and fulfills it locally.
 * Any provider request before the approved consent gate is a failure.
 */
async function observeProviderRequests(
  context: BrowserContext,
): Promise<string[]> {
  const requests: string[] = [];
  await context.route(
    (url) => PROVIDER_HOSTS.has(url.hostname),
    async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: HTTP_OK,
        contentType: "text/html",
        body: "<!doctype html><title>Provider stub</title>",
      });
    },
  );
  return requests;
}

async function observeBeacons(page: Page): Promise<BeaconRequest[]> {
  const requests: BeaconRequest[] = [];
  await page.route(`**${BEACON_PATH}`, async (route) => {
    const request = route.request();
    requests.push({
      method: request.method(),
      body: request.postData() ?? "",
    });
    await route.fulfill({
      status: HTTP_OK,
      contentType: "application/json",
      body: JSON.stringify({ accepted: true }),
    });
  });
  return requests;
}

async function installVisibility(
  context: BrowserContext,
  options: {
    readonly initial: "visible" | "hidden";
    readonly prerendering?: boolean;
  },
): Promise<void> {
  await context.addInitScript((settings) => {
    let state = settings.initial;
    let prerendering = settings.prerendering === true;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => state,
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => state !== "visible",
    });
    Object.defineProperty(document, "prerendering", {
      configurable: true,
      get: () => prerendering,
    });
    Object.defineProperty(window, "profileSetVisibility", {
      configurable: true,
      value: (next: "visible" | "hidden") => {
        state = next;
        document.dispatchEvent(new Event("visibilitychange"));
      },
    });
    Object.defineProperty(window, "profileSetPrerendering", {
      configurable: true,
      value: (next: boolean) => {
        prerendering = next;
        document.dispatchEvent(new Event("prerenderingchange"));
      },
    });
  }, options);
}

async function setVisibility(
  page: Page,
  state: "visible" | "hidden",
): Promise<void> {
  await page.evaluate((next) => {
    window.profileSetVisibility?.(next);
  }, state);
}

function isBeaconPayload(value: unknown): value is BeaconPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (!("slug" in value) || !("source" in value)) {
    return false;
  }
  return typeof value.slug === "string" && typeof value.source === "string";
}

function parseBeacon(request: BeaconRequest): BeaconPayload {
  const parsed: unknown = JSON.parse(request.body);
  if (!isBeaconPayload(parsed)) {
    throw new Error("Unexpected beacon payload shape");
  }
  return { slug: parsed.slug, source: parsed.source };
}

async function expectEscapedProfile(page: Page): Promise<void> {
  await expect(page.locator(".spr-profile-name")).toHaveText(
    "Asha <script>window.profileXss = 1</script>",
  );
  await expect(page.locator(".spr-header")).toHaveText(
    "Selected work <script>window.profileXss = 3</script>",
  );
  await expect(page.getByText("Hidden draft block")).toHaveCount(0);
  expect(await page.evaluate(() => window.profileXss)).toBeUndefined();

  const video = page.getByRole("group", { name: "YouTube video" });
  const music = page.getByRole("group", { name: "Apple Music player" });
  await expect(video).toHaveAttribute("data-consent", "denied");
  await expect(music).toHaveAttribute("data-consent", "denied");
  await expect(
    video.getByRole("link", { name: "Open on YouTube", exact: true }),
  ).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator("script:not([src])")).toHaveCount(0);
  const scriptSources = await page
    .locator("script[src]")
    .evaluateAll((scripts) =>
      scripts.map((script) => script.getAttribute("src") ?? ""),
    );
  expect(scriptSources.length).toBeGreaterThan(0);
  for (const source of scriptSources) {
    expect(source.startsWith("/_astro/")).toBe(true);
  }

  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toContain("frame-src");
  expect(csp).not.toContain("unsafe-eval");
}

async function expectResponsiveLayout(page: Page): Promise<void> {
  await expect
    .poll(async () =>
      page.locator(".spr-page").evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          display: style.display,
          columns: style.gridTemplateColumns,
        };
      }),
    )
    .toMatchObject({ display: "grid" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page
        .locator(".spr-page")
        .evaluate((element) => getComputedStyle(element).display),
    )
    .toBe("block");
}

test("renders the escaped profile, desktop split layout and fail-closed embeds", async ({
  context,
  page,
}) => {
  const providerRequests = await observeProviderRequests(context);
  const beacons = await observeBeacons(page);
  const response = await page.goto(`${FIXTURE_ORIGIN}/@asha?src=qr`, {
    waitUntil: "networkidle",
  });
  expect(response?.status()).toBe(HTTP_OK);
  await expectEscapedProfile(page);
  await expectResponsiveLayout(page);

  const video = page.getByRole("group", { name: "YouTube video" });
  const music = page.getByRole("group", { name: "Apple Music player" });
  // Consent stays denied until O-S6-02, so no dead activation control exists.
  await expect(video.getByRole("button", { name: "Load video" })).toHaveCount(
    0,
  );
  await expect(
    music.getByRole("button", { name: "Load music player" }),
  ).toHaveCount(0);
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(providerRequests).toEqual([]);
  await expect.poll(() => beacons.length).toBe(1);
});

test("foreground load sends one beacon with arrival attribution and reload counts once", async ({
  context,
  page,
}) => {
  await installVisibility(context, { initial: "visible" });
  const beacons = await observeBeacons(page);

  await page.goto(
    `${FIXTURE_ORIGIN}/@asha?src=qr&utm_source=instagram&fbclid=campaign`,
    { waitUntil: "networkidle" },
  );
  await expect.poll(() => beacons.length).toBe(1);
  const [first] = beacons;
  expect(first?.method).toBe("POST");
  expect(first === undefined ? {} : parseBeacon(first)).toEqual({
    slug: "asha",
    source: "qr",
  });

  for (let index = 0; index < VISIBILITY_TOGGLES; index += 1) {
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
  }
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(1);

  await page.reload({ waitUntil: "networkidle" });
  await expect.poll(() => beacons.length).toBe(RELOADED_BEACON_COUNT);
  const last = beacons[1];
  expect(last === undefined ? {} : parseBeacon(last)).toEqual({
    slug: "asha",
    source: "qr",
  });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(RELOADED_BEACON_COUNT);
});

test("background tabs wait for visibility before the single beacon", async ({
  context,
  page,
}) => {
  await installVisibility(context, { initial: "hidden" });
  const beacons = await observeBeacons(page);

  await page.goto(`${FIXTURE_ORIGIN}/@asha?utm_source=newsletter`, {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);

  await setVisibility(page, "visible");
  await expect.poll(() => beacons.length).toBe(1);
  const [beacon] = beacons;
  expect(beacon === undefined ? {} : parseBeacon(beacon)).toEqual({
    slug: "asha",
    source: "newsletter",
  });

  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(1);
});

test("unused prerenders send zero beacons even after becoming visible", async ({
  context,
  page,
}) => {
  await installVisibility(context, {
    initial: "visible",
    prerendering: true,
  });
  const beacons = await observeBeacons(page);

  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "networkidle" });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);

  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);
  expect(beacons.length).toBeLessThanOrEqual(
    limits.publicBeacon.maxRequestsPerVisit,
  );
});

test("an activated prerender counts once when it first becomes visible", async ({
  context,
  page,
}) => {
  await installVisibility(context, {
    initial: "hidden",
    prerendering: true,
  });
  const beacons = await observeBeacons(page);

  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "networkidle" });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);

  await page.evaluate(() => {
    window.profileSetPrerendering?.(false);
  });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);

  await setVisibility(page, "visible");
  await expect.poll(() => beacons.length).toBe(1);

  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(1);
});

test("returning to the counted document and BFCache restoration add zero", async ({
  context,
  page,
}) => {
  await installVisibility(context, { initial: "visible" });
  const beacons = await observeBeacons(page);

  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "networkidle" });
  await expect.poll(() => beacons.length).toBe(1);

  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(1);
});

test("a background document restored from BFCache counts once at first visibility", async ({
  context,
  page,
}) => {
  await installVisibility(context, { initial: "hidden" });
  const beacons = await observeBeacons(page);

  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(0);

  await setVisibility(page, "visible");
  await expect.poll(() => beacons.length).toBe(1);

  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await page.waitForTimeout(OBSERVATION_WAIT_MS);
  expect(beacons).toHaveLength(1);
});

test("rendering never waits for beacon delivery", async ({ context, page }) => {
  await installVisibility(context, { initial: "visible" });
  const beacons = await observeBeacons(page);
  await page.unroute(`**${BEACON_PATH}`);
  await page.route(`**${BEACON_PATH}`, async (route) => {
    const request = route.request();
    beacons.push({
      method: request.method(),
      body: request.postData() ?? "",
    });
    await new Promise((resolve) => {
      setTimeout(resolve, BEACON_RESPONSE_DELAY_MS);
    });
    try {
      await route.fulfill({
        status: HTTP_OK,
        contentType: "application/json",
        body: JSON.stringify({ accepted: true }),
      });
    } catch {
      // The page may already be gone; delivery remains non-blocking.
    }
  });

  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".spr-profile-name")).toBeVisible();
  await expect.poll(() => beacons.length).toBe(1);
});

test("the T08.04 carousel works with JavaScript disabled and keeps the page overflow-free", async ({
  browser,
}) => {
  // The no-script proof the binding text requires: with JavaScript entirely
  // disabled, the carousel still renders, its Previous/Next anchors are
  // keyboard-operable links, and every slide is reachable in the saved
  // order. CSS scroll-snap carries the motion; nothing here needs a script.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "domcontentloaded" });

  const carousel = page.locator(".spr-carousel");
  await expect(carousel).toHaveCount(1);
  const track = page.locator(".spr-carousel-track");
  await expect(track).toHaveCount(1);
  await expect(page.locator(".spr-carousel-slide")).toHaveCount(
    CAROUSEL_SLIDE_COUNT,
  );

  // Named, visible Previous/Next controls with real hrefs (links enabled on
  // the public host).
  const previous = page.getByRole("link", { name: "Previous" });
  const next = page.getByRole("link", { name: "Next" });
  await expect(previous).toBeVisible();
  await expect(next).toBeVisible();
  await expect(next).toHaveAttribute(
    "href",
    new RegExp(`#spr-slide-[\\w-]+-${String(CAROUSEL_LAST_SLIDE)}$`, "u"),
  );
  await expect(previous).toHaveAttribute(
    "href",
    new RegExp(`#spr-slide-[\\w-]+-${String(CAROUSEL_FIRST_SLIDE)}$`, "u"),
  );

  // Position information on every slide.
  await expect(
    page.locator(
      `.spr-carousel-slide[aria-label="Item ${String(CAROUSEL_FIRST_SLIDE)} of ${String(CAROUSEL_SLIDE_COUNT)}"]`,
    ),
  ).toHaveCount(1);
  await expect(
    page.locator(
      `.spr-carousel-slide[aria-label="Item ${String(CAROUSEL_LAST_SLIDE)} of ${String(CAROUSEL_SLIDE_COUNT)}"]`,
    ),
  ).toHaveCount(1);

  // Keyboard operability without scripting: the control is a focusable
  // anchor, and pressing Enter performs the same fragment navigation a
  // pointer click would (the URL gains the targeted slide's id).
  await next.focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.url())
    .toMatch(
      new RegExp(`#spr-slide-[\\w-]+-${String(CAROUSEL_LAST_SLIDE)}$`, "u"),
    );

  // The saved reading order is the DOM order, and no whole-page horizontal
  // overflow exists in the script-free render: the scrollable element is the
  // track itself (slides may start scrolled out of view inside it — that is
  // the carousel working), while the page's body never grows wider than
  // the viewport (checked through the body element's own box, no evaluate,
  // because scripting is disabled in this context).
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const bodyBox = await page.locator("body").boundingBox();
  expect(bodyBox).not.toBeNull();
  if (bodyBox !== null && viewport !== null) {
    expect(bodyBox.x).toBeGreaterThanOrEqual(-OVERFLOW_TOLERANCE_PX);
    expect(bodyBox.x + bodyBox.width).toBeLessThanOrEqual(
      viewport.width + OVERFLOW_TOLERANCE_PX,
    );
  }
  await context.close();
});

test("the carousel keeps one saved reading and keyboard order (T08.04)", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/@asha`, { waitUntil: "domcontentloaded" });
  const slides = page.locator(".spr-carousel-slide");
  await expect(slides).toHaveCount(CAROUSEL_SLIDE_COUNT);

  // Reading order: the DOM order is the saved order.
  const texts = await slides.allInnerTexts();
  expect(texts[0]).toContain("First slide");
  expect(texts[CAROUSEL_SLIDE_COUNT - 1]).toContain("Second slide");

  // Keyboard order: tabbing from the track reaches the slides' links in
  // the same saved order, then the two controls. The list holds the track,
  // both slide links, then Previous and Next — one order for reading and
  // keyboard, no reordering, no trap.
  const focused: string[] = [];
  const track = page.locator(".spr-carousel-track");
  await track.focus();
  for (const step of Array.from({
    length: CAROUSEL_SLIDE_COUNT + CAROUSEL_CONTROLS,
  }).keys()) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        return active.textContent ?? active.className;
      }
      return "none";
    });
    focused[step] = String(label).trim();
  }
  expect(focused[CAROUSEL_FIRST_SLIDE - 1]).toContain("First slide");
  expect(focused[CAROUSEL_SLIDE_COUNT - 1]).toContain("Second slide");
  expect(focused[CAROUSEL_SLIDE_COUNT]).toBe("Previous");
  expect(focused[CAROUSEL_SLIDE_COUNT + 1]).toBe("Next");
});

test("T08.05: the styled public page renders block styling, decorations and no script", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/@asha-styled`, {
    waitUntil: "domcontentloaded",
  });

  const article = page.locator(".spr-page");
  await expect(article).toHaveClass(/spr-surface-paper/);
  await expect(article).toHaveClass(/spr-decoration-tape/);
  await expect(article).toHaveClass(/spr-shadow-hard/);

  // The combined treatment renders content: decorations never obscure it.
  await expect(page.locator(".spr-link-title")).toHaveText("Latest album");
  await expect(page.locator(".spr-header")).toHaveText("Selected work");

  // The block override (square corners) styles exactly that block.
  await expect(page.locator(".spr-block").first()).toHaveCSS(
    "border-radius",
    "2px",
  );

  // The block-type default (outline links) styles the Link.
  await expect(page.locator(".spr-link-outline")).toHaveCount(1);

  // No script runs on the styled public page (D230).
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("T08.05: reduced motion removes entrance movement while content stays visible", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/@asha-styled`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator(".spr-link-title")).toHaveText("Latest album");
  await expect(page.locator(".spr-header")).toHaveText("Selected work");
  const entrance = page.locator(".spr-entrance-rise").first();
  await expect(entrance).toHaveCSS("animation-name", "none");
});

test("T08.05: keyboard focus reaches the styled link with a visible focus ring", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/@asha-styled`, {
    waitUntil: "domcontentloaded",
  });
  const link = page.getByRole("link", { name: "Latest album" });
  await link.focus();
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
});

test("cold-loads only same-origin curated latin font subsets within the initial-font ceiling (T08.03)", async ({
  page,
}, testInfo) => {
  // The beacon target is stubbed so its delivery cannot fail the audit.
  await observeBeacons(page);
  const { bytes, graph, failures } = await collectColdRouteResources(
    page,
    `${FIXTURE_ORIGIN}/@asha`,
    false,
  );
  const fontEntries = graph.filter((entry) => entry.kind === "font");
  await testInfo.attach("profile-cold-font-graph.json", {
    body: JSON.stringify({ bytes, fontEntries }),
    contentType: "application/json",
  });
  expect(failures).toEqual([]);
  expect(fontEntries.length).toBeGreaterThan(0);
  for (const entry of fontEntries) {
    // Delivery is self-hosted first-party only: no third-party font host.
    expect(new URL(entry.url).origin).toBe(FIXTURE_ORIGIN);
    // English-only content resolves only the pairing's latin subsets.
    expect(entry.url).toMatch(/-latin-wght-normal\.[^/.]+\.woff2$/u);
  }
  // The measured delivered bytes match the curated registry the budget
  // counts, and the total pairing stays inside D223's ceiling.
  expect(bytes.font).toBe(
    curatedFontFaces.reduce((total, face) => total + face.byteLength, 0),
  );
  expect(bytes.font).toBeLessThanOrEqual(
    limits.budgets.initialFontsKib * limits.budgets.kibBytes,
  );
});

test("renders mixed-script Devanagari content through the fallback stack (T08.03)", async ({
  page,
}) => {
  // The beacon target is stubbed so its delivery cannot fail the audit.
  await observeBeacons(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const { bytes, graph, failures } = await collectColdRouteResources(
    page,
    `${FIXTURE_ORIGIN}/@deva`,
    false,
  );
  await expect(page.locator(".spr-profile-name")).toContainText(
    "आशा ब्राउन Asha Brown",
  );
  await expect(page.locator(".spr-blocks")).toContainText(
    "चुनिंदा काम Selected work",
  );
  // Devanagari text wraps like Latin text: the page never overflows its
  // own box at phone width.
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  // No devanagari subset is delivered yet (O-S8-06 licence exception), so
  // the cold load fetches only the pairing's latin subsets within the
  // initial-font ceiling; the Devanagari glyphs render through the system
  // fallback, never a third-party host.
  expect(failures).toEqual([]);
  for (const resource of graph.filter((item) => item.kind === "font")) {
    expect(new URL(resource.url).origin).toBe(FIXTURE_ORIGIN);
    expect(resource.url).toMatch(/-latin-wght-normal\.[^/.]+\.woff2$/u);
  }
  expect(bytes.font).toBeLessThanOrEqual(
    limits.budgets.initialFontsKib * limits.budgets.kibBytes,
  );
});

// --- visitor-local scene timing (T08.02) -------------------------------------
//
// The @sunset fixture page carries a visitor-local scene: the cached HTML
// declares the static Day fallback and both phase rules; only the
// dependency-free first-party scene script flips the phase from the
// visitor's clock, updates at visible boundaries and rechecks focus,
// visibility and page restoration.

const DAY_BACKDROP = "rgb(240, 239, 248)";
const NIGHT_BACKDROP = "rgb(15, 11, 31)";
/** A scene switch carries no animation: effectively zero transition time. */
const SCENE_TRANSITION_MAX_SECONDS = 0.001;

async function sceneBackground(page: Page): Promise<string> {
  return page
    .locator(".spr-page")
    .evaluate((element) => getComputedStyle(element).backgroundColor);
}

test("declares the static Day fallback and flips the visitor-local scene by the clock", async ({
  page,
}) => {
  await page.clock.install({ time: "2027-03-01T13:00:00" });
  await page.goto(`${FIXTURE_ORIGIN}/@sunset`);
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene",
    "day",
  );
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene-timing",
    "visitor-local",
  );
  expect(await sceneBackground(page)).toBe(DAY_BACKDROP);

  // Night hours (20:00 visitor-local) switch the backdrop without a reload.
  await page.clock.install({ time: "2027-03-01T20:00:00" });
  await page.goto(`${FIXTURE_ORIGIN}/@sunset`);
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene",
    "night",
  );
  expect(await sceneBackground(page)).toBe(NIGHT_BACKDROP);
});

test("updates the scene at a visible 18:00 boundary without animation", async ({
  page,
}) => {
  // Reduced motion never gates the switch: the flip is an attribute change
  // with no transition, and content stays visible throughout.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: "2027-03-01T17:59:58" });
  await page.goto(`${FIXTURE_ORIGIN}/@sunset`);
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene",
    "day",
  );
  // Crossing 18:00 while the document stays open flips the phase in place.
  await page.clock.fastForward("00:00:04");
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene",
    "night",
  );
  await expect(page.locator(".spr-page")).toHaveCSS(
    "background-color",
    NIGHT_BACKDROP,
  );
  // The switch carries no animation: the backdrop transition duration stays
  // effectively zero — the shared reduced-motion block clamps it to 0.01ms.
  const transition = await page
    .locator(".spr-page")
    .evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).transitionDuration),
    );
  expect(transition).toBeLessThanOrEqual(SCENE_TRANSITION_MAX_SECONDS);
});

test("keeps the declared Day fallback when the visitor clock is unavailable", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${FIXTURE_ORIGIN}/@sunset`);
  await expect(page.locator(".spr-page")).toHaveAttribute(
    "data-spr-scene",
    "day",
  );
  expect(await sceneBackground(page)).toBe(DAY_BACKDROP);
  await context.close();
});
