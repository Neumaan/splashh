/**
 * The Spec 8 confirmed appearance policy and the six launch presets
 * (T08.01, CUS-01). Every finite choice, default and preset value the theme
 * contract, the renderer and the editor share lives here; apps and packages
 * read these instead of writing literals.
 *
 * Preset colors are contrast-corrected against WCAG 2.2 AA (body text
 * 4.5:1, non-text boundaries 3:1) for both variants; `tests/themes.test.ts`
 * recomputes the ratios from the WCAG formula so a regression fails
 * independently of the stored values. Visual review of the rendered presets
 * remains release evidence, not a code claim.
 */

import { curatedFontFamilyKeys, type CuratedFontFamilyKey } from "./fonts";

/** How a page declares which appearance variant visitors get. */
export const themeModes = [
  "fixed-light",
  "fixed-dark",
  "visitor-system",
] as const;
export type ThemeMode = (typeof themeModes)[number];

/**
 * How a scene decides its Day/Night phase (T08.02): a locked scene uses the
 * creator-selected phase; a visitor-local scene follows the visitor's clock.
 */
export const sceneTimings = ["locked", "visitor-local"] as const;
export type SceneTiming = (typeof sceneTimings)[number];

/** The two scene phases; the Day phase renders the light-variant backdrop. */
export const scenePhases = ["day", "night"] as const;
export type ScenePhase = (typeof scenePhases)[number];

const SCENE_DAY_START_HOUR = 6;
const SCENE_DAY_END_HOUR_EXCLUSIVE = 18;

/**
 * Day is 06:00 inclusive to 18:00 exclusive in visitor-local time; other
 * hours are Night. The boundary values are config so no app or the scene
 * script's data attributes carry a literal hour.
 */
export const sceneDayStartHour = SCENE_DAY_START_HOUR;
export const sceneDayEndHourExclusive = SCENE_DAY_END_HOUR_EXCLUSIVE;

/** The visitor-local phase for one whole visitor-local hour. */
export function scenePhaseForHour(hour: number): ScenePhase {
  return hour >= SCENE_DAY_START_HOUR && hour < SCENE_DAY_END_HOUR_EXCLUSIVE
    ? "day"
    : "night";
}

const BODY_SIZE_SMALL = 14;
const BODY_SIZE_DEFAULT = 16;
const BODY_SIZE_LARGE = 18;

/** Body text size in px (16 default). */
export const themeBodySizes = [
  BODY_SIZE_SMALL,
  BODY_SIZE_DEFAULT,
  BODY_SIZE_LARGE,
] as const;
export type ThemeBodySize = (typeof themeBodySizes)[number];

/** Corner rounding (pill default): square 2 px, rounded 12 px, pill full. */
export const themeCornerStyles = ["square", "rounded", "pill"] as const;
export type ThemeCornerStyle = (typeof themeCornerStyles)[number];

const BUTTON_HEIGHT_COMPACT = 48;
const BUTTON_HEIGHT_DEFAULT = 52;
const BUTTON_HEIGHT_LARGE = 60;

/** Link/button minimum height in px (52 default). */
export const themeButtonHeights = [
  BUTTON_HEIGHT_COMPACT,
  BUTTON_HEIGHT_DEFAULT,
  BUTTON_HEIGHT_LARGE,
] as const;
export type ThemeButtonHeight = (typeof themeButtonHeights)[number];

const BLOCK_GAP_TIGHT = 8;
const BLOCK_GAP_DEFAULT = 12;
const BLOCK_GAP_RELAXED = 20;

/** Vertical gap between blocks in px (12 default). */
export const themeBlockGaps = [
  BLOCK_GAP_TIGHT,
  BLOCK_GAP_DEFAULT,
  BLOCK_GAP_RELAXED,
] as const;
export type ThemeBlockGap = (typeof themeBlockGaps)[number];

const CONTENT_WIDTH_NARROW = 400;
const CONTENT_WIDTH_DEFAULT = 560;
const CONTENT_WIDTH_WIDE = 680;

