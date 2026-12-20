/**
 * Provider-embed policy (D236, T06.07): the exact HTTPS share hosts, canonical
 * provider origins and official embed origins for the supported Video and
 * Music providers. The parser in `@saas/api-contract` reads these values and
 * derives only official iframe URLs from parsed identifiers; the public host
 * scopes its `frame-src` policy to `providerEmbedFrameOrigins`.
 */
export const providerEmbedKinds = ["video", "music"] as const;
export type ProviderEmbedKind = (typeof providerEmbedKinds)[number];

export const providerEmbedProviderIds = [
  "youtube",
  "vimeo",
  "spotify",
  "apple-music",
  "soundcloud",
] as const;
export type ProviderEmbedProviderId = (typeof providerEmbedProviderIds)[number];

export interface ProviderEmbedPolicy {
  readonly kind: ProviderEmbedKind;
  readonly shareHosts: readonly string[];
  readonly canonicalOrigin: string;
  readonly embedOrigin: string;
}

export const providerEmbedPolicy = {
  youtube: {
    kind: "video",
    shareHosts: ["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"],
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
} as const satisfies Record<ProviderEmbedProviderId, ProviderEmbedPolicy>;

/**
 * The exact frame origins a public page may add to `frame-src` once a visitor
 * activates a provider embed (D236). Derived from the policy above so the
 * allow-list and the embed derivation cannot drift apart.
 */
export const providerEmbedFrameOrigins: readonly string[] =
  providerEmbedProviderIds.map(
    (provider) => providerEmbedPolicy[provider].embedOrigin,
  );
