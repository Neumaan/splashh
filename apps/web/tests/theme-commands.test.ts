import type {
  PageDocumentV1Draft,
  PageTheme,
  ThemeSnapshotDocument,
} from "@saas/api-contract";
import { blockTypeNames } from "@saas/api-contract";
import { describe, expect, it } from "vitest";

import { defaultPageTheme } from "@saas/page-renderer";
import { themeStarterTypography } from "@saas/config/themes";

import {
  applyThemePreset,
  applyThemeSnapshot,
  documentTheme,
  extractThemeSnapshot,
  flattenAppearance,
  resetAllAppearance,
  resetBlockOverride,
  resetBlockOverrideProperty,
  resetBlockOverridesAll,
  resetSectionOverrides,
  resetSectionOverridesAll,
  resetTypeDefaultProperty,
  setBlockOverride,
  setPaletteRole,
  setSceneTiming,
  setThemeFont,
  setTypeDefault,
  setVariantBackdrop,
  themeBlockStylingControls,
  themeBlockStylingMatrix,
} from "../src/editor/theme-commands";

/**
 * The pure T08.01 theme commands: the document-level behaviours the design
 * panel relies on, tested directly so the panel tests stay about UI.
 */

const LINK_BLOCK_ID = "01950000-0000-7000-8000-000000000001";
const SECTION_ID = "01950000-0000-7000-8000-0000000000f1";

function themedDocument(): PageDocumentV1Draft {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha" },
    blocks: [],
  };
}

function duskTheme(): PageTheme {
  return applyThemePreset(themedDocument(), "dusk").theme ?? defaultPageTheme();
}