/** Responsive creator content max-width in px (560 default). */
export const themeContentWidths = [
  CONTENT_WIDTH_NARROW,
  CONTENT_WIDTH_DEFAULT,
  CONTENT_WIDTH_WIDE,
] as const;
export type ThemeContentWidth = (typeof themeContentWidths)[number];

/** Page content alignment (Centre default). */
export const themeAlignments = ["start", "center", "end"] as const;
export type ThemeAlignment = (typeof themeAlignments)[number];

/** Link treatment (filled default). */
export const themeLinkStyles = ["filled", "outline"] as const;
export type ThemeLinkStyle = (typeof themeLinkStyles)[number];

/** Shared-token shadows (None default). */
export const themeShadowStyles = ["none", "soft", "lifted"] as const;
export type ThemeShadowStyle = (typeof themeShadowStyles)[number];

/** Entrance effect (None default). Motion respects reduced-motion. */
export const themeEntrances = ["none", "fade", "rise"] as const;
export type ThemeEntrance = (typeof themeEntrances)[number];

/**
 * The confirmed heading/body font choices: the six-family curated library
 * (T08.03, CUS-03). Heading and body are two independent choices over the same
 * catalogue; delivery availability, scripts and licence records live in
 * `fonts.ts`, whose `delivered` flags publish review enforces (a family whose
 * files have not shipped blocks Publish instead of being substituted).
 */
export const themeHeadingFonts = curatedFontFamilyKeys;
export type ThemeHeadingFont = CuratedFontFamilyKey;
export const themeBodyFonts = curatedFontFamilyKeys;
export type ThemeBodyFont = CuratedFontFamilyKey;

/** Supported backdrop kinds; blur, more patterns and multi-stop gradients stay deferred. */
export const themeBackdropKinds = [
  "solid",
  "gradient",
  "dot-grid",
  "image",
] as const;
export type ThemeBackdropKind = (typeof themeBackdropKinds)[number];

const GRADIENT_ANGLE_DEFAULT_DEGREES = 155;

/** Two-stop linear gradient angle in degrees, integer (155 default). */
export const themeGradientAngleDefault = GRADIENT_ANGLE_DEFAULT_DEGREES;
export const themeGradientAngleMin = 0;
export const themeGradientAngleMax = 359;

const OVERLAY_OPACITY_STEP_PERCENT = 5;

/** Image backdrop overlay opacity in percent, steps of five (0 default). */
export const themeOverlayOpacityStepPercent = OVERLAY_OPACITY_STEP_PERCENT;
export const themeOverlayOpacityDefaultPercent = 0;
export const themeOverlayOpacityMinPercent = 0;
export const themeOverlayOpacityMaxPercent = 100;

/** Image backdrop fit; the solid fallback renders while/unless the image cannot. */
export const themeBackdropFits = ["cover", "contain"] as const;
export type ThemeBackdropFit = (typeof themeBackdropFits)[number];

const DOT_GRID_DOT_DIAMETER_PX = 2;
const DOT_GRID_GAP_PX = 16;

/** The shared dot-grid pattern geometry the renderer draws (decorative only). */
export const themeDotGridPattern = {
  dotDiameterPx: DOT_GRID_DOT_DIAMETER_PX,
  gapPx: DOT_GRID_GAP_PX,
} as const;

/**
 * The four editable palette roles (CUS-01). Surface, border and muted colors
 * derive from these in the renderer stylesheet, so creators edit exactly
 * four colors and contrast stays derived, not duplicated.
 */
export interface ThemePaletteValues {
  readonly page: string;
  readonly text: string;
  readonly accent: string;
  readonly onAccent: string;
}

export interface ThemeTypographyValues {
  readonly headingFont: ThemeHeadingFont;
  readonly bodyFont: ThemeBodyFont;
  readonly bodySize: ThemeBodySize;
}

