import { providerEmbedFrameOrigins } from "@saas/config/provider-embeds";
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { startWebDistServer, stopWebDistServer } from "./support/web-harness";

const FIXTURE_ORIGIN = "http://localhost:4328";
const HTTP_OK = 200;
const OBSERVATION_WAIT_MS = 250;
const PREVIEW_READY_TYPE = "saas.page.preview-ready";
const PREVIEW_READY_FLAG = "previewReadyObserved";

const VIDEO_CANONICAL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const VIDEO_EMBED = "https://www.youtube.com/embed/dQw4w9WgXcQ";
const MUSIC_CANONICAL =
  "https://music.apple.com/us/album/some-album/1440857781?i=1440857782";
const MUSIC_EMBED =
  "https://embed.music.apple.com/us/album/some-album/1440857781?i=1440857782";

const PROVIDER_HOSTS = new Set([
  "www.youtube.com",
  "player.vimeo.com",
  "open.spotify.com",
  "embed.music.apple.com",
  "w.soundcloud.com",
]);

const PREVIEW_LABELS = {
  socialNetworks: {
    instagram: "Instagram",
    youtube: "YouTube",
    tiktok: "TikTok",
    linkedin: "LinkedIn",
    x: "X",
    facebook: "Facebook",
    threads: "Threads",
    github: "GitHub",
    spotify: "Spotify",
    website: "Website",
    email: "Email",
    phone: "Phone",
  },
  video: "Video",
  music: "Music",
  embedTitles: {
    youtube: "YouTube video",
    vimeo: "Vimeo video",
    spotify: "Spotify music",
    "apple-music": "Apple Music player",
    soundcloud: "SoundCloud player",
  },
  opensInNewTab: "Opens in a new tab",
  selectProfile: "Select public profile",
  // T08.04: the preview-message schema requires the complete host label
  // set, which now includes the carousel labels even when the document has
  // no carousel section.
  carouselGroup: "Carousel",
  carouselPrevious: "Previous",
  carouselNext: "Next",
  carouselPosition: "Item {position} of {count}",
};

const PREVIEW_MESSAGE = {
  type: "saas.page.preview",
  document: {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [
      {
        id: "01980200-0000-7000-8000-000000000041",
        placement: {},
        visibility: { hidden: false, pinned: false },
        type: "video",
        data: { url: VIDEO_CANONICAL },
      },
      {
        id: "01980200-0000-7000-8000-000000000042",
        placement: {},
        visibility: { hidden: false, pinned: false },
        type: "music",
        data: { url: MUSIC_CANONICAL },
      },
    ],
  },
  now: "2026-12-19T00:00:00.000Z",
  width: "desktop",
  // The draft carries no uploaded fonts, so the host would send no sources
  // (T08.03): the strict preview protocol requires the field.
  fonts: [],
  labels: PREVIEW_LABELS,
};

/**
 * Records every browser request to a provider origin and fulfills it locally
 * with inert HTML, so the suite observes real network attempts offline.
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

/**
 * The preview entry announces readiness only after installing its message
 * listener, so wait for that signal before a host posts into the page. Without
 * it, WebKit can accept `networkidle` before the entry listener mounts under
 * full-suite load and silently drop the preview message (D230 handshake).
 */
async function openPreview(page: Page, url: string): Promise<void> {
  await page.addInitScript(
    ({ flag, readyType }) => {
      globalThis.addEventListener("message", (event) => {
        const data: unknown = event.data;
        if (
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === readyType
        ) {
          Reflect.set(globalThis, flag, true);
        }
      });
    },
    { flag: PREVIEW_READY_FLAG, readyType: PREVIEW_READY_TYPE },
  );
  await page.goto(url, { waitUntil: "networkidle" });
  await expect
    .poll(() =>
      page.evaluate(
        (flag) => Reflect.get(globalThis, flag) === true,
        PREVIEW_READY_FLAG,
      ),
    )
    .toBe(true);
}

