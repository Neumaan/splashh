import { describe, expect, it } from "vitest";
import { limits } from "@saas/config/limits";
import {
  defaultThemePresetId,
  themeGradientAngleDefault,
  themeOverlayOpacityDefaultPercent,
  themePresets,
} from "@saas/config/themes";

import {
  blockDraftSchemas,
  blockTypeNames,
  collectAssetReferences,
  collectThemeSnapshotAssetIds,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
  sceneSchema,
  themeAppearanceValuesSchema,
  themeBackdropSchema,
  themeModeSchema,
  themeOverrideSchema,
  themeSchema,
  themeTypeDefaultsSchema,
  type ThemeOverride,
  type PageTheme,
  type ThemeSnapshotDocument,
} from "../index";

/**
 * The T08.01 theme contract (CUS-01): a strict theme document inside the
 * page document, with complete appearance values per light/dark variant, the
 * confirmed finite choices read from `@saas/config/themes`, block-type
 * defaults keyed by the registered block catalog, and section/block override
 * homes. Every bound comes from config, never a local literal.
 */

const BLOCK_ID = "01980300-0000-7000-8000-000000000001";
const ASSET_ID = "01980300-0000-7000-8000-0000000000ff";

function presetAppearance(presetId: string, variant: "light" | "dark") {
  const preset = themePresets.find((entry) => entry.id === presetId);
  if (preset === undefined) {
    throw new Error(`unknown preset ${presetId}`);
  }
  return preset[variant];
}

function completeTheme(): PageTheme {
  return {
    presetId: defaultThemePresetId,
    mode: "fixed-light",
    light: presetAppearance("peach", "light"),
    dark: presetAppearance("peach", "dark"),
  };
}

describe("theme appearance values (T08.01)", () => {
  it("accepts every launch preset's complete light and dark variants", () => {
    for (const preset of themePresets) {
      for (const variant of ["light", "dark"] as const) {
        const parsed = themeAppearanceValuesSchema.safeParse(preset[variant]);
        expect(parsed.success, `${preset.id}/${variant}`).toBe(true);
      }
    }
  });

  it("requires canonical lowercase six-digit hex palette colors", () => {
    const values = presetAppearance("peach", "light");
    for (const bad of ["#FFF7F0", "fff7f0", "#fff7f", "#fff7f00", "red", ""]) {
      expect(
        themeAppearanceValuesSchema.safeParse({
          ...values,
          palette: { ...values.palette, page: bad },
        }).success,
        bad,
      ).toBe(false);
    }
  });

  it("accepts only the confirmed finite control values", () => {
    const values = presetAppearance("peach", "light");
    const badControls = [
      { bodySize: 15 },
      { bodySize: 17 },
      { bodySize: 13 },
      { corners: "circle" },
      { corners: "rounded " },
      { buttonHeight: 50 },
      { buttonHeight: 61 },
      { blockGap: 10 },
      { blockGap: 21 },
      { contentWidth: 500 },
      { contentWidth: 681 },
      { alignment: "left" },
      { alignment: "middle" },
      { linkStyle: "underlined" },
      { shadow: "hard" },
      { shadow: "deep" },
      { entrance: "zoom" },
      { entrance: "slide" },
    ];
    for (const patch of badControls) {
      const typographyPatch =
        "bodySize" in patch
          ? { typography: { ...values.typography, ...patch } }
          : {};
      const controlsPatch =
        "bodySize" in patch
          ? {}
          : { controls: { ...values.controls, ...patch } };
      expect(
        themeAppearanceValuesSchema.safeParse({
          ...values,
          ...typographyPatch,
          ...controlsPatch,
        }).success,
        JSON.stringify(patch),
      ).toBe(false);
    }
  });

  it("accepts only the confirmed appearance modes and fonts", () => {
    for (const mode of ["auto", "system", "fixed", "light", "dark", ""]) {
      expect(themeModeSchema.safeParse(mode).success, mode).toBe(false);
    }
    const values = presetAppearance("peach", "light");
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        typography: { ...values.typography, headingFont: "comic-sans" },
      }).success,
    ).toBe(false);
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        typography: { ...values.typography, bodyFont: "times" },
      }).success,
    ).toBe(false);
  });

  it("keeps the theme strict: unknown keys are refused everywhere", () => {
    const values = presetAppearance("peach", "light");
    expect(
      themeAppearanceValuesSchema.safeParse({ ...values, gradient: 5 }).success,
    ).toBe(false);
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        surface: { ...values.surface, paperTexture: true },
      }).success,
    ).toBe(false);
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        controls: { ...values.controls, customRadius: 9 },
      }).success,
    ).toBe(false);
  });
});

