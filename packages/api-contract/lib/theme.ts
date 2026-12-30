import {
  themeAlignments,
  themeBackdropFits,
  themeBackdropKinds,
  themeBlockGaps,
  themeBodyFonts,
  themeBodySizes,
  themeButtonHeights,
  themeContentWidths,
  themeCornerStyles,
  themeEntrances,
  themeGradientAngleMax,
  themeGradientAngleMin,
  themeHeadingFonts,
  themeLinkStyles,
  themeModes,
  themeOverlayOpacityMaxPercent,
  themeOverlayOpacityMinPercent,
  themeOverlayOpacityStepPercent,
  themePresetIds,
  themeShadowStyles,
} from "@saas/config/themes";
import { z } from "zod";

/**
 * The T08.01 theme contract (CUS-01, Spec 8): the complete page-theme JSON
 * carried inside the page document. The theme owns the complete appearance —
 * colors, typography, radius, spacing, link/button and shadow defaults,
 * layout, backdrop and surface — as a light and a dark variant plus the
 * declared appearance mode, block-type defaults and the section/block
 * override homes resolution walks. T08.02 extends the backdrop with scene
 * behaviour and T08.03 extends the font lists; both grow inside this shape.
 *
 * Bounds and finite choices come from `@saas/config/themes` only. Draft and
 * publish share this one schema: a theme is either absent or complete
 * (D233's shared-validators rule applied to a field with no unfinished
 * states).
 */

/** Canonical lowercase `#rrggbb`. The editor normalizes picker input. */
const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/u, "color must be a canonical #rrggbb hex value");

/** The four editable palette roles (CUS-01). */
export const themePaletteSchema = z.strictObject({
  page: hexColorSchema,
  text: hexColorSchema,
  accent: hexColorSchema,
  onAccent: hexColorSchema,
});
export type ThemePalette = z.infer<typeof themePaletteSchema>;

function literalUnion<T extends readonly number[]>(
  values: T,
): z.ZodType<T[number]> {
  return z.union(values.map((value) => z.literal(value)));
}

export const themeModeSchema = z.enum(themeModes);
export type ThemeMode = z.infer<typeof themeModeSchema>;

export const themeTypographySchema = z.strictObject({
  headingFont: z.enum(themeHeadingFonts),
  bodyFont: z.enum(themeBodyFonts),
  /**
   * The owner's sanitized uploaded font asset overriding the curated heading
   * face (T08.03). The curated key stays as the fallback stack; an uploaded
   * font is private-use and publish review blocks it from public delivery
   * (O-S6-01/T13.01) instead of substituting another family.
   */
  headingFontAssetId: z.uuid().optional(),
  /** The body-face counterpart of `headingFontAssetId`. */
  bodyFontAssetId: z.uuid().optional(),
  bodySize: literalUnion(themeBodySizes),
});
export type ThemeTypography = z.infer<typeof themeTypographySchema>;

export const themeControlsSchema = z.strictObject({
  corners: z.enum(themeCornerStyles),
  buttonHeight: literalUnion(themeButtonHeights),
  blockGap: literalUnion(themeBlockGaps),
  contentWidth: literalUnion(themeContentWidths),
  alignment: z.enum(themeAlignments),
  linkStyle: z.enum(themeLinkStyles),
  shadow: z.enum(themeShadowStyles),
  entrance: z.enum(themeEntrances),
});
export type ThemeControls = z.infer<typeof themeControlsSchema>;

/** Independent finite decoration opt-ins (reviewed together). */
export const themeSurfaceSchema = z.strictObject({
  paper: z.boolean(),
  tape: z.boolean(),
  hardShadow: z.boolean(),
});
export type ThemeSurface = z.infer<typeof themeSurfaceSchema>;

/** The image focal point in the shared normalized 0–1 representation. */
export const themeBackdropFocalPointSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

/**
 * The supported backdrops: solid, two-stop linear gradient, dot grid and a
 * ready uploaded still image (D228/D238 pipeline; T08.02 owns scene
 * behaviour on top). Blur, further patterns and multi-stop gradients stay
 * deferred and are refused.
 */
export const themeBackdropSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal(themeBackdropKinds[0]),
    color: hexColorSchema,
  }),
  z.strictObject({
    kind: z.literal(themeBackdropKinds[1]),
    angle: z
      .number()
      .int()
      .min(themeGradientAngleMin)
      .max(themeGradientAngleMax),
    from: hexColorSchema,
    to: hexColorSchema,
  }),
  z.strictObject({
    kind: z.literal(themeBackdropKinds[2]),
    color: hexColorSchema,
    dotColor: hexColorSchema,
  }),
  z.strictObject({
    kind: z.literal(themeBackdropKinds[3]),
    assetId: z.uuid(),
    fit: z.enum(themeBackdropFits),
    focalPoint: themeBackdropFocalPointSchema.optional(),
    fallbackColor: hexColorSchema,
    overlayColor: hexColorSchema,
    overlayOpacityPercent: z
      .number()
      .int()
      .min(themeOverlayOpacityMinPercent)
      .max(themeOverlayOpacityMaxPercent)
      .refine(
        (value) => value % themeOverlayOpacityStepPercent === 0,
        "overlay opacity moves in five-percent steps",
      ),
  }),
]);
export type ThemeBackdrop = z.infer<typeof themeBackdropSchema>;

/** One complete appearance value set. */
export const themeAppearanceValuesSchema = z.strictObject({
  palette: themePaletteSchema,
  typography: themeTypographySchema,
  controls: themeControlsSchema,
  surface: themeSurfaceSchema,
  backdrop: themeBackdropSchema,
});
export type ThemeAppearanceValues = z.infer<typeof themeAppearanceValuesSchema>;

/**
 * One per-property override at any resolution level. Every group is partial
 * so each property resolves independently; at least one property must be
 * set, or the override would be meaningless.
 */
export const themeOverrideSchema = z
  .strictObject({
    mode: themeModeSchema.optional(),
    palette: themePaletteSchema.partial().optional(),
    typography: themeTypographySchema.partial().optional(),
    controls: themeControlsSchema.partial().optional(),
    surface: themeSurfaceSchema.partial().optional(),
    backdrop: themeBackdropSchema.optional(),
  })
  .refine(
    (override) => Object.values(override).some((value) => value !== undefined),
    { message: "an override must set at least one theme property" },
  );
export type ThemeOverride = z.infer<typeof themeOverrideSchema>;

/**
 * The theme inside a page document, minus the block-type defaults: their
 * keys are the registered block catalog, so `page-document.ts` extends this
 * schema with the catalog-keyed `typeDefaults` record. Provenance fields
 * (`presetId`, the private `sourceThemeId` a theme was copied from) are
 * records only — never a link (no linked updates, no public sharing).
 */
export const themeCoreSchema = z.strictObject({
  presetId: z.enum(themePresetIds).optional(),
  sourceThemeId: z.uuid().optional(),
  mode: themeModeSchema,
  light: themeAppearanceValuesSchema,
  dark: themeAppearanceValuesSchema,
  overrides: z
    .strictObject({
      sections: z.record(z.uuid(), themeOverrideSchema).optional(),
      blocks: z.record(z.uuid(), themeOverrideSchema).optional(),
    })
    .optional(),
});
