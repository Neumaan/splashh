import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import { site } from "../site";
import {
  defaultThemePresetId,
  newPageThemeMode,
  sceneDayEndHourExclusive,
  sceneDayStartHour,
  scenePhaseForHour,
  scenePhases,
  sceneTimings,
  themeAlignments,
  themeBackdropKinds,
  themeBlockGaps,
  themeBodyFonts,
  themeBodySizes,
  themeButtonHeights,
  themeContentWidths,
  themeCornerStyles,
  themeEntrances,
  themeGradientAngleDefault,
  themeHeadingFonts,
  themeLinkStyles,
  themeModes,
  themeOverlayOpacityDefaultPercent,
  themeOverlayOpacityStepPercent,
  themePresets,
  themeShadowStyles,
  themeStarterControls,
  themeStarterSurface,
  themeStarterTypography,
  type ThemePreset,
  type ThemePresetVariantValues,
} from "../themes";

/**
 * Config is data: these invariants pin the confirmed T08.01 appearance policy
 * (Spec 8 Q1–Q60) and the six launch presets the contract and renderer rely
 * on. Contrast is recomputed here from the WCAG 2.2 relative-luminance
 * formula, so a preset that no longer meets AA fails independently of the
 * stored values.
 */

const HEX_COLOR = /^#[0-9a-f]{6}$/u;
const AA_TEXT_MINIMUM = 4.5;
const AA_BOUNDARY_MINIMUM = 3;
const PRESET_VARIANTS = ["light", "dark"] as const;

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((index) =>
    Number.parseInt(hex.slice(index, index + 2), 16),
  );
  const linear = channels.map((value) => {
    const part = value / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (linear[0] ?? 0) +
    0.7152 * (linear[1] ?? 0) +
    0.0722 * (linear[2] ?? 0)
  );
}