describe("theme commands (T08.01)", () => {
  it("resolves the document theme with the Peach starter fallback", () => {
    expect(documentTheme(themedDocument())).toStrictEqual(defaultPageTheme());
    expect(documentTheme(applyThemePreset(themedDocument(), "dusk"))).toEqual(
      duskTheme(),
    );
  });

  it("applying a preset replaces mode and variants, preserving overrides", () => {
    const withOverride = setBlockOverride(
      applyThemePreset(themedDocument(), "sage"),
      LINK_BLOCK_ID,
      { controls: { corners: "square" } },
    );
    const after = applyThemePreset(withOverride, "dusk");
    expect(after.theme?.mode).toBe("fixed-dark");
    expect(after.theme?.light).toStrictEqual(
      applyThemePreset(themedDocument(), "dusk").theme?.light,
    );
    expect(after.theme?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { corners: "square" },
    });
  });

  it("applying a snapshot copies appearance and type defaults, not overrides", () => {
    const snapshot: ThemeSnapshotDocument = {
      mode: "visitor-system",
      light: defaultPageTheme().light,
      dark: defaultPageTheme().dark,
      typeDefaults: { link: { controls: { linkStyle: "outline" } } },
    };
    const source = setBlockOverride(
      applyThemePreset(themedDocument(), "ink"),
      LINK_BLOCK_ID,
      { controls: { shadow: "soft" } },
    );
    const after = applyThemeSnapshot(source, snapshot, "snap-1");
    expect(after.theme?.mode).toBe("visitor-system");
    expect(after.theme?.sourceThemeId).toBe("snap-1");
    expect(after.theme?.presetId).toBeUndefined();
    expect(after.theme?.typeDefaults).toStrictEqual(snapshot.typeDefaults);
    expect(after.theme?.overrides?.blocks?.[LINK_BLOCK_ID]).toStrictEqual({
      controls: { shadow: "soft" },
    });
  });

  it("extracting a snapshot drops overrides and provenance", () => {
    const source = setBlockOverride(
      applyThemePreset(themedDocument(), "sage"),
      LINK_BLOCK_ID,
      { palette: { accent: "#000000" } },
    );
    const snapshot = extractThemeSnapshot(source);
    expect(snapshot.mode).toBe("fixed-light");
    expect("overrides" in snapshot).toBe(false);
    expect("presetId" in snapshot).toBe(false);
    expect(snapshot.light.palette.accent).toBe("#5f7a54");
  });

  it("palette edits touch only the named variant and role", () => {
    const after = setPaletteRole(
      applyThemePreset(themedDocument(), "sage"),
      "dark",
      "accent",
      "#101010",
    );
    expect(after.theme?.dark.palette.accent).toBe("#101010");
    expect(after.theme?.light.palette.accent).toBe("#5f7a54");
  });

  it("block resets are scoped: property, block, section and all", () => {
    const base = applyThemePreset(themedDocument(), "peach");
    const withSections: PageDocumentV1Draft = {
      ...base,
      theme: {
        ...documentTheme(base),
        overrides: {
          sections: {
            [SECTION_ID]: { controls: { shadow: "soft" } },
          },
          blocks: {
            [LINK_BLOCK_ID]: {
              controls: { corners: "square", shadow: "lifted" },
            },
          },
        },
      },
    };
    const withOverrides = setBlockOverride(withSections, LINK_BLOCK_ID, {
      palette: { page: "#111111" },
    });
    const block = withOverrides.theme?.overrides?.blocks?.[LINK_BLOCK_ID];
    expect(block).toStrictEqual({
      controls: { corners: "square", shadow: "lifted" },
      palette: { page: "#111111" },
    });
    // Property reset removes only the one property.
    const withoutCorners = resetBlockOverrideProperty(
      withOverrides,
      LINK_BLOCK_ID,
      "controls",
      "corners",
    );
    expect(
      withoutCorners.theme?.overrides?.blocks?.[LINK_BLOCK_ID],
    ).toStrictEqual({
      controls: { shadow: "lifted" },
      palette: { page: "#111111" },
    });
    // Block reset removes the whole entry, leaving sections untouched here.
    const withoutBlock = resetBlockOverride(withoutCorners, LINK_BLOCK_ID);
    expect(withoutBlock.theme?.overrides?.blocks).toBeUndefined();
    // Reset all returns the complete Peach starter.
    const reset = resetAllAppearance(withoutBlock);
    expect(reset.theme).toStrictEqual(defaultPageTheme());
  });

  it("section resets remove only the named section's overrides", () => {
    const sectionId = SECTION_ID;
    const otherId = "01950000-0000-7000-8000-0000000000f2";
    const withSections: PageDocumentV1Draft = {
      ...themedDocument(),
      theme: {
        ...defaultPageTheme(),
        overrides: {
          sections: {
            [sectionId]: { controls: { shadow: "soft" } },
            [otherId]: { controls: { linkStyle: "outline" } },
          },
        },
      },
    };
    const after = resetSectionOverrides(withSections, sectionId);
    expect(after.theme?.overrides?.sections).toStrictEqual({
      [otherId]: { controls: { linkStyle: "outline" } },
    });
    // Removing the last section clears the map entirely.
    const cleared = resetSectionOverrides(after, otherId);
    expect(cleared.theme?.overrides?.sections).toBeUndefined();
  });
});

describe("T08.05 - per-target styling controls", () => {
  it("offers exactly the meaningful controls for every registered block type", () => {
    for (const type of blockTypeNames) {
      expect(Object.keys(themeBlockStylingMatrix)).toContain(type);
    }
    // Every matrix key is one of the confirmed finite styling controls.
    for (const controls of Object.values(themeBlockStylingMatrix)) {
      for (const control of controls) {
        expect(themeBlockStylingControls).toContain(control);
      }
    }
    // Entrance is offered for every target; a divider has no card surface so
    // corners and shadow are not meaningful there.
    expect(themeBlockStylingMatrix.divider).toStrictEqual(["entrance"]);
    // Link blocks are the button-like target: the link treatment and the
    // button height apply to them; body text size belongs to text blocks.
    expect(themeBlockStylingMatrix.link).toContain("linkStyle");
    expect(themeBlockStylingMatrix.link).toContain("buttonHeight");
    expect(themeBlockStylingMatrix.link).not.toContain("bodySize");
    expect(themeBlockStylingMatrix.text).toContain("bodySize");
    expect(themeBlockStylingMatrix.link).not.toContain("bodySize");
  });
});

