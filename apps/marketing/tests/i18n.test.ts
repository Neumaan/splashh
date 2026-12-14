import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import { formatDocumentTitle, marketingTranslator } from "../src/lib/i18n";

describe("marketing catalog and title pattern", () => {
  it("formats every document title through the catalog pattern", () => {
    expect(formatDocumentTitle("Page not found")).toBe(
      `Page not found · ${site.name}`,
    );
    expect(formatDocumentTitle("Something went wrong")).toBe(
      `Something went wrong · ${site.name}`,
    );
  });

  it("resolves the configured English locale without a switcher", () => {
    expect(marketingTranslator.locale).toBe(site.languages.default);
    expect(marketingTranslator.format("nav.getStarted")).toBe("Get started");
    expect(marketingTranslator.format("shell.skipToContent")).toBe(
      "Skip to main content",
    );
  });

  it("renders the D156-approved tagline from the catalog", () => {
    // D226 puts rendered words in the catalog while D156 owns the approved
    // value in config; this assertion makes a one-sided edit fail loudly.
    expect(marketingTranslator.format("tagline")).toBe(site.tagline);
  });
});
