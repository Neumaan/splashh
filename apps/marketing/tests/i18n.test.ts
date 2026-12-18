/**
 * Behaviours under test — marketing English-only policy, shell parity, and Intl formatting:
 *
 * 1. Title pattern formats every page title via `seo.titlePattern`.
 * 2. Marketing translator resolves `site.languages.default` (`en`) with no switcher.
 * 3. `site.languages` enforces `en` / `en-US` / `ltr` (`supported.length === 1`),
 *    `BaseLayout.astro` binds `<html lang={site.languages.default} dir={site.languages.direction}>`,
 *    routes stay unprefixed, `hreflang` stays empty, and zero language switchers appear.
 * 4. `marketingFormatters` matches server/client `en-US` `Intl` output deterministically.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  formatDocumentTitle,
  marketingFormatters,
  marketingTranslator,
} from "../src/lib/i18n";
import { buildMarketingSeo } from "../src/lib/seo";

const BASE_LAYOUT_PATH = fileURLToPath(
  new URL("../src/layouts/BaseLayout.astro", import.meta.url),
);
const UTILITY_LAYOUT_PATH = fileURLToPath(
  new URL("../src/layouts/UtilityLayout.astro", import.meta.url),
);
const SITE_HEADER_PATH = fileURLToPath(
  new URL("../src/components/SiteHeader.astro", import.meta.url),
);
const SITE_FOOTER_PATH = fileURLToPath(
  new URL("../src/components/SiteFooter.astro", import.meta.url),
);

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

describe("T05.16 English-only marketing shell, unprefixed routes, and Intl formatting", () => {
  it("wires BaseLayout and UtilityLayout <html lang dir> to config and omits language switchers", () => {
    expect(site.languages).toStrictEqual({
      default: "en",
      supported: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });

    const baseLayout = readFileSync(BASE_LAYOUT_PATH, "utf8");
    const utilityLayout = readFileSync(UTILITY_LAYOUT_PATH, "utf8");
    const header = readFileSync(SITE_HEADER_PATH, "utf8");
    const footer = readFileSync(SITE_FOOTER_PATH, "utf8");

    expect(baseLayout).toContain(
      "<html lang={site.languages.default} dir={site.languages.direction}>",
    );
    expect(baseLayout).not.toMatch(
      /language-switch|locale-switch|hreflang|<select/iu,
    );
    expect(utilityLayout).toContain(
      "<html lang={site.languages.default} dir={site.languages.direction}>",
    );
    expect(utilityLayout).not.toMatch(
      /language-switch|locale-switch|hreflang|<select/iu,
    );
    expect(header).not.toMatch(/language-switch|locale-switch|<select/iu);
    expect(footer).not.toMatch(/language-switch|locale-switch|<select/iu);
    expect(footer).toContain("marketingFormatters.formatNumber");
  });

  it("keeps marketing routes unprefixed and omits hreflang while English-only", () => {
    const homeRoute = routes.marketing.home();
    expect(homeRoute).toBe("/");
    expect(homeRoute).not.toMatch(/^\/en(?:\/|$)/u);

    const seo = buildMarketingSeo({
      title: site.name,
      description: site.tagline,
      pathname: homeRoute,
    });
    expect(seo.canonical).toBe(`${site.urls.marketing}/`);
    expect(seo.hreflang).toStrictEqual([]);
  });

  it("formats numbers, dates, and plurals in en-US via marketingFormatters", () => {
    expect(marketingFormatters.locale).toBe("en-US");
    expect(marketingFormatters.timeZone).toBe("UTC");
    expect(marketingFormatters.formatNumber(2026, { useGrouping: false })).toBe(
      "2026",
    );
    expect(marketingFormatters.formatNumber(12480)).toBe("12,480");
    expect(
      marketingFormatters.formatDate("2026-12-15T01:30:00.000Z", {
        timeZone: "Asia/Kolkata",
      }),
    ).toBe("Dec 15, 2026");
    expect(
      marketingFormatters.formatDate("2026-12-15T01:30:00.000Z", {
        timeZone: "America/New_York",
      }),
    ).toBe("Dec 14, 2026");
    expect(marketingFormatters.formatPluralCategory(1)).toBe("one");
    expect(marketingFormatters.formatPluralCategory(2)).toBe("other");
  });
});