describe("T08.05 - flat look", () => {
  it("removes decorations only: colors, fonts, controls and layout stay", () => {
    const base = setPaletteRole(
      applyThemePreset(themedDocument(), "sage"),
      "light",
      "accent",
      "#ff0000",
    );
    const decorated: PageDocumentV1Draft = {
      ...base,
      theme: {
        ...documentTheme(base),
        light: {
          ...documentTheme(base).light,
          surface: { paper: true, tape: true, hardShadow: true },
        },
        dark: {
          ...documentTheme(base).dark,
          surface: { paper: true, tape: true, hardShadow: true },
        },
      },
    };
    const flat = flattenAppearance(decorated);
    expect(flat.theme?.light.surface).toStrictEqual({
      paper: false,
      tape: false,
      hardShadow: false,
    });
    expect(flat.theme?.dark.surface).toStrictEqual({
      paper: false,
      tape: false,
      hardShadow: false,
    });
    // Everything that is not a decoration is untouched.
    expect(flat.theme?.light.palette).toStrictEqual(
      decorated.theme?.light.palette,
    );
    expect(flat.theme?.light.typography).toStrictEqual(
      decorated.theme?.light.typography,
    );
    expect(flat.theme?.light.controls).toStrictEqual(
      decorated.theme?.light.controls,
    );
    expect(flat.theme?.light.backdrop).toStrictEqual(
      decorated.theme?.light.backdrop,
    );
    expect(flat.theme?.mode).toBe(decorated.theme?.mode);
    // A flat theme stays flat.
    const again = flattenAppearance(flat);
    expect(again.theme?.light.surface).toStrictEqual(flat.theme?.light.surface);
  });
});

describe("T08.05 - type defaults and bulk resets", () => {
  it("sets and merges a block-type default as its own resolution level", () => {
    const base = applyThemePreset(themedDocument(), "peach");
    const once = setTypeDefault(base, "link", {
      controls: { linkStyle: "outline" },
    });
    expect(once.theme?.typeDefaults?.link).toStrictEqual({
      controls: { linkStyle: "outline" },
    });
    const merged = setTypeDefault(once, "link", {
      controls: { corners: "square" },
    });
    expect(merged.theme?.typeDefaults?.link).toStrictEqual({
      controls: { linkStyle: "outline", corners: "square" },
    });
    // Other types stay untouched.
    expect(merged.theme?.typeDefaults?.header).toBeUndefined();
  });

  it("removes one type-default property and drops the entry when empty", () => {
    const base = setTypeDefault(themedDocument(), "link", {
      controls: { linkStyle: "outline", corners: "square" },
    });
    const one = resetTypeDefaultProperty(base, "link", "controls", "corners");
    expect(one.theme?.typeDefaults?.link).toStrictEqual({
      controls: { linkStyle: "outline" },
    });
    const empty = resetTypeDefaultProperty(
      one,
      "link",
      "controls",
      "linkStyle",
    );
    expect(empty.theme?.typeDefaults).toBeUndefined();
    // Resetting an absent property is a no-op.
    const noop = resetTypeDefaultProperty(
      empty,
      "link",
      "controls",
      "linkStyle",
    );
    expect(noop).toStrictEqual(empty);
  });

  it("bulk resets are scoped: block overrides and section overrides clear separately", () => {
    const base = applyThemePreset(themedDocument(), "peach");
    const decorated: PageDocumentV1Draft = {
      ...base,
      theme: {
        ...documentTheme(base),
        typeDefaults: { link: { controls: { linkStyle: "outline" } } },
        overrides: {
          sections: { [SECTION_ID]: { controls: { shadow: "soft" } } },
          blocks: {
            [LINK_BLOCK_ID]: { controls: { corners: "square" } },
            "01950000-0000-7000-8000-000000000002": {
              controls: { shadow: "lifted" },
            },
          },
        },
      },
    };
    // Reset block overrides clears every block entry, keeps sections and
    // type defaults.
    const noBlocks = resetBlockOverridesAll(decorated);
    expect(noBlocks.theme?.overrides?.blocks).toBeUndefined();
    expect(noBlocks.theme?.overrides?.sections).toStrictEqual(
      decorated.theme?.overrides?.sections,
    );
    expect(noBlocks.theme?.typeDefaults).toStrictEqual(
      decorated.theme?.typeDefaults,
    );
    // Reset section overrides clears the section map only.
    const noSections = resetSectionOverridesAll(decorated);
    expect(noSections.theme?.overrides?.sections).toBeUndefined();
    expect(noSections.theme?.overrides?.blocks).toStrictEqual(
      decorated.theme?.overrides?.blocks,
    );
    // Both leave content and membership untouched.
    expect(noBlocks.blocks).toStrictEqual(decorated.blocks);
    expect(noBlocks.profile).toStrictEqual(decorated.profile);
  });
});

