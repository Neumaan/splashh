/**
 * Behaviors under test — T05.16 add-a-language fixture & IANA timezone validation:
 *
 * 1. Runtime `site.languages` stays English-only (`en`, `["en"]`, `en-US`, `ltr`) and is
 *    never mutated when a test clones/extends policy to add a second language.
 * 2. Adding a second RTL locale (`ar`, `dir: "rtl"`, formatting locale `ar-EG`) via a local
 *    test fixture enables `isSupportedLocale`, regional fallback (`ar-EG -> ar -> en`),
 *    Arabic ICU plural categories (`zero`, `one`, `two`, `few`, `many`, `other`), rich-text
 *    slots, and `ar-EG` `Intl` formatting without modifying `@saas/i18n` code.
 * 3. `validateCatalog` enforces completeness and ICU argument/tag parity across locales,
 *    failing loudly on missing keys, extra keys, placeholder mismatches, and tag mismatches.
 * 4. `isValidTimeZone` accepts valid IANA zones and rejects empty or unknown identifiers.
 */
import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  type LanguagePolicy,
  type MessageCatalog,
  createFormatters,
  createTranslator,
  isSupportedLocale,
  isValidTimeZone,
  resolveLocaleFallbackChain,
  validateCatalog,
} from "../index";

const ENGLISH_FIXTURE = {
  common: {
    brand: "Splashh",
    legal: "Accept <terms>Terms</terms> for {productName}.",
  },
  counts: {
    subscribers:
      "{count, plural, zero {No subscribers} one {# subscriber} two {# subscribers} few {# subscribers} many {# subscribers} other {# subscribers}}",
  },
} as const satisfies MessageCatalog;

const ARABIC_FIXTURE = {
  common: {
    brand: "سبلاش",
    legal: "وافق على <terms>الشروط</terms> لـ {productName}.",
  },
  counts: {
    subscribers:
      "{count, plural, zero {لا يوجد مشتركون} one {مشترك واحد} two {مشتركان} few {# مشتركين} many {# مشتركًا} other {# مشترك}}",
  },
} as const satisfies MessageCatalog;

function buildRtlLanguageFixture(): LanguagePolicy {
  return {
    defaultLocale: site.languages.default,
    supportedLocales: [...site.languages.supported, "ar"],
    formattingLocale: "ar-EG",
    direction: "rtl",
  };
}

describe("T05.16 add-a-language fixture (second RTL locale without runtime config mutation)", () => {
  it("keeps runtime site.languages English-only and immutable", () => {
    const fixturePolicy = buildRtlLanguageFixture();

    expect(fixturePolicy.supportedLocales).toStrictEqual(["en", "ar"]);
    expect(fixturePolicy.direction).toBe("rtl");
    expect(fixturePolicy.formattingLocale).toBe("ar-EG");

    expect(site.languages).toStrictEqual({
      default: "en",
      supported: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });
    expect(isSupportedLocale("ar")).toBe(false);
    expect(isSupportedLocale("ar", fixturePolicy.supportedLocales)).toBe(true);
  });

  it("validates catalog completeness and rejects missing keys or mismatched placeholders/tags", () => {
    expect(
      validateCatalog(ENGLISH_FIXTURE, { ar: ARABIC_FIXTURE }),
    ).toStrictEqual({ valid: true, issues: [] });

    const incompleteArabic = {
      common: {
        brand: "سبلاش",
        legal: "وافق على <policy>الشروط</policy> لـ {wrongArg}.",
      },
      extra: {
        unused: "مفتاح إضافي",
      },
    };

    const result = validateCatalog(ENGLISH_FIXTURE, { ar: incompleteArabic });
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toStrictEqual([
      "PLACEHOLDER_MISMATCH",
      "TAG_MISMATCH",
      "MISSING_KEY",
      "EXTRA_KEY",
    ]);
  });

  it("resolves regional RTL fallback chain, Arabic plurals, and ar-EG formatting", () => {
    const fixturePolicy = buildRtlLanguageFixture();
    const chain = resolveLocaleFallbackChain({
      locale: "ar-EG",
      supportedLocales: fixturePolicy.supportedLocales,
      defaultLocale: fixturePolicy.defaultLocale,
    });
    expect(chain).toStrictEqual(["ar-EG", "ar", "en"]);

    const arabicTranslator = createTranslator({
      englishCatalog: ENGLISH_FIXTURE,
      catalogs: { ar: ARABIC_FIXTURE },
      locale: "ar-EG",
      supportedLocales: fixturePolicy.supportedLocales,
      defaultLocale: fixturePolicy.defaultLocale,
    });

    expect(arabicTranslator.locale).toBe("ar");
    expect(arabicTranslator.format("counts.subscribers", { count: 0 })).toBe(
      "لا يوجد مشتركون",
    );
    expect(arabicTranslator.format("counts.subscribers", { count: 1 })).toBe(
      "مشترك واحد",
    );
    expect(arabicTranslator.format("counts.subscribers", { count: 2 })).toBe(
      "مشتركان",
    );
    expect(arabicTranslator.format("counts.subscribers", { count: 5 })).toBe(
      "5 مشتركين",
    );

    const arabicFormatters = createFormatters({
      locale: fixturePolicy.formattingLocale,
      timeZone: "Asia/Kolkata",
    });
    const englishFormatters = createFormatters();

    // CLDR ar-EG uses Arabic-Indic digits (١٢٬٤٨٠) while en-US uses ASCII digits (12,480).
    expect(arabicFormatters.formatNumber(12480)).toBe("١٢٬٤٨٠");
    expect(englishFormatters.formatNumber(12480)).toBe("12,480");
    expect(arabicFormatters.formatPluralCategory(0)).toBe("zero");
    expect(arabicFormatters.formatPluralCategory(1)).toBe("one");
    expect(arabicFormatters.formatPluralCategory(2)).toBe("two");
    expect(arabicFormatters.formatPluralCategory(3)).toBe("few");
    expect(arabicFormatters.formatPluralCategory(11)).toBe("many");
    expect(arabicFormatters.formatPluralCategory(100)).toBe("other");
  });
});

describe("isValidTimeZone", () => {
  it.each([
    { timeZone: "UTC", valid: true },
    { timeZone: "America/New_York", valid: true },
    { timeZone: "Asia/Kolkata", valid: true },
    { timeZone: "  Asia/Kolkata  ", valid: true },
    { timeZone: "", valid: false },
    { timeZone: "   ", valid: false },
    { timeZone: "Mars/Olympus_Mons", valid: false },
  ])("validates IANA timeZone $timeZone as $valid", ({ timeZone, valid }) => {
    expect(isValidTimeZone(timeZone)).toBe(valid);
  });
});