export interface ThemeControlValues {
  readonly corners: ThemeCornerStyle;
  readonly buttonHeight: ThemeButtonHeight;
  readonly blockGap: ThemeBlockGap;
  readonly contentWidth: ThemeContentWidth;
  readonly alignment: ThemeAlignment;
  readonly linkStyle: ThemeLinkStyle;
  readonly shadow: ThemeShadowStyle;
  readonly entrance: ThemeEntrance;
}

/** Independent finite decoration opt-ins, reviewed together (none by default). */
export interface ThemeSurfaceValues {
  readonly paper: boolean;
  readonly tape: boolean;
  readonly hardShadow: boolean;
}

/** The confirmed backdrop value shapes; the image kind rides the media pipeline (T08.02). */
export type ThemeBackdropValues =
  | { readonly kind: "solid"; readonly color: string }
  | {
      readonly kind: "gradient";
      readonly angle: number;
      readonly from: string;
      readonly to: string;
    }
  | {
      readonly kind: "dot-grid";
      readonly color: string;
      readonly dotColor: string;
    }
  | {
      readonly kind: "image";
      readonly assetId: string;
      readonly fit: ThemeBackdropFit;
      /** Normalized 0-1 per axis; displayed as percentages (centre default). */
      readonly focalPoint?: { readonly x: number; readonly y: number };
      readonly fallbackColor: string;
      readonly overlayColor: string;
      readonly overlayOpacityPercent: number;
    };

/** One complete appearance value set: everything a variant must supply. */
export interface ThemeAppearanceValues {
  readonly palette: ThemePaletteValues;
  readonly typography: ThemeTypographyValues;
  readonly controls: ThemeControlValues;
  readonly surface: ThemeSurfaceValues;
  readonly backdrop: ThemeBackdropValues;
}

/** The warm flat starter structure: the confirmed default of every control. */
export const themeStarterControls: ThemeControlValues = {
  corners: "pill",
  buttonHeight: BUTTON_HEIGHT_DEFAULT,
  blockGap: BLOCK_GAP_DEFAULT,
  contentWidth: CONTENT_WIDTH_DEFAULT,
  alignment: "center",
  linkStyle: "filled",
  shadow: "none",
  entrance: "none",
};

/**
 * The starter's block gap in px, exported for the T08.04 column fit: three
 * minimum 200 px tracks at this gap need 624 px of container, so the binding
 * breakpoint follows the shared default rather than a second literal.
 */
export const defaultThemePresetBlockGap: ThemeBlockGap =
  themeStarterControls.blockGap;

export const themeStarterTypography: ThemeTypographyValues = {
  headingFont: "bricolage-grotesque",
  bodyFont: "dm-sans",
  bodySize: BODY_SIZE_DEFAULT,
};

export const themeStarterSurface: ThemeSurfaceValues = {
  paper: false,
  tape: false,
  hardShadow: false,
};

/** The preset ids as a readonly tuple for the contract's z.enum. */
export const themePresetIds = [
  "peach",
  "sage",
  "ink",
  "paper",
  "dusk",
  "brick",
] as const;
export type ThemePresetId = (typeof themePresetIds)[number];

export interface ThemePreset {
  readonly id: ThemePresetId;
  readonly name: string;
  readonly defaultMode: ThemeMode;
  readonly light: ThemeAppearanceValues;
  readonly dark: ThemeAppearanceValues;
}

export type ThemePresetVariantValues = ThemeAppearanceValues;

const PEACH_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#fbeee4",
    text: "#43230f",
    accent: "#b94a28",
    onAccent: "#fff7f0",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#fbeee4" },
};

const PEACH_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#221410",
    text: "#f4e3d7",
    accent: "#f09a6f",
    onAccent: "#2a120a",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#221410" },
};

const SAGE_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#eef2ea",
    text: "#22301f",
    accent: "#5f7a54",
    onAccent: "#f7faf4",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "dot-grid", color: "#eef2ea", dotColor: "#c9d6c2" },
};

