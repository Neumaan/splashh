import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import {
  curatedFontColdLoadBytes,
  curatedFamiliesMissingScript,
  curatedFontFamilies,
  curatedFontFallbackFamily,
  curatedFontFaces,
  curatedFontFamilyKeys,
  curatedFontLicenceRecords,
  isCuratedFontFamilyDelivered,
} from "../fonts";
import {
  themeBodyFonts,
  themeHeadingFonts,
  themeStarterTypography,
} from "../themes";

/**
 * Config is data: these invariants pin the confirmed curated font library
 * (Spec 8 Q1-Q60, CUS-03/T08.03). The six families, their licence records and
 * the measured bytes of every shipped subset file are the single source the
 * contract, renderer, editor and publish review read; no other module writes
 * them as literals.
 */

const DELIVERED_FAMILIES = ["bricolage-grotesque", "dm-sans"] as const;

describe("curated font families", () => {
  it("catalogues the six confirmed families in a stable order", () => {
    expect(curatedFontFamilyKeys).toStrictEqual([
      "bricolage-grotesque",
      "dm-sans",
      "playfair-display",
      "lora",
      "space-mono",
      "noto-sans-devanagari",
    ]);
  });

  it("offers every family for both the heading and the body choice", () => {
    expect(themeHeadingFonts).toStrictEqual(curatedFontFamilyKeys);
    expect(themeBodyFonts).toStrictEqual(curatedFontFamilyKeys);
  });

  it("keeps the confirmed starter pair and its delivery", () => {
    expect(themeStarterTypography.headingFont).toBe("bricolage-grotesque");
    expect(themeStarterTypography.bodyFont).toBe("dm-sans");
    for (const key of DELIVERED_FAMILIES) {
      expect(isCuratedFontFamilyDelivered(key)).toBe(true);
    }
  });

  it("ships exactly the two platform families today; the rest await O-S8-06", () => {
    expect(
      curatedFontFamilies
        .filter((family) => family.delivered)
        .map((f) => f.key),
    ).toStrictEqual([...DELIVERED_FAMILIES]);
  });

  it("covers Devanagari only through the curated Noto fallback family", () => {
    expect(curatedFontFallbackFamily).toBe("noto-sans-devanagari");
    const devanagari = curatedFontFamilies.filter((family) =>
      family.scripts.includes("devanagari"),
    );
    expect(devanagari.map((family) => family.key)).toStrictEqual([
      "noto-sans-devanagari",
    ]);
    expect(curatedFamiliesMissingScript("devanagari")).toStrictEqual([
      "bricolage-grotesque",
      "dm-sans",
      "playfair-display",
      "lora",
      "space-mono",
    ]);
  });

  it("records a licence for every family and every shipped file", () => {
    for (const family of curatedFontFamilies) {
      expect(curatedFontLicenceRecords[family.key].licenceId).toBe("OFL-1.1");
    }
    for (const face of curatedFontFaces) {
      expect(curatedFontLicenceRecords[face.family].licenceId).toBe("OFL-1.1");
      expect(face.byteLength).toBeGreaterThan(0);
    }
  });

  it("registers a shipped latin face for each delivered family", () => {
    for (const key of DELIVERED_FAMILIES) {
      expect(
        curatedFontFaces.some(
          (face) => face.family === key && face.subset === "latin",
        ),
      ).toBe(true);
    }
  });
});

describe("curated font cold-load budget", () => {
  it("sums one latin face per distinct delivered family", () => {
    // 41248 + 36932 = 78180 bytes: the two shipped latin subsets.
    expect(curatedFontColdLoadBytes(["bricolage-grotesque", "dm-sans"])).toBe(
      78180,
    );
    expect(curatedFontColdLoadBytes(["dm-sans", "dm-sans"])).toBe(36932);
  });

  it("adds the fallback family's devanagari subset when a used family lacks the script", () => {
    // Noto Sans Devanagari has no shipped files yet (O-S8-06), so the
    // fallback contributes zero today and the budget keeps counting the
    // shipped latin subsets only.
    expect(curatedFontColdLoadBytes(["bricolage-grotesque"])).toBe(41248);
  });

  it("keeps every supported combination inside D223's initial-font ceiling", () => {
    const ceiling = limits.budgets.initialFontsKib * limits.budgets.kibBytes;
    for (const heading of curatedFontFamilyKeys) {
      for (const body of curatedFontFamilyKeys) {
        const bytes = curatedFontColdLoadBytes([heading, body]);
        expect(bytes).toBeLessThanOrEqual(ceiling);
      }
    }
  });
});

describe("uploaded font bounds", () => {
  it("pins the confirmed static-WOFF2 upload and processing bounds", () => {
    expect(limits.fonts).toStrictEqual({
      uploadMib: 2,
      decodedMib: 10,
      processingTimeoutMs: 10_000,
      processingMemoryMib: 256,
      uploadContentType: "font/woff2",
    });
  });
});