describe("theme backdrops (T08.01)", () => {
  it("supports solid, two-stop gradient, dot grid and ready image backdrops", () => {
    expect(
      themeBackdropSchema.safeParse({ kind: "solid", color: "#fbeee4" })
        .success,
    ).toBe(true);
    expect(
      themeBackdropSchema.safeParse({
        kind: "gradient",
        angle: themeGradientAngleDefault,
        from: "#191430",
        to: "#0f0b1f",
      }).success,
    ).toBe(true);
    expect(
      themeBackdropSchema.safeParse({
        kind: "dot-grid",
        color: "#eef2ea",
        dotColor: "#c9d6c2",
      }).success,
    ).toBe(true);
    expect(
      themeBackdropSchema.safeParse({
        kind: "image",
        assetId: ASSET_ID,
        fit: "cover",
        fallbackColor: "#fbeee4",
        overlayColor: "#221410",
        overlayOpacityPercent: themeOverlayOpacityDefaultPercent,
      }).success,
    ).toBe(true);
  });

  it("bounds the gradient angle to integers 0-359", () => {
    for (const angle of [0, 359, 180]) {
      expect(
        themeBackdropSchema.safeParse({
          kind: "gradient",
          angle,
          from: "#191430",
          to: "#0f0b1f",
        }).success,
        String(angle),
      ).toBe(true);
    }
    for (const angle of [-1, 360, 90.5, Number.NaN]) {
      expect(
        themeBackdropSchema.safeParse({
          kind: "gradient",
          angle,
          from: "#191430",
          to: "#0f0b1f",
        }).success,
        String(angle),
      ).toBe(false);
    }
  });

  it("steps image overlay opacity by five percent points", () => {
    const base = {
      kind: "image",
      assetId: ASSET_ID,
      fit: "cover",
      fallbackColor: "#fbeee4",
      overlayColor: "#221410",
    } as const;
    for (const opacity of [0, 5, 45, 100]) {
      expect(
        themeBackdropSchema.safeParse({
          ...base,
          overlayOpacityPercent: opacity,
        }).success,
        String(opacity),
      ).toBe(true);
    }
    for (const opacity of [3, 7, 101, -5, 12.5]) {
      expect(
        themeBackdropSchema.safeParse({
          ...base,
          overlayOpacityPercent: opacity,
        }).success,
        String(opacity),
      ).toBe(false);
    }
  });

  it("stores the image focal point in the normalized representation and bounds the fit", () => {
    const base = {
      kind: "image",
      assetId: ASSET_ID,
      fallbackColor: "#fbeee4",
      overlayColor: "#221410",
      overlayOpacityPercent: 0,
    } as const;
    expect(
      themeBackdropSchema.safeParse({
        ...base,
        fit: "cover",
        focalPoint: { x: 0, y: 1 },
      }).success,
    ).toBe(true);
    expect(
      themeBackdropSchema.safeParse({
        ...base,
        fit: "contain",
        focalPoint: { x: 0.5, y: 0.5 },
      }).success,
    ).toBe(true);
    expect(
      themeBackdropSchema.safeParse({
        ...base,
        fit: "cover",
        focalPoint: { x: 1.5, y: 0 },
      }).success,
    ).toBe(false);
    expect(
      themeBackdropSchema.safeParse({ ...base, fit: "fill" }).success,
    ).toBe(false);
    expect(
      themeBackdropSchema.safeParse({ ...base, assetId: "not-a-uuid" }).success,
    ).toBe(false);
    expect(
      themeBackdropSchema.safeParse({ kind: "blur", color: "#000000" }).success,
    ).toBe(false);
  });
});

