import { describe, expect, it } from "vitest";

import {
  providerEmbedFrameOrigins,
  providerEmbedKinds,
  providerEmbedPolicy,
  providerEmbedProviderIds,
} from "../provider-embeds";

/**
 * Provider embed policy invariants (D236, T06.07). Expected values come from
 * the decision log, never read back from the implementation.
 */
describe("provider embed policy (D236)", () => {
  it("declares the approved video and music kinds and providers", () => {
    expect(providerEmbedKinds).toStrictEqual(["video", "music"]);
    expect(providerEmbedProviderIds).toStrictEqual([
      "youtube",
      "vimeo",
      "spotify",
      "apple-music",
      "soundcloud",
    ]);
  });

  it("maps each provider to its exact share hosts and official origins", () => {
    expect(providerEmbedPolicy).toStrictEqual({
      youtube: {
        kind: "video",
        shareHosts: [
          "www.youtube.com",
          "youtube.com",
          "m.youtube.com",
          "youtu.be",
        ],
        canonicalOrigin: "https://www.youtube.com",
        embedOrigin: "https://www.youtube.com",
      },
      vimeo: {
        kind: "video",
        shareHosts: ["vimeo.com", "www.vimeo.com"],
        canonicalOrigin: "https://vimeo.com",
        embedOrigin: "https://player.vimeo.com",
      },
      spotify: {
        kind: "music",
        shareHosts: ["open.spotify.com"],
        canonicalOrigin: "https://open.spotify.com",
        embedOrigin: "https://open.spotify.com",
      },
      "apple-music": {
        kind: "music",
        shareHosts: ["music.apple.com"],
        canonicalOrigin: "https://music.apple.com",
        embedOrigin: "https://embed.music.apple.com",
      },
      soundcloud: {
        kind: "music",
        shareHosts: ["soundcloud.com", "www.soundcloud.com"],
        canonicalOrigin: "https://soundcloud.com",
        embedOrigin: "https://w.soundcloud.com",
      },
    });
  });

  it("keeps share hosts unique and origins exact HTTPS", () => {
    const hosts = providerEmbedProviderIds.flatMap((provider) => [
      ...providerEmbedPolicy[provider].shareHosts,
    ]);
    expect(new Set(hosts).size).toBe(hosts.length);
    for (const provider of providerEmbedProviderIds) {
      const policy = providerEmbedPolicy[provider];
      expect(providerEmbedKinds).toContain(policy.kind);
      expect(policy.canonicalOrigin).toMatch(/^https:\/\/[a-z0-9.-]+$/u);
      expect(policy.embedOrigin).toMatch(/^https:\/\/[a-z0-9.-]+$/u);
    }
  });

  it("derives frame origins from every embed origin in provider order", () => {
    expect(providerEmbedFrameOrigins).toStrictEqual([
      "https://www.youtube.com",
      "https://player.vimeo.com",
      "https://open.spotify.com",
      "https://embed.music.apple.com",
      "https://w.soundcloud.com",
    ]);
    expect(new Set(providerEmbedFrameOrigins).size).toBe(
      providerEmbedFrameOrigins.length,
    );
  });
});
