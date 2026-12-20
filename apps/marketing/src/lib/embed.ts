import type {
  ProviderEmbedKind,
  ProviderEmbedProviderId,
} from "@saas/config/provider-embeds";

import type { MarketingMessageKey } from "./i18n";

/**
 * Provider-embed catalog keys (D236, T06.07). The public host renders
 * accessible provider-specific titles and provider names from the marketing
 * catalog, so no provider literal lives in a component.
 */
export const EMBED_TITLE_KEYS = {
  youtube: "embed.titles.youtube",
  vimeo: "embed.titles.vimeo",
  spotify: "embed.titles.spotify",
  "apple-music": "embed.titles.apple-music",
  soundcloud: "embed.titles.soundcloud",
} as const satisfies Record<ProviderEmbedProviderId, MarketingMessageKey>;

export const EMBED_PROVIDER_NAME_KEYS = {
  youtube: "embed.providerNames.youtube",
  vimeo: "embed.providerNames.vimeo",
  spotify: "embed.providerNames.spotify",
  "apple-music": "embed.providerNames.apple-music",
  soundcloud: "embed.providerNames.soundcloud",
} as const satisfies Record<ProviderEmbedProviderId, MarketingMessageKey>;

export const EMBED_ACTIVATION_KEYS = {
  video: "embed.activate.video",
  music: "embed.activate.music",
} as const satisfies Record<ProviderEmbedKind, MarketingMessageKey>;