describe("theme overrides and type defaults (T08.01)", () => {
  it("accepts a partial per-property override", () => {
    const override: ThemeOverride = {
      palette: { accent: "#b94a28" },
      controls: { linkStyle: "outline" },
    };
    expect(themeOverrideSchema.safeParse(override).success).toBe(true);
  });

  it("refuses an empty override and unknown override keys", () => {
    expect(themeOverrideSchema.safeParse({}).success).toBe(false);
    expect(themeOverrideSchema.safeParse({ corners: "square" }).success).toBe(
      false,
    );
    expect(
      themeOverrideSchema.safeParse({
        controls: { corners: "circle" },
      }).success,
    ).toBe(false);
  });

  it("keys type defaults by the registered block catalog only", () => {
    expect(
      themeTypeDefaultsSchema.safeParse({
        link: { controls: { shadow: "soft" } },
      }).success,
    ).toBe(true);
    expect(
      themeTypeDefaultsSchema.safeParse({
        newsletter: { controls: { shadow: "soft" } },
      }).success,
    ).toBe(false);
    // The exported name tuple is exactly the registered catalog: no growth
    // type slips in and no registered type is missing (D229).
    expect([...blockTypeNames].toSorted()).toEqual(
      Object.keys(blockDraftSchemas).toSorted(),
    );
  });

  it("keys section and block overrides by UUID", () => {
    const theme = completeTheme();
    expect(
      themeSchema.safeParse({
        ...theme,
        overrides: {
          blocks: { [BLOCK_ID]: { controls: { corners: "square" } } },
          sections: {},
        },
      }).success,
    ).toBe(true);
    expect(
      themeSchema.safeParse({
        ...theme,
        overrides: {
          blocks: { "not-a-uuid": { controls: { corners: "square" } } },
        },
      }).success,
    ).toBe(false);
  });
});

describe("theme in the page document (T08.01)", () => {
  it("keeps the theme optional and identical for draft and publish", () => {
    expect(
      pageDocumentV1DraftSchema.safeParse({ schemaVersion: 1 }).success,
    ).toBe(true);
    const draft = pageDocumentV1DraftSchema.safeParse({
      schemaVersion: 1,
      theme: completeTheme(),
    });
    expect(draft.success).toBe(true);
    const publish = pageDocumentV1PublishSchema.safeParse({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [],
      theme: completeTheme(),
    });
    expect(publish.success).toBe(true);
  });

  it("rejects an incomplete theme: variants must be complete", () => {
    const theme = completeTheme();
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: 1,
        theme: { ...theme, mode: undefined },
      }).success,
    ).toBe(false);
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: 1,
        theme: { ...theme, light: { ...theme.light, palette: undefined } },
      }).success,
    ).toBe(false);
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: 1,
        theme: { ...theme, unknownFlag: true },
      }).success,
    ).toBe(false);
  });

  it("bounds private snapshot names by the configured limits", () => {
    expect(limits.themes.perCreator).toBe(50);
    expect(limits.themes.nameMaxChars).toBe(80);
  });

  it("collects image backdrop asset references for publish readiness", () => {
    const theme = completeTheme();
    const document = {
      schemaVersion: 1,
      theme: {
        ...theme,
        dark: {
          ...theme.dark,
          backdrop: {
            kind: "image",
            assetId: ASSET_ID,
            fit: "cover",
            fallbackColor: "#221410",
            overlayColor: "#221410",
            overlayOpacityPercent: 0,
          },
        },
      },
    };
    const references = collectAssetReferences(document);
    expect(references).toContainEqual({
      blockId: null,
      field: "theme.dark.backdrop.assetId",
      assetId: ASSET_ID,
    });
  });
});

