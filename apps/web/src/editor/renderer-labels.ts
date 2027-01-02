import type { RendererLabels } from "@saas/page-renderer";

import type { WebTranslator } from "../lib/i18n";

/** Builds the catalog-backed `RendererLabels` passed to `PreviewFrame`. */
export function buildRendererLabels(translator: WebTranslator): RendererLabels {
  return {
    socialNetworks: {
      instagram: translator.format("editor.social.instagram"),
      youtube: translator.format("editor.social.youtube"),
      tiktok: translator.format("editor.social.tiktok"),
      linkedin: translator.format("editor.social.linkedin"),
      x: translator.format("editor.social.x"),
      facebook: translator.format("editor.social.facebook"),
      threads: translator.format("editor.social.threads"),
      github: translator.format("editor.social.github"),
      spotify: translator.format("editor.social.spotify"),
      website: translator.format("editor.social.website"),
      email: translator.format("editor.social.email"),
      phone: translator.format("editor.social.phone"),
    },
    video: translator.format("editor.media.videoLabel"),
    music: translator.format("editor.media.musicLabel"),
    embedTitles: {
      youtube: translator.format("editor.inspector.embedTitles.youtube"),
      vimeo: translator.format("editor.inspector.embedTitles.vimeo"),
      spotify: translator.format("editor.inspector.embedTitles.spotify"),
      "apple-music": translator.format(
        "editor.inspector.embedTitles.apple-music",
      ),
      soundcloud: translator.format("editor.inspector.embedTitles.soundcloud"),
    },
    opensInNewTab: translator.format("editor.inspector.linkOpenInNewTabLabel"),
    selectProfile: translator.format("editor.profile.selectLabel"),
    carouselGroup: translator.format("editor.preview.carouselGroup"),
    carouselPrevious: translator.format("editor.preview.carouselPrevious"),
    carouselNext: translator.format("editor.preview.carouselNext"),
    // The position template crosses the sandbox boundary as a string; the
    // renderer replaces the tokens with the slide's numbers (T08.04).
    carouselPosition: translator.format("editor.preview.carouselPosition", {
      position: POSITION_TOKEN,
      count: COUNT_TOKEN,
    }),
  };
}

const POSITION_TOKEN = "{position}";
const COUNT_TOKEN = "{count}";
