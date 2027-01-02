import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type {
  PageDocumentV1Publish,
  PublicPageSnapshot,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { providerEmbedFrameOrigins } from "@saas/config/provider-embeds";
import { contentSecurityPolicy, securityHeaders } from "@saas/config/headers";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { defaultThemePreset } from "@saas/config/themes";
import { PageRenderer, themeVariableNames } from "@saas/page-renderer";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  loadPublicProfileSnapshot,
  publicProfileSlugFromPathname,
  nextVisibilityTransitionMs,
  parseInheritedAgeSeconds,
  profileRendererLabels,
  profileResponseHeaders,
  profileUnavailableHeaders,
  publicPageRequestUrl,
  publicPageViewEndpoint,
  type ProfileFetcher,
} from "../src/lib/profile";
import { createProfileBlockRegistry } from "../src/lib/profile-registry";

const PAGE_NOW = new Date("2026-12-23T10:00:00.000Z");
const SNAPSHOT: PublicPageSnapshot = {
  slug: "asha",
  revisionId: "01980000-0000-7000-8000-000000000001",
  publishedAt: "2026-12-20T12:30:00.000Z",
  document: {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown", bio: "Sound designer." },
    blocks: [],
  },
};

const ESCAPING_DOCUMENT: PageDocumentV1Publish = {
  schemaVersion: 1,
  profile: {
    displayName: 'Asha <script>alert("name")</script>',
    bio: 'Bio <img src=x onerror=alert("bio")>',
    links: [{ network: "instagram", url: "https://instagram.com/asha" }],
  },
  blocks: [
    {
      id: "01980200-0000-7000-8000-000000000001",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "header",
      data: { text: "Work <script>alert('block')</script>" },
    },
    {
      id: "01980200-0000-7000-8000-000000000002",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "link",
      data: {
        title: 'Album <img src=x onerror=alert("link")>',
        destination: "https://asha.example/album",
        highlight: false,
        openInNewTab: true,
      },
    },
    {
      id: "01980200-0000-7000-8000-000000000003",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "video",
      data: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    },
    {
      id: "01980200-0000-7000-8000-000000000004",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "music",
      data: {
        url: "https://open.spotify.com/track/0198020012345678901234",
      },
    },
    {
      id: "01980200-0000-7000-8000-000000000005",
      placement: {},
      visibility: { hidden: true, pinned: false },
      type: "header",
      data: { text: "Hidden draft block" },
    },
  ],
};

