import { providerEmbedProviderIds } from "@saas/config/provider-embeds";
import { describe, expect, it } from "vitest";

import {
  EMBED_ACTIVATION_KEYS,
  EMBED_PROVIDER_NAME_KEYS,
  EMBED_TITLE_KEYS,
} from "../src/lib/embed";
import { marketingTranslator } from "../src/lib/i18n";

describe("marketing provider embed catalog mapping", () => {
  it("maps every configured provider to an accessible title and provider name", () => {
    for (const provider of providerEmbedProviderIds) {
      const title = marketingTranslator.format(EMBED_TITLE_KEYS[provider]);
      const name = marketingTranslator.format(
        EMBED_PROVIDER_NAME_KEYS[provider],
      );
      expect(title.length).toBeGreaterThan(0);
      expect(name.length).toBeGreaterThan(0);
      expect(title).toContain(name);
    }
  });

  it("maps both embed kinds to non-empty activation labels", () => {
    expect(marketingTranslator.format(EMBED_ACTIVATION_KEYS.video)).toBe(
      "Load video",
    );
    expect(marketingTranslator.format(EMBED_ACTIVATION_KEYS.music)).toBe(
      "Load music player",
    );
  });

  it("formats the persistent provider link label with the provider name", () => {
    expect(
      marketingTranslator.format("embed.openProvider", { provider: "Vimeo" }),
    ).toBe("Open on Vimeo");
  });
});