async function expectProviderLink(
  container: Locator,
  name: string,
  href: string,
): Promise<void> {
  const link = container.getByRole("link", { name, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", href);
}

test("denied consent makes zero provider requests and keeps provider links visible", async ({
  context,
  page,
}) => {
  const requests = await observeProviderRequests(context);
  const response = await page.goto(`${FIXTURE_ORIGIN}/denied/`, {
    waitUntil: "networkidle",
  });
  expect(response?.status()).toBe(HTTP_OK);

  const video = page.getByRole("group", { name: "YouTube video" });
  const music = page.getByRole("group", { name: "Apple Music player" });
  await expect(video.getByText("YouTube video")).toBeVisible();
  await expect(music.getByText("Apple Music player")).toBeVisible();
  await expectProviderLink(video, "Open on YouTube", VIDEO_CANONICAL);
  await expectProviderLink(music, "Open on Apple Music", MUSIC_CANONICAL);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(requests).toEqual([]);

  await video.getByRole("button", { name: "Load video" }).click();
  await music.getByRole("button", { name: "Load music player" }).click();
  await page.waitForTimeout(OBSERVATION_WAIT_MS);

  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(video.getByText("YouTube video")).toBeVisible();
  await expect(video.getByRole("button", { name: "Load video" })).toBeVisible();
  expect(requests).toEqual([]);
});

test("the fixture page scopes frame-src to the configured provider origins", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/granted/`);
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(policy).toContain(`frame-src ${providerEmbedFrameOrigins.join(" ")}`);
  expect(policy).not.toContain("frame-src *");
});

test("granted consent loads official iframes only after keyboard activation", async ({
  context,
  page,
}) => {
  const requests = await observeProviderRequests(context);
  await page.goto(`${FIXTURE_ORIGIN}/granted/`, { waitUntil: "networkidle" });
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(requests).toEqual([]);

  const video = page.getByRole("group", { name: "YouTube video" });
  const music = page.getByRole("group", { name: "Apple Music player" });
  const videoControl = video.getByRole("button", { name: "Load video" });
  await videoControl.focus();
  await page.keyboard.press("Enter");
  const videoFrame = video.locator("iframe");
  await expect(videoFrame).toHaveAttribute("src", VIDEO_EMBED);
  await expect(videoFrame).toHaveAttribute("title", "YouTube video");
  await expect(videoFrame).toBeFocused();
  await expect(videoControl).toBeHidden();
  await expect(video.getByText("YouTube video")).toBeHidden();
  await expectProviderLink(video, "Open on YouTube", VIDEO_CANONICAL);
  await expect.poll(() => requests.includes(VIDEO_EMBED)).toBe(true);

  await music.getByRole("button", { name: "Load music player" }).click();
  const musicFrame = music.locator("iframe");
  await expect(musicFrame).toHaveAttribute("src", MUSIC_EMBED);
  await expect(musicFrame).toHaveAttribute("title", "Apple Music player");
  await expect.poll(() => requests.includes(MUSIC_EMBED)).toBe(true);
  await expectProviderLink(music, "Open on Apple Music", MUSIC_CANONICAL);
  expect(
    requests.every((url) => url === VIDEO_EMBED || url === MUSIC_EMBED),
  ).toBe(true);
});

test("preview renders inert embed presentation with zero provider requests", async ({
  context,
  page,
}) => {
  const requests = await observeProviderRequests(context);
  const started = await startWebDistServer();
  try {
    await openPreview(page, `${started.baseUrl}/preview.html`);
    expect(requests).toEqual([]);
    await page.evaluate((message) => {
      window.postMessage(message, window.location.origin);
    }, PREVIEW_MESSAGE);

    const video = page.getByRole("group", { name: "YouTube video" });
    const music = page.getByRole("group", { name: "Apple Music player" });
    await expect(video.locator(".spr-embed-placeholder")).toHaveText(
      "YouTube video",
    );
    await expect(music.locator(".spr-embed-placeholder")).toHaveText(
      "Apple Music player",
    );
    const videoLink = video.locator(".spr-embed-link");
    const musicLink = music.locator(".spr-embed-link");
    await expect(videoLink).toHaveText(VIDEO_CANONICAL);
    await expect(musicLink).toHaveText(MUSIC_CANONICAL);
    await expect(videoLink).not.toHaveAttribute("href", /.*/u);
    await expect(musicLink).not.toHaveAttribute("href", /.*/u);
    await expect(page.locator("iframe")).toHaveCount(0);
    // The host profile selector is the only button; no provider control loads.
    await expect(page.getByRole("button")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Select public profile" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Load|Play/u })).toHaveCount(
      0,
    );
    await page.waitForTimeout(OBSERVATION_WAIT_MS);
    expect(requests).toEqual([]);
  } finally {
    await stopWebDistServer(started.server);
  }
});