function contrastRatio(one: string, other: string): number {
  const first = relativeLuminance(one);
  const second = relativeLuminance(other);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

function variantsOf(preset: ThemePreset): readonly ThemePresetVariantValues[] {
  return PRESET_VARIANTS.map((variant) => preset[variant]);
}

describe("themes - Spec 8 confirmed finite controls (T08.01)", () => {
  it("pins the finite appearance value sets", () => {
    expect(themeModes).toStrictEqual([
      "fixed-light",
      "fixed-dark",
      "visitor-system",
    ]);
    expect(themeBodySizes).toStrictEqual([14, 16, 18]);
    expect(themeCornerStyles).toStrictEqual(["square", "rounded", "pill"]);
    expect(themeButtonHeights).toStrictEqual([48, 52, 60]);
    expect(themeBlockGaps).toStrictEqual([8, 12, 20]);
    expect(themeContentWidths).toStrictEqual([400, 560, 680]);
    expect(themeAlignments).toStrictEqual(["start", "center", "end"]);
    expect(themeLinkStyles).toStrictEqual(["filled", "outline"]);
    expect(themeShadowStyles).toStrictEqual(["none", "soft", "lifted"]);
    expect(themeEntrances).toStrictEqual(["none", "fade", "rise"]);
    expect(themeBackdropKinds).toStrictEqual([
      "solid",
      "gradient",
      "dot-grid",
      "image",
    ]);
  });

  it("pins the warm flat starter structure as the default of every control", () => {
    expect(themeStarterControls).toStrictEqual({
      corners: "pill",
      buttonHeight: 52,
      blockGap: 12,
      contentWidth: 560,
      alignment: "center",
      linkStyle: "filled",
      shadow: "none",
      entrance: "none",
    });
    expect(themeStarterSurface).toStrictEqual({
      paper: false,
      tape: false,
      hardShadow: false,
    });
    expect(themeStarterTypography).toStrictEqual({
      headingFont: "bricolage-grotesque",
      bodyFont: "dm-sans",
      bodySize: 16,
    });
  });

  it("keeps the confirmed gradient angle and overlay opacity policy", () => {
    expect(themeGradientAngleDefault).toBe(155);
    expect(themeOverlayOpacityStepPercent).toBe(5);
    expect(themeOverlayOpacityDefaultPercent).toBe(0);
  });

  it("defaults heading and body fonts to the confirmed pair", () => {
    expect(themeHeadingFonts).toContain("bricolage-grotesque");
    expect(themeBodyFonts).toContain("dm-sans");
    expect(themeStarterTypography.headingFont).toBe("bricolage-grotesque");
    expect(themeStarterTypography.bodyFont).toBe("dm-sans");
    expect(site.fonts.heading).toBe("Bricolage Grotesque");
    expect(site.fonts.body).toBe("DM Sans");
  });

  it("holds the private-theme snapshot bounds", () => {
    expect(limits.themes).toStrictEqual({
      perCreator: 50,
      nameMaxChars: 80,
    });
  });
});

describe("themes - the six launch presets (T08.01)", () => {
  it("launches Peach, Sage, Ink, Paper, Dusk and Brick as complete presets", () => {
    expect(themePresets.map((preset) => preset.id)).toStrictEqual([
      "peach",
      "sage",
      "ink",
      "paper",
      "dusk",
      "brick",
    ]);
    expect(themePresets.map((preset) => preset.name)).toStrictEqual([
      "Peach",
      "Sage",
      "Ink",
      "Paper",
      "Dusk",
      "Brick",
    ]);
  });

  it("makes Peach / Fixed light the new-page default and dark the Ink and Dusk default", () => {
    expect(defaultThemePresetId).toBe("peach");
    expect(newPageThemeMode).toBe("fixed-light");
    const modes = new Map(
      themePresets.map((preset) => [preset.id, preset.defaultMode]),
    );
    expect(modes.get("peach")).toBe("fixed-light");
    expect(modes.get("sage")).toBe("fixed-light");
    expect(modes.get("ink")).toBe("fixed-dark");
    expect(modes.get("paper")).toBe("fixed-light");
    expect(modes.get("dusk")).toBe("fixed-dark");
    expect(modes.get("brick")).toBe("fixed-light");
  });

  it("supplies complete, valid appearance values for every light/dark variant", () => {
    for (const preset of themePresets) {
      for (const values of variantsOf(preset)) {
        const label = `${preset.id}/${values === preset.light ? "light" : "dark"}`;
        for (const role of ["page", "text", "accent", "onAccent"] as const) {
          expect(values.palette[role], `${label}/${role}`).toMatch(HEX_COLOR);
        }
        expect(themeHeadingFonts, `${label} headingFont`).toContain(
          values.typography.headingFont,
        );
        expect(themeBodyFonts, `${label} bodyFont`).toContain(
          values.typography.bodyFont,
        );
        expect(themeBodySizes).toContain(values.typography.bodySize);
        expect(themeCornerStyles).toContain(values.controls.corners);
        expect(themeButtonHeights).toContain(values.controls.buttonHeight);
        expect(themeBlockGaps).toContain(values.controls.blockGap);
        expect(themeContentWidths).toContain(values.controls.contentWidth);
        expect(themeAlignments).toContain(values.controls.alignment);
        expect(themeLinkStyles).toContain(values.controls.linkStyle);
        expect(themeShadowStyles).toContain(values.controls.shadow);
        expect(themeEntrances).toContain(values.controls.entrance);
        expect(typeof values.surface.paper).toBe("boolean");
        expect(typeof values.surface.tape).toBe("boolean");
        expect(typeof values.surface.hardShadow).toBe("boolean");
        expect(themeBackdropKinds).toContain(values.backdrop.kind);
      }
    }
  });

  it("keeps every variant contrast-corrected to WCAG AA", () => {
    for (const preset of themePresets) {
      for (const variant of PRESET_VARIANTS) {
        const { palette } = preset[variant];
        const label = `${preset.id}/${variant}`;
        expect(
          contrastRatio(palette.text, palette.page),
          `${label} text`,
        ).toBeGreaterThanOrEqual(AA_TEXT_MINIMUM);
        expect(
          contrastRatio(palette.onAccent, palette.accent),
          `${label} onAccent`,
        ).toBeGreaterThanOrEqual(AA_TEXT_MINIMUM);
        expect(
          contrastRatio(palette.accent, palette.page),
          `${label} accent boundary`,
        ).toBeGreaterThanOrEqual(AA_BOUNDARY_MINIMUM);
      }
    }
  });

  it("keeps Paper a palette name that does not enable the decorative paper surface", () => {
    const paper = themePresets.find((preset) => preset.id === "paper");
    expect(paper).toBeDefined();
    expect(paper?.light.surface.paper).toBe(false);
    expect(paper?.dark.surface.paper).toBe(false);
  });

  it("uses the warm flat starter structure for controls and decoration opt-ins", () => {
    for (const preset of themePresets) {
      for (const variant of PRESET_VARIANTS) {
        expect(
          preset[variant].controls,
          `${preset.id}/${variant}`,
        ).toStrictEqual(themeStarterControls);
        expect(
          preset[variant].surface,
          `${preset.id}/${variant}`,
        ).toStrictEqual(themeStarterSurface);
      }
    }
  });
});

describe("scene timing policy (T08.02)", () => {
  it("keeps the confirmed Day window in visitor-local hours", () => {
    expect(sceneDayStartHour).toBe(6);
    expect(sceneDayEndHourExclusive).toBe(18);
    expect(sceneTimings).toStrictEqual(["locked", "visitor-local"]);
    expect(scenePhases).toStrictEqual(["day", "night"]);
  });

  it("classifies hours as Day from 06:00 inclusive to 18:00 exclusive", () => {
    expect(scenePhaseForHour(0)).toBe("night");
    expect(scenePhaseForHour(5)).toBe("night");
    expect(scenePhaseForHour(6)).toBe("day");
    expect(scenePhaseForHour(12)).toBe("day");
    expect(scenePhaseForHour(17)).toBe("day");
    expect(scenePhaseForHour(18)).toBe("night");
    expect(scenePhaseForHour(23)).toBe("night");
  });
});