describe("theme font commands (T08.03)", () => {
  const FONT_ASSET_ID = "01950000-0000-7000-8000-0000000000f7";

  it("a curated family sets both variants and clears an uploaded asset", () => {
    const withAsset = setThemeFont(
      applyThemePreset(themedDocument(), "sage"),
      "heading",
      {
        assetId: FONT_ASSET_ID,
      },
    );
    const after = setThemeFont(withAsset, "heading", {
      curated: "space-mono",
    });
    expect(after.theme?.light.typography.headingFont).toBe("space-mono");
    expect(after.theme?.dark.typography.headingFont).toBe("space-mono");
    expect(after.theme?.light.typography.headingFontAssetId).toBeUndefined();
    expect(after.theme?.dark.typography.headingFontAssetId).toBeUndefined();
  });

  it("an uploaded font sets the asset id on both variants over the family", () => {
    const after = setThemeFont(
      applyThemePreset(themedDocument(), "sage"),
      "body",
      { assetId: FONT_ASSET_ID },
    );
    // Every starter shares the curated pairing, so the family the upload
    // rides over stays the declared starter body font (config source).
    expect(after.theme?.light.typography.bodyFont).toBe(
      themeStarterTypography.bodyFont,
    );
    expect(after.theme?.light.typography.bodyFontAssetId).toBe(FONT_ASSET_ID);
    expect(after.theme?.dark.typography.bodyFontAssetId).toBe(FONT_ASSET_ID);
  });

  it("each slot edits only its own typography slot", () => {
    const base = applyThemePreset(themedDocument(), "peach");
    const after = setThemeFont(base, "heading", { curated: "dm-sans" });
    expect(after.theme?.light.typography.headingFont).toBe("dm-sans");
    expect(after.theme?.light.typography.bodyFont).toBe(
      documentTheme(base).light.typography.bodyFont,
    );
    expect(after.theme?.light.typography.bodyFontAssetId).toBeUndefined();
  });
});

describe("scene commands (T08.02)", () => {
  it("sets the scene timing, replacing a previous scene", () => {
    const withLocal = setSceneTiming(themedDocument(), {
      timing: "visitor-local",
    });
    expect(withLocal.scene).toStrictEqual({ timing: "visitor-local" });
    const locked = setSceneTiming(withLocal, {
      timing: "locked",
      phase: "night",
    });
    expect(locked.scene).toStrictEqual({ timing: "locked", phase: "night" });
  });

  it("removes the scene when the timing choice is the theme default", () => {
    const withScene = setSceneTiming(themedDocument(), {
      timing: "locked",
      phase: "day",
    });
    const withoutScene = setSceneTiming(withScene, undefined);
    expect(withoutScene.scene).toBeUndefined();
    expect(withoutScene.theme).toStrictEqual(withScene.theme);
  });

  it("applying a preset keeps the scene timing policy", () => {
    const withScene = setSceneTiming(themedDocument(), {
      timing: "visitor-local",
    });
    const afterPreset = applyThemePreset(withScene, "dusk");
    expect(afterPreset.scene).toStrictEqual({ timing: "visitor-local" });
    expect(afterPreset.theme?.mode).toBe("fixed-dark");
  });

  it("reset all appearance clears the scene with the rest", () => {
    const withScene = setSceneTiming(themedDocument(), {
      timing: "locked",
      phase: "night",
    });
    expect(resetAllAppearance(withScene).scene).toBeUndefined();
  });

  it("backdrop edits replace one variant's backdrop only", () => {
    const night = {
      kind: "gradient",
      angle: 300,
      from: "#0d1017",
      to: "#10151d",
    } as const;
    const after = setVariantBackdrop(
      applyThemePreset(themedDocument(), "peach"),
      "dark",
      night,
    );
    expect(after.theme?.dark.backdrop).toStrictEqual(night);
    expect(after.theme?.light.backdrop).toStrictEqual({
      kind: "solid",
      color: "#fbeee4",
    });
  });
});