/**
 * Test-only mutation of one unvalidated theme record: dangerous CSS values
 * replace the validated palette and body size so the renderer's own
 * re-checks are the only thing standing between them and the stylesheet.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function setDangerousThemeValues(theme: unknown): void {
  if (!isRecord(theme)) {
    throw new Error("Expected a theme object");
  }
  const light = theme["light"];
  if (!isRecord(light)) {
    throw new Error("Expected a light variant");
  }
  const lightRecord: Record<string, unknown> = light;
  lightRecord["palette"] = {
    page: "red;position:fixed",
    text: "url(javascript:alert(1))",
    accent: "#0f766e",
    onAccent: "#ffffff",
  };
  lightRecord["typography"] = { bodySize: "16;}" };
}

function renderProfile(
  document: PageDocumentV1Publish = SNAPSHOT.document,
  overrides: Partial<Parameters<typeof PageRenderer>[0]> = {},
): string {
  return renderToStaticMarkup(
    <PageRenderer
      document={document}
      now={PAGE_NOW}
      links="enabled"
      layout="split"
      labels={profileRendererLabels()}
      registry={createProfileBlockRegistry()}
      {...overrides}
    />,
  );
}

function fetcherFor(
  response: {
    readonly ok: boolean;
    readonly status: number;
    readonly payload?: unknown;
  },
  calls: string[] = [],
): ProfileFetcher {
  return {
    get: (url) => {
      calls.push(url);
      return Promise.resolve({
        ok: response.ok,
        status: response.status,
        json: () => Promise.resolve(response.payload),
      });
    },
  };
}

describe("public profile renderer labels (catalog-owned)", () => {
  it("maps every renderer label from the marketing message catalog", () => {
    expect(profileRendererLabels()).toStrictEqual({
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
      carouselGroup: "Carousel",
      carouselPrevious: "Previous",
      carouselNext: "Next",
      carouselPosition: "Item {position} of {count}",
    });
  });
});

describe("public snapshot read through the API seam", () => {
  it("builds config-owned URLs and accepts only the strict matching snapshot", async () => {
    const calls: string[] = [];
    const result = await loadPublicProfileSnapshot(
      `${site.urls.api}/`,
      "asha",
      fetcherFor({ ok: true, status: 200, payload: SNAPSHOT }, calls),
    );
    expect(result).toStrictEqual({ status: "ok", snapshot: SNAPSHOT });
    expect(calls).toEqual([
      `${site.urls.api}${routes.api.publicPage()}?slug=asha`,
    ]);
  });

  it("treats missing, malformed, mismatched and non-strict snapshots as not found", async () => {
    expect(
      await loadPublicProfileSnapshot(
        site.urls.api,
        "asha",
        fetcherFor({ ok: false, status: 404 }),
      ),
    ).toStrictEqual({ status: "not-found" });

    for (const payload of [
      { ...SNAPSHOT, slug: "other" },
      { ...SNAPSHOT, title: "Private dashboard title" },
      { ...SNAPSHOT, ownerId: "01980200-0000-7000-8000-000000000099" },
      { ...SNAPSHOT, document: { ...SNAPSHOT.document, blocks: "bad" } },
    ]) {
      expect(
        await loadPublicProfileSnapshot(
          site.urls.api,
          "asha",
          fetcherFor({ ok: true, status: 200, payload }),
        ),
      ).toStrictEqual({ status: "not-found" });
    }

    expect(
      await loadPublicProfileSnapshot(site.urls.api, "asha", {
        get: () =>
          Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.reject(new Error("invalid json")),
          }),
      }),
    ).toStrictEqual({ status: "not-found" });
  });

  it("rejects invalid slugs before any API request", async () => {
    const calls: string[] = [];
    for (const slug of [
      "",
      "Not_Allowed",
      "a".repeat(41),
      "admin",
      "asha ",
      " asha",
      "ASHA",
    ]) {
      expect(
        await loadPublicProfileSnapshot(
          site.urls.api,
          slug,
          fetcherFor({ ok: true, status: 200, payload: SNAPSHOT }, calls),
        ),
      ).toStrictEqual({ status: "not-found" });
    }
    expect(calls).toEqual([]);
  });

  it("reports upstream failures without serving HTML", async () => {
    expect(
      await loadPublicProfileSnapshot(
        site.urls.api,
        "asha",
        fetcherFor({ ok: false, status: 503 }),
      ),
    ).toStrictEqual({ status: "unavailable" });

    expect(
      await loadPublicProfileSnapshot(site.urls.api, "asha", {
        get: () => Promise.reject(new Error("network down")),
      }),
    ).toStrictEqual({ status: "unavailable" });
  });

  it("extracts only canonical profile slugs from configured pathnames", () => {
    expect(publicProfileSlugFromPathname("/@asha")).toBe("asha");
    expect(publicProfileSlugFromPathname("/@%61sha")).toBe("asha");
    expect(publicProfileSlugFromPathname("/@asha%20")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/@%20asha")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/@ASHA")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/@asha/")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/@")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/about")).toBeUndefined();
    expect(publicProfileSlugFromPathname("/@%E0%A4%A")).toBeUndefined();
  });

  it("exposes the config-owned request and beacon endpoints", () => {
    expect(publicPageRequestUrl(`${site.urls.api}/`, "asha")).toBe(
      `${site.urls.api}${routes.api.publicPage()}?slug=asha`,
    );
    expect(publicPageViewEndpoint(`${site.urls.api}/`)).toBe(
      `${site.urls.api}${routes.api.publicPageViews()}`,
    );
  });
});

describe("public profile response headers", () => {
  it("emits security headers, CSP without frame-src and revalidating cache headers", () => {
    const headers = profileResponseHeaders({
      apiOrigin: site.urls.api,
      nowMs: PAGE_NOW.getTime(),
      verifiedAtMs: PAGE_NOW.getTime(),
    });

    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(headers[name]).toBe(value);
    }
    const csp = headers["Content-Security-Policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain(`connect-src 'self' ${site.urls.api}`);
    expect(csp).not.toContain("frame-src");
    expect(headers["Cache-Control"]).toBe("max-age=0, must-revalidate");
    expect(headers["CDN-Cache-Control"]).toBe(
      `max-age=${String(limits.cache.verifiedPublicCeilingSeconds)}`,
    );
    expect(headers["Cloudflare-CDN-Cache-Control"]).toBe(
      `max-age=${String(limits.cache.verifiedPublicCeilingSeconds)}`,
    );
    expect(headers["Surrogate-Control"]).toBe(
      `max-age=${String(limits.cache.verifiedPublicCeilingSeconds)}`,
    );
    expect(headers).not.toHaveProperty("Set-Cookie");
    expect(headers).not.toHaveProperty("Vary");
  });

  it("bounds the inherited cache permission and fails closed after five minutes", () => {
    const fourMinutes = profileResponseHeaders({
      apiOrigin: site.urls.api,
      nowMs: PAGE_NOW.getTime(),
      verifiedAtMs: PAGE_NOW.getTime(),
      inheritedAgeSeconds: 240,
    });
    expect(fourMinutes["Cache-Control"]).toBe("max-age=0, must-revalidate");
    expect(fourMinutes["CDN-Cache-Control"]).toBe("max-age=60");

    const expired = profileResponseHeaders({
      apiOrigin: site.urls.api,
      nowMs: PAGE_NOW.getTime(),
      verifiedAtMs: PAGE_NOW.getTime(),
      inheritedAgeSeconds: 300,
    });
    expect(expired["Cache-Control"]).toBe("no-store");
    expect(expired["CDN-Cache-Control"]).toBe("max-age=0");
    expect(expired).not.toHaveProperty("Set-Cookie");
    expect(expired).not.toHaveProperty("Vary");
  });

  it("bounds edge caching by the next visibility transition", () => {
    const headers = profileResponseHeaders({
      apiOrigin: site.urls.api,
      nowMs: PAGE_NOW.getTime(),
      verifiedAtMs: PAGE_NOW.getTime(),
      nextVisibilityTransitionMs: PAGE_NOW.getTime() + 45_000,
    });
    expect(headers["CDN-Cache-Control"]).toBe("max-age=45");
  });

  it("makes strict refusals non-storable at every layer with the same security baseline", () => {
    const headers = profileUnavailableHeaders(site.urls.api);
    expect(headers["Cache-Control"]).toBe("no-store");
    expect(headers["CDN-Cache-Control"]).toBe("max-age=0");
    expect(headers["Cloudflare-CDN-Cache-Control"]).toBe("max-age=0");
    expect(headers["Surrogate-Control"]).toBe("max-age=0");
    expect(headers["Content-Security-Policy"]).toBe(
      contentSecurityPolicy({ apiOrigin: site.urls.api }),
    );
    expect(headers["Content-Security-Policy"]).not.toContain("frame-src");
    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(headers[name]).toBe(value);
    }
    expect(headers).not.toHaveProperty("Set-Cookie");
    expect(headers).not.toHaveProperty("Vary");
  });

  it("emits exact frame-src origins only after an approved frame source exists", () => {
    const csp = contentSecurityPolicy({
      apiOrigin: site.urls.api,
      frameSources: providerEmbedFrameOrigins,
    });
    expect(csp).toContain(`frame-src ${providerEmbedFrameOrigins.join(" ")}`);
    expect(csp).not.toContain("frame-src *");
  });

  it("parses inherited Age defensively and fails closed on malformed or negative values", () => {
    expect(parseInheritedAgeSeconds(null)).toBe(0);
    expect(parseInheritedAgeSeconds("")).toBe(0);
    expect(parseInheritedAgeSeconds("-5")).toBeUndefined();
    expect(parseInheritedAgeSeconds("abc")).toBeUndefined();
    expect(parseInheritedAgeSeconds(" 60 ")).toBe(60);
  });
});

describe("profile visibility boundary handoff", () => {
  it("finds the next future block visibility boundary", () => {
    const document: PageDocumentV1Publish = {
      ...ESCAPING_DOCUMENT,
      blocks: [
        {
          id: "01980200-0000-7000-8000-000000000010",
          placement: {},
          visibility: {
            hidden: false,
            pinned: false,
            startsAt: "2026-12-23T10:02:00.000Z",
          },
          type: "header",
          data: { text: "Soon" },
        },
        {
          id: "01980200-0000-7000-8000-000000000011",
          placement: {},
          visibility: {
            hidden: false,
            pinned: false,
            startsAt: "2026-12-23T10:04:00.000Z",
          },
          type: "header",
          data: { text: "Later" },
        },
      ],
    };
    expect(nextVisibilityTransitionMs(document, PAGE_NOW.getTime())).toBe(
      Date.parse("2026-12-23T10:02:00.000Z"),
    );
  });

  it("returns null when no future transition remains", () => {
    expect(
      nextVisibilityTransitionMs(SNAPSHOT.document, PAGE_NOW.getTime()),
    ).toBeNull();
  });
});

describe("profile rendering through the shared renderer", () => {
  it("escapes every creator text sink and renders the desktop split layout", () => {
    const markup = renderProfile(ESCAPING_DOCUMENT);

    expect(markup).toContain(
      'class="spr-page spr-width-fluid spr-layout-split spr-content-center"',
    );
    expect(markup).not.toContain('<script>alert("name")</script>');
    expect(markup).not.toContain("<script>alert('block')</script>");
    expect(markup).not.toContain("<img src=x onerror");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).toContain("&lt;img src=x onerror");
    expect(markup).not.toContain("Hidden draft block");
    expect(markup).toContain('href="https://asha.example/album"');
    expect(markup).toMatch(/target="_blank"/u);
    expect(markup).toContain("Opens in a new tab");
  });

  it("replaces Video and Music blocks with fail-closed embed activation markup", () => {
    const markup = renderProfile(ESCAPING_DOCUMENT);

    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("spr-embed");
    expect(markup).toContain('data-embed-activation=""');
    expect(markup).toContain('data-provider="youtube"');
    expect(markup).toContain('data-provider="spotify"');
    expect(markup).toContain('data-consent="denied"');
    expect(markup).toContain('aria-label="YouTube video"');
    expect(markup).toContain('aria-label="Spotify music"');
    // Consent stays denied until O-S6-02, so no dead activation control and
    // no provider iframe or frame mount content is offered to the visitor.
    expect(markup).not.toContain("data-embed-activate");
    expect(markup).not.toContain("Load video");
    expect(markup).not.toContain("Load music player");
    expect(markup).toContain(
      'href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"',
    );
    expect(markup).toContain("Open on YouTube");
    expect(markup).toContain("Open on Spotify");
    expect(markup).not.toContain("srcdoc");
  });

  it("applies only validated theme values and rejects dangerous CSS input", () => {
    expect(themeVariableNames).toContain("--spr-theme-accent");
    // A theme document carrying unvalidated, dangerous palette values can
    // never smuggle them into the generated stylesheet: every color and
    // size is re-checked before a declaration is emitted. The document is
    // mutated as raw JSON so the invalid values ride past the types.
    const themedDocument: PageDocumentV1Publish = JSON.parse(
      JSON.stringify(SNAPSHOT.document),
    );
    const unvalidated = JSON.parse(
      JSON.stringify({
        mode: "fixed-light",
        light: defaultThemePreset.light,
        dark: defaultThemePreset.dark,
      }),
    );
    setDangerousThemeValues(unvalidated);
    themedDocument.theme = unvalidated;
    const markup = renderProfile(themedDocument);
    expect(markup).toContain("--spr-theme-accent:#0f766e");
    expect(markup).not.toContain("position:fixed");
    expect(markup).not.toContain("javascript:alert");
    expect(markup).not.toContain("--spr-theme-bg:red");
    expect(markup).not.toContain("16;}");
  });
});

describe("profile route and layout source contracts", () => {
  const routeSource = readFileSync(
    fileURLToPath(new URL("../src/pages/@[slug].astro", import.meta.url)),
    "utf8",
  );
  const pageSource = readFileSync(
    fileURLToPath(
      new URL("../src/components/ProfilePage.astro", import.meta.url),
    ),
    "utf8",
  );
  const fixtureSource = readFileSync(
    fileURLToPath(
      new URL("./fixtures/profile/pages/@[slug].astro", import.meta.url),
    ),
    "utf8",
  );
  const layoutSource = readFileSync(
    fileURLToPath(
      new URL("../src/layouts/ProfileLayout.astro", import.meta.url),
    ),
    "utf8",
  );
  const beaconSource = readFileSync(
    fileURLToPath(
      new URL("../src/components/ProfileBeacon.astro", import.meta.url),
    ),
    "utf8",
  );

  it("opts the profile route into SSR with the shared renderer and zero-JS layout", () => {
    expect(routeSource).toContain("export const prerender = false");
    expect(routeSource).toContain("resolveProfileRoute");
    expect(routeSource).toContain("ProfilePage");
    expect(routeSource).not.toContain("BaseLayout");
    expect(routeSource).not.toContain("client:");
    expect(pageSource).toContain("PageRenderer");
    expect(pageSource).toContain("ProfileLayout");
    expect(pageSource).toContain("createProfileBlockRegistry");
    expect(pageSource).not.toContain("BaseLayout");
    expect(pageSource).not.toContain("client:");
    expect(fixtureSource).toContain("ProfilePage");
    expect(layoutSource).not.toMatch(/import .*BaseLayout/u);
    expect(layoutSource).not.toContain("sentry");
    expect(layoutSource).not.toContain("is:inline");
    expect(layoutSource).toContain("@saas/page-renderer/styles.css");
  });

  it("ships the beacon as a processed external first-party script with no inline/storage/cookie use", () => {
    expect(beaconSource).not.toContain("is:inline");
    expect(beaconSource).not.toContain("localStorage");
    expect(beaconSource).not.toContain("sessionStorage");
    expect(beaconSource).not.toContain("document.cookie");
    expect(beaconSource).not.toMatch(/https?:\/\//u);
    expect(beaconSource).toContain("visibilityState");
    expect(beaconSource).toContain("prerendering");
    expect(beaconSource).toContain("prerenderingchange");
    expect(beaconSource).toContain("pageshow");
    expect(beaconSource).toContain("keepalive");
    expect(beaconSource).toContain('credentials: "omit"');
  });
});