const SAGE_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#17201a",
    text: "#e4ebdf",
    accent: "#9dbf8e",
    onAccent: "#16220f",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "dot-grid", color: "#17201a", dotColor: "#33453a" },
};

const INK_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#f5f6f8",
    text: "#10151d",
    accent: "#232e3e",
    onAccent: "#f5f7fa",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#f5f6f8" },
};

const INK_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#0d1017",
    text: "#e8eaf0",
    accent: "#c9d2e3",
    onAccent: "#10151d",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#0d1017" },
};

const PAPER_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#faf6ee",
    text: "#262019",
    accent: "#8f6748",
    onAccent: "#fbf7f0",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#faf6ee" },
};

const PAPER_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#23201b",
    text: "#ece5d8",
    accent: "#c7a184",
    onAccent: "#2a2118",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: { kind: "solid", color: "#23201b" },
};

const DUSK_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#f0eff8",
    text: "#241f3d",
    accent: "#5d4bc4",
    onAccent: "#f5f4ff",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: {
    kind: "gradient",
    angle: themeGradientAngleDefault,
    from: "#f0eff8",
    to: "#e2dff2",
  },
};

const DUSK_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#191430",
    text: "#e7e3f6",
    accent: "#9d8cff",
    onAccent: "#1b1430",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: {
    kind: "gradient",
    angle: themeGradientAngleDefault,
    from: "#191430",
    to: "#0f0b1f",
  },
};

const BRICK_LIGHT: ThemeAppearanceValues = {
  palette: {
    page: "#f9ede8",
    text: "#3a1d16",
    accent: "#b4432f",
    onAccent: "#fdf3ef",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: {
    kind: "gradient",
    angle: themeGradientAngleDefault,
    from: "#f9ede8",
    to: "#f2d8cc",
  },
};

const BRICK_DARK: ThemeAppearanceValues = {
  palette: {
    page: "#211110",
    text: "#f2e1dc",
    accent: "#e0765c",
    onAccent: "#2b1009",
  },
  typography: themeStarterTypography,
  controls: themeStarterControls,
  surface: themeStarterSurface,
  backdrop: {
    kind: "gradient",
    angle: themeGradientAngleDefault,
    from: "#211110",
    to: "#170b0a",
  },
};

/**
 * The six complete launch presets, each with reviewed light and dark
 * variants. Peach / Fixed light is the new-page default; Ink and Dusk
 * declare a dark default mode. Paper is a palette name and deliberately does
 * not enable the decorative paper surface.
 */
export const themePresets: readonly ThemePreset[] = [
  {
    id: "peach",
    name: "Peach",
    defaultMode: "fixed-light",
    light: PEACH_LIGHT,
    dark: PEACH_DARK,
  },
  {
    id: "sage",
    name: "Sage",
    defaultMode: "fixed-light",
    light: SAGE_LIGHT,
    dark: SAGE_DARK,
  },
  {
    id: "ink",
    name: "Ink",
    defaultMode: "fixed-dark",
    light: INK_LIGHT,
    dark: INK_DARK,
  },
  {
    id: "paper",
    name: "Paper",
    defaultMode: "fixed-light",
    light: PAPER_LIGHT,
    dark: PAPER_DARK,
  },
  {
    id: "dusk",
    name: "Dusk",
    defaultMode: "fixed-dark",
    light: DUSK_LIGHT,
    dark: DUSK_DARK,
  },
  {
    id: "brick",
    name: "Brick",
    defaultMode: "fixed-light",
    light: BRICK_LIGHT,
    dark: BRICK_DARK,
  },
];

/** Peach / Fixed light is the new-page default (CUS-01). */
export const defaultThemePresetId: ThemePresetId = "peach";
export const newPageThemeMode: ThemeMode = "fixed-light";
/** The resolved default preset object, so consumers never need a lookup. */
export const defaultThemePreset: ThemePreset = {
  id: "peach",
  name: "Peach",
  defaultMode: "fixed-light",
  light: PEACH_LIGHT,
  dark: PEACH_DARK,
};