describe("theme font selections (T08.03)", () => {
  const FONT_ASSET_ID = "01980300-0000-7000-8000-0000000000fa";

  it("accepts an uploaded font asset per typography slot as the curated fallback's override", () => {
    const values = presetAppearance("peach", "light");
    const parsed = themeAppearanceValuesSchema.safeParse({
      ...values,
      typography: {
        ...values.typography,
        headingFontAssetId: FONT_ASSET_ID,
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a non-uuid font asset id", () => {
    const values = presetAppearance("peach", "light");
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        typography: { ...values.typography, bodyFontAssetId: "not-a-uuid" },
      }).success,
    ).toBe(false);
  });

  it("rejects a font outside the curated library", () => {
    const values = presetAppearance("peach", "light");
    expect(
      themeAppearanceValuesSchema.safeParse({
        ...values,
        typography: { ...values.typography, headingFont: "comic-sans" },
      }).success,
    ).toBe(false);
  });

  it("collects uploaded font assets for publish readiness from every home", () => {
    const theme = completeTheme();
    const document = {
      schemaVersion: 1,
      theme: {
        ...theme,
        light: {
          ...theme.light,
          typography: {
            ...theme.light.typography,
            headingFontAssetId: FONT_ASSET_ID,
          },
        },
        typeDefaults: {
          link: {
            typography: {
              bodyFont: "dm-sans",
              bodyFontAssetId: ASSET_ID,
            },
          },
        },
        overrides: {
          blocks: {
            [BLOCK_ID]: {
              typography: { headingFont: "bricolage-grotesque" },
            },
          },
        },
      },
    };
    const references = collectAssetReferences(document);
    expect(references).toContainEqual({
      blockId: null,
      field: "theme.light.typography.headingFontAssetId",
      assetId: FONT_ASSET_ID,
    });
    expect(references).toContainEqual({
      blockId: null,
      field: "theme.typeDefaults.link.typography.bodyFontAssetId",
      assetId: ASSET_ID,
    });
    expect(references).not.toContainEqual(
      expect.objectContaining({ field: "theme.typography.headingFont" }),
    );
  });

  it("collects uploaded font assets referenced by a private theme snapshot", () => {
    const theme = completeTheme();
    const snapshot: ThemeSnapshotDocument = {
      mode: theme.mode,
      light: {
        ...theme.light,
        typography: {
          ...theme.light.typography,
          headingFontAssetId: FONT_ASSET_ID,
        },
      },
      dark: theme.dark,
      typeDefaults: {
        link: {
          typography: {
            bodyFont: "dm-sans",
            bodyFontAssetId: ASSET_ID,
          },
        },
      },
    };
    expect(collectThemeSnapshotAssetIds(snapshot)).toContain(FONT_ASSET_ID);
    expect(collectThemeSnapshotAssetIds(snapshot)).toContain(ASSET_ID);
  });
});

describe("scene timing (T08.02)", () => {
  it("accepts a locked scene carrying the creator-selected phase", () => {
    for (const phase of ["day", "night"] as const) {
      expect(sceneSchema.safeParse({ timing: "locked", phase }).success).toBe(
        true,
      );
    }
  });

  it("accepts a visitor-local scene without a phase", () => {
    expect(sceneSchema.safeParse({ timing: "visitor-local" }).success).toBe(
      true,
    );
  });

  it("refuses a locked scene without the creator-selected phase", () => {
    expect(sceneSchema.safeParse({ timing: "locked" }).success).toBe(false);
  });

  it("refuses a phase on a visitor-local scene, unknown timings and extra keys", () => {
    expect(
      sceneSchema.safeParse({ timing: "visitor-local", phase: "day" }).success,
    ).toBe(false);
    for (const timing of ["system", "sunrise", "clock", ""]) {
      expect(sceneSchema.safeParse({ timing }).success, timing).toBe(false);
    }
    expect(
      sceneSchema.safeParse({ timing: "locked", phase: "dusk" }).success,
    ).toBe(false);
    expect(
      sceneSchema.safeParse({ timing: "locked", phase: "day", hour: 6 })
        .success,
    ).toBe(false);
  });

  it("keeps the scene optional and identical for draft and publish", () => {
    const publish = {
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [],
      theme: completeTheme(),
      scene: { timing: "visitor-local" as const },
    };
    expect(pageDocumentV1PublishSchema.safeParse(publish).success).toBe(true);
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: 1,
        scene: { timing: "visitor-local" },
      }).success,
    ).toBe(true);
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: 1,
        scene: { timing: "locked" },
      }).success,
    ).toBe(false);
  });
});
