import {
  collectThemeFontSelections,
  type BlockType,
  type PageTheme,
  type ThemeAppearanceValues,
  type ThemeOverride,
  type PageScene,
} from "@saas/api-contract";
import {
  defaultThemePreset,
  defaultThemePresetId,
  newPageThemeMode,
  themeDotGridPattern,
} from "@saas/config/themes";

/**
 * The T08.01 theme seam: resolution of every appearance property through
 * theme -> block-type defaults -> section override -> block override, with
 * per-property provenance for the inspector, the default preset fallback and
 * the generated CSS-variable stylesheet shared by the editor preview and the
 * public host.
 *
 * All generated CSS is composed exclusively from contract-validated values
 * (canonical hex colors, config integers, validated uuids and the static
 * variable names below); no creator text ever enters the stylesheet.
 */

/**
 * The minimal structural view of the host media seam the theme stylesheet
 * needs: any `MediaPresentation` satisfies it, so the theme module never
 * imports the props module (no cycle).
 */
interface ThemeMediaSource {
  imageSource(assetId: string): { readonly src: string } | undefined;
  /** Uploaded-font delivery (T08.03): a host that can load a sanitized font resolves its URL here. */
  fontSource?(assetId: string): { readonly src: string } | undefined;
}

/** Which level won for one resolved property. */
export type ThemePropertySource = "theme" | "type" | "section" | "block";

/** The resolution target: a block, optionally inside a section. */
export interface ThemeTarget {
  readonly blockType?: BlockType | undefined;
  readonly blockId?: string | undefined;
  readonly sectionId?: string | undefined;
}

export type ThemeVariant = "light" | "dark";

export interface ResolvedThemeAppearance {
  readonly values: ThemeAppearanceValues;
  /** Dotted leaf path -> the source that won it. */
  readonly provenance: Readonly<Record<string, ThemePropertySource>>;
}

/** The allowlisted custom properties the generated stylesheet may emit. */
export const themeVariableNames = [
  "--spr-theme-bg",
  "--spr-theme-text",
  "--spr-theme-accent",
  "--spr-theme-accent-text",
  "--spr-theme-surface",
  "--spr-theme-border",
  "--spr-theme-muted",
  "--spr-theme-font-heading",
  "--spr-theme-font-body",
  "--spr-theme-body-size",
  "--spr-theme-radius",
  "--spr-theme-button-height",
  "--spr-theme-block-gap",
  "--spr-theme-content-width",
  "--spr-theme-backdrop",
  "--spr-theme-backdrop-image",
  "--spr-theme-backdrop-fallback",
  "--spr-theme-dot-color",
] as const;

/** The complete default page theme: the Peach starter in fixed light. */
export function defaultPageTheme(): PageTheme {
  return {
    presetId: defaultThemePresetId,
    mode: newPageThemeMode,
    light: defaultThemePreset.light,
    dark: defaultThemePreset.dark,
  };
}

function markLeaf(
  provenance: Record<string, ThemePropertySource>,
  group: string,
  key: string,
  source: ThemePropertySource,
): void {
  provenance[`${group}.${key}`] = source;
}

function markAll(
  values: object,
  group: string,
  source: ThemePropertySource,
  provenance: Record<string, ThemePropertySource>,
): void {
  for (const key of Object.keys(values)) {
    markLeaf(provenance, group, key, source);
  }
}

type WithOptionalUndefined<T> = {
  [K in keyof T]?: T[K] | undefined;
};

function mergeGroup<T extends object>(
  base: T,
  patch: WithOptionalUndefined<T> | undefined,
  group: string,
  source: ThemePropertySource,
  provenance: Record<string, ThemePropertySource>,
): T {
  if (patch === undefined) {
    return base;
  }
  for (const key of Object.keys(patch)) {
    markLeaf(provenance, group, key, source);
  }
  return { ...base, ...patch };
}

function mergeOverride(
  values: ThemeAppearanceValues,
  override: ThemeOverride,
  source: ThemePropertySource,
  provenance: Record<string, ThemePropertySource>,
): ThemeAppearanceValues {
  return {
    palette: mergeGroup(
      values.palette,
      override.palette,
      "palette",
      source,
      provenance,
    ),
    typography: mergeGroup(
      values.typography,
      override.typography,
      "typography",
      source,
      provenance,
    ),
    controls: mergeGroup(
      values.controls,
      override.controls,
      "controls",
      source,
      provenance,
    ),
    surface: mergeGroup(
      values.surface,
      override.surface,
      "surface",
      source,
      provenance,
    ),
    backdrop:
      override.backdrop === undefined
        ? values.backdrop
        : ((provenance["backdrop"] = source), override.backdrop),
  };
}

/**
 * Resolves one variant's appearance for the page or a target block: each
 * property resolves independently through theme -> block-type defaults ->
 * section override -> block override, and the winning source is reported per
 * dotted leaf path. A missing theme resolves the default preset.
 */
export function resolveThemeAppearance(
  theme: PageTheme | undefined,
  variant: ThemeVariant,
  target?: ThemeTarget,
): ResolvedThemeAppearance {
  const resolvedTheme = theme ?? defaultPageTheme();
  const values = resolvedTheme[variant];
  const provenance: Record<string, ThemePropertySource> = {};
  markAll(values.palette, "palette", "theme", provenance);
  markAll(values.typography, "typography", "theme", provenance);
  markAll(values.controls, "controls", "theme", provenance);
  markAll(values.surface, "surface", "theme", provenance);
  provenance["backdrop"] = "theme";

  const merged = mergeThemeLayers(values, resolvedTheme, target, provenance);
  return { values: merged, provenance };
}

/**
 * Walks the override chain for one target: theme values, then the block-type
 * defaults, the section override and the block override, deepest present
 * entry winning per property (CUS-01).
 */
function mergeThemeLayers(
  values: ThemeAppearanceValues,
  theme: PageTheme,
  target: ThemeTarget | undefined,
  provenance: Record<string, ThemePropertySource>,
): ThemeAppearanceValues {
  let merged = values;
  const layers: readonly {
    readonly source: ThemePropertySource;
    readonly override: ThemeOverride | undefined;
  }[] = [
    {
      source: "type",
      override:
        target?.blockType === undefined
          ? undefined
          : theme.typeDefaults?.[target.blockType],
    },
    {
      source: "section",
      override:
        target?.sectionId === undefined
          ? undefined
          : theme.overrides?.sections?.[target.sectionId],
    },
    {
      source: "block",
      override:
        target?.blockId === undefined
          ? undefined
          : theme.overrides?.blocks?.[target.blockId],
    },
  ];
  for (const layer of layers) {
    if (layer.override !== undefined) {
      merged = mergeOverride(merged, layer.override, layer.source, provenance);
    }
  }
  return merged;
}

// --- stylesheet generation ----------------------------------------------------

/** One block the renderer wants theme styles for. */
export interface ThemeStyledBlock {
  readonly id: string;
  readonly type: BlockType;
}

/**
 * Partial records: the lookups fall back to the shared tokens so a future
 * config font or corner choice that has not reached this map yet still
 * renders with the starter tokens.
 */
const RADIUS_PX: Partial<Record<string, string>> = {
  square: "2px",
  rounded: "12px",
  pill: "9999px",
};
/**
 * The curated families' CSS stacks (T08.03): each face names its shipped
 * subset family first, then the curated Noto Sans Devanagari fallback so
 * Devanagari text falls through to it, then the script-generic system
 * fallback. A browser only fetches the subset files the rendered text
 * actually resolves to, so a page loads only the families it uses.
 */
const FONT_STACKS: Partial<Record<string, string>> = {
  "bricolage-grotesque":
    '"Bricolage Grotesque Variable","Bricolage Grotesque","Noto Sans Devanagari",system-ui,sans-serif',
  "dm-sans":
    '"DM Sans Variable","DM Sans","Noto Sans Devanagari",system-ui,sans-serif',
  "playfair-display":
    '"Playfair Display Variable","Playfair Display","Noto Sans Devanagari",Georgia,serif',
  lora: '"Lora Variable","Lora","Noto Sans Devanagari",Georgia,serif',
  "space-mono": '"Space Mono","Noto Sans Devanagari",ui-monospace,monospace',
  "noto-sans-devanagari":
    '"Noto Sans Devanagari Variable","Noto Sans Devanagari",system-ui,sans-serif',
};

/** A URL safe to embed in a CSS `url()`: no quotes, parens or whitespace. */
function safeCssUrl(value: string): string | undefined {
  if (/["'()\s]/u.test(value) || value.length === 0) {
    return undefined;
  }
  return value;
}

/**
 * Defense in depth for untrusted documents: a canonical hex color or
 * nothing. The contract validates the same shape; the renderer never
 * echoes a value that could break out of its declaration.
 */
function safeHexColor(value: unknown): string | undefined {
  return typeof value === "string" && /^#[0-9a-f]{6}$/u.test(value)
    ? value
    : undefined;
}

/** A bounded integer or nothing, so no text can ride along into CSS. */
function safePx(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : undefined;
}

function fontStackFor(key: string): string {
  return FONT_STACKS[key] ?? "var(--font-heading)";
}

/** A validated uuid's uploaded face rides the curated stack as its fallback. */
const FONT_ASSET_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const FONT_ASSET_FAMILY_PREFIX = "spr-font-";

function selectionStack(key: string, assetId: string | undefined): string {
  const stack = fontStackFor(key);
  if (assetId === undefined || !FONT_ASSET_ID_PATTERN.test(assetId)) {
    return stack;
  }
  return `"${FONT_ASSET_FAMILY_PREFIX}${assetId}",${stack}`;
}

/**
 * The @font-face rules for every uploaded font the theme references that the
 * host media seam can load. The public host resolves nothing yet (public font
 * delivery is the open O-S6-01 handoff and publish review blocks such themes),
 * so the curated fallback stack renders instead.
 */
function fontFaceRules(
  theme: PageTheme,
  media: ThemeMediaSource | undefined,
): readonly string[] {
  if (media?.fontSource === undefined) {
    return [];
  }
  const rules: string[] = [];
  const seen = new Set<string>();
  for (const selection of collectThemeFontSelections({ theme })) {
    const assetId = selection.assetId;
    if (
      assetId === undefined ||
      seen.has(assetId) ||
      !FONT_ASSET_ID_PATTERN.test(assetId)
    ) {
      continue;
    }
    seen.add(assetId);
    const source = media.fontSource(assetId);
    const src = source === undefined ? undefined : safeCssUrl(source.src);
    if (src === undefined) {
      continue;
    }
    rules.push(
      `@font-face{font-family:"${FONT_ASSET_FAMILY_PREFIX}${assetId}";src:url(${src}) format("woff2");font-display:swap}`,
    );
  }
  return rules;
}

function radiusFor(corner: string): string {
  return RADIUS_PX[corner] ?? "9999px";
}

/** Hex color + integer percentage -> rgba() for the backdrop overlay. */
const HEX_CHANNEL_START = 1;
const HEX_CHANNEL_GREEN_START = 3;
const HEX_CHANNEL_BLUE_START = 5;
const HEX_CHANNEL_END = 7;
const PERCENT_SCALE = 100;

function rgbaFromHex(hex: string, opacityPercent: number): string {
  const r = Number.parseInt(
    hex.slice(HEX_CHANNEL_START, HEX_CHANNEL_GREEN_START),
    16,
  );
  const g = Number.parseInt(
    hex.slice(HEX_CHANNEL_GREEN_START, HEX_CHANNEL_BLUE_START),
    16,
  );
  const b = Number.parseInt(
    hex.slice(HEX_CHANNEL_BLUE_START, HEX_CHANNEL_END),
    16,
  );
  return `rgba(${r},${g},${b},${opacityPercent / PERCENT_SCALE})`;
}

const FOCAL_POINT_CENTER = 0.5;
/** A dot's radius is half its diameter, in whole pattern geometry. */
const DOT_RADIUS_DIVISOR = 2;
const GRADIENT_ANGLE_MAX_DEGREES = 359;
const GRADIENT_ANGLE_MIN_DEGREES = 0;

function declarations(
  values: ThemeAppearanceValues,
  media: ThemeMediaSource | undefined,
): string {
  const parts: string[] = [
    ...colorDeclarations(values),
    `--spr-theme-font-heading:${selectionStack(values.typography.headingFont, values.typography.headingFontAssetId)}`,
    `--spr-theme-font-body:${selectionStack(values.typography.bodyFont, values.typography.bodyFontAssetId)}`,
    `--spr-theme-radius:${radiusFor(values.controls.corners)}`,
  ];
  const bodySize = safePx(values.typography.bodySize);
  if (bodySize !== undefined) {
    parts.push(`--spr-theme-body-size:${bodySize}px`);
  }
  for (const [name, size] of [
    ["--spr-theme-button-height", values.controls.buttonHeight],
    ["--spr-theme-block-gap", values.controls.blockGap],
    ["--spr-theme-content-width", values.controls.contentWidth],
  ] as const) {
    const px = safePx(size);
    if (px !== undefined) {
      parts.push(`${name}:${px}px`);
    }
  }
  parts.push(...backdropDeclarations(values.backdrop, media));
  return parts.join(";");
}

/** The four editable palette roles, re-checked before emission. */
function colorDeclarations(values: ThemeAppearanceValues): readonly string[] {
  const roles: readonly (readonly [string, string | undefined])[] = [
    ["--spr-theme-bg", safeHexColor(values.palette.page)],
    ["--spr-theme-text", safeHexColor(values.palette.text)],
    ["--spr-theme-accent", safeHexColor(values.palette.accent)],
    ["--spr-theme-accent-text", safeHexColor(values.palette.onAccent)],
  ];
  const parts: string[] = [];
  for (const [name, color] of roles) {
    if (color !== undefined) {
      parts.push(`${name}:${color}`);
    }
  }
  return parts;
}

/** The confirmed backdrop kinds; every value re-checked before emission. */
function backdropDeclarations(
  backdrop: ThemeAppearanceValues["backdrop"],
  media: ThemeMediaSource | undefined,
): readonly string[] {
  if (backdrop.kind === "gradient") {
    return gradientBackdropDeclarations(backdrop);
  }
  if (backdrop.kind === "dot-grid") {
    return dotGridBackdropDeclarations(backdrop);
  }
  if (backdrop.kind === "image") {
    return imageBackdropDeclarations(backdrop, media);
  }
  const color = safeHexColor(backdrop.color);
  return color === undefined ? [] : [`--spr-theme-backdrop:${color}`];
}

function gradientBackdropDeclarations(
  backdrop: Extract<ThemeAppearanceValues["backdrop"], { kind: "gradient" }>,
): readonly string[] {
  const from = safeHexColor(backdrop.from);
  const to = safeHexColor(backdrop.to);
  if (
    from === undefined ||
    to === undefined ||
    !Number.isInteger(backdrop.angle) ||
    backdrop.angle < GRADIENT_ANGLE_MIN_DEGREES ||
    backdrop.angle > GRADIENT_ANGLE_MAX_DEGREES
  ) {
    return [];
  }
  return [
    `--spr-theme-backdrop:linear-gradient(${backdrop.angle}deg,${from},${to})`,
  ];
}

function dotGridBackdropDeclarations(
  backdrop: Extract<ThemeAppearanceValues["backdrop"], { kind: "dot-grid" }>,
): readonly string[] {
  const parts: string[] = [];
  const color = safeHexColor(backdrop.color);
  const dotColor = safeHexColor(backdrop.dotColor);
  if (color !== undefined && dotColor !== undefined) {
    // The shared pattern geometry: one dot per tile, embedded in the layer so
    // the complete background value rides a single variable.
    const radiusPx = themeDotGridPattern.dotDiameterPx / DOT_RADIUS_DIVISOR;
    parts.push(
      `--spr-theme-backdrop:radial-gradient(circle,${dotColor} ${radiusPx}px,transparent ${radiusPx}px) 0 0/${themeDotGridPattern.gapPx}px ${themeDotGridPattern.gapPx}px,${color}`,
    );
  }
  if (dotColor !== undefined) {
    parts.push(`--spr-theme-dot-color:${dotColor}`);
  }
  return parts;
}

function imageBackdropDeclarations(
  backdrop: Extract<ThemeAppearanceValues["backdrop"], { kind: "image" }>,
  media: ThemeMediaSource | undefined,
): readonly string[] {
  const fallback = safeHexColor(backdrop.fallbackColor);
  const parts: string[] =
    fallback === undefined ? [] : [`--spr-theme-backdrop-fallback:${fallback}`];
  const source =
    media === undefined ? undefined : media.imageSource(backdrop.assetId);
  const src = source === undefined ? undefined : safeCssUrl(source.src);
  const overlay = safeHexColor(backdrop.overlayColor);
  if (src === undefined) {
    return fallback === undefined
      ? parts
      : [...parts, `--spr-theme-backdrop:${fallback}`];
  }
  const x = Math.round(
    (backdrop.focalPoint?.x ?? FOCAL_POINT_CENTER) * PERCENT_SCALE,
  );
  const y = Math.round(
    (backdrop.focalPoint?.y ?? FOCAL_POINT_CENTER) * PERCENT_SCALE,
  );
  const layers: string[] = [];
  if (
    overlay !== undefined &&
    Number.isInteger(backdrop.overlayOpacityPercent) &&
    backdrop.overlayOpacityPercent > 0
  ) {
    // A color alone is not a background layer: the overlay rides a
    // same-color gradient above the image.
    const overlayColor = rgbaFromHex(overlay, backdrop.overlayOpacityPercent);
    layers.push(`linear-gradient(${overlayColor},${overlayColor})`);
  }
  layers.push(
    `url(${src}) ${x}% ${y}%/${backdrop.fit === "contain" ? "contain" : "cover"}`,
  );
  // The solid fallback is the final layer, so a failed image load shows it.
  if (fallback !== undefined) {
    layers.push(fallback);
  }
  parts.push(`--spr-theme-backdrop:${layers.join(",")}`);
  return parts;
}

/** The var-backed properties that may differ per block. */
function blockDeclarations(
  values: ThemeAppearanceValues,
  page: ThemeAppearanceValues,
): string | undefined {
  const parts: string[] = [];
  for (const role of ["page", "text", "accent", "onAccent"] as const) {
    if (values.palette[role] !== page.palette[role]) {
      parts.push(`--spr-theme-${role}:${values.palette[role]}`);
    }
  }
  // Font selections compare as the curated key plus its optional uploaded
  // asset, so an override that changes either emits its own declaration.
  if (
    values.typography.headingFont !== page.typography.headingFont ||
    values.typography.headingFontAssetId !== page.typography.headingFontAssetId
  ) {
    parts.push(
      `--spr-theme-font-heading:${selectionStack(values.typography.headingFont, values.typography.headingFontAssetId)}`,
    );
  }
  if (
    values.typography.bodyFont !== page.typography.bodyFont ||
    values.typography.bodyFontAssetId !== page.typography.bodyFontAssetId
  ) {
    parts.push(
      `--spr-theme-font-body:${selectionStack(values.typography.bodyFont, values.typography.bodyFontAssetId)}`,
    );
  }
  if (values.typography.bodySize !== page.typography.bodySize) {
    parts.push(`--spr-theme-body-size:${values.typography.bodySize}px`);
  }
  if (values.controls.corners !== page.controls.corners) {
    parts.push(`--spr-theme-radius:${radiusFor(values.controls.corners)}`);
  }
  if (values.controls.buttonHeight !== page.controls.buttonHeight) {
    parts.push(`--spr-theme-button-height:${values.controls.buttonHeight}px`);
  }
  return parts.length === 0 ? undefined : parts.join(";");
}

function blockRule(
  block: ThemeStyledBlock,
  theme: PageTheme,
  variant: ThemeVariant,
  page: ThemeAppearanceValues,
  prefix: string,
): string | undefined {
  const resolved = resolveThemeAppearance(theme, variant, {
    blockType: block.type,
    blockId: block.id,
  });
  const declarationsForBlock = blockDeclarations(resolved.values, page);
  if (declarationsForBlock === undefined) {
    return undefined;
  }
  return `${prefix}[data-spr-block-id="${block.id}"]{${declarationsForBlock}}`;
}

/**
 * Generates the scoped theme stylesheet: the base (light, or dark for
 * fixed-dark) page variables, the dark variant behind a
 * `prefers-color-scheme` media query for visitor-system mode, per-block
 * override rules keyed by `data-spr-block-id`, and — when the document
 * declares a scene (T08.02) — the two phase rules that override only the
 * backdrop, emitted after every other rule so a phase outranks the
 * dark-variant backdrop. Every value comes from the validated theme
 * document and the host media seam.
 */
export function themeStylesheet(options: {
  readonly theme?: PageTheme | undefined;
  readonly media?: ThemeMediaSource | undefined;
  readonly blocks: readonly ThemeStyledBlock[];
  readonly scene?: PageScene | undefined;
}): string {
  const theme = options.theme ?? defaultPageTheme();
  const baseVariant: ThemeVariant =
    theme.mode === "fixed-dark" ? "dark" : "light";
  const pageBase = resolveThemeAppearance(theme, baseVariant).values;
  const rules: string[] = [
    ...fontFaceRules(theme, options.media),
    `.spr-page{${declarations(pageBase, options.media)}}`,
  ];
  for (const block of options.blocks) {
    const rule = blockRule(block, theme, baseVariant, pageBase, "");
    if (rule !== undefined) {
      rules.push(rule);
    }
  }
  if (theme.mode === "visitor-system") {
    const pageDark = resolveThemeAppearance(theme, "dark").values;
    const darkRules = [
      `.spr-page[data-spr-mode="visitor-system"]{${declarations(pageDark, options.media)}}`,
    ];
    for (const block of options.blocks) {
      const rule = blockRule(
        block,
        theme,
        "dark",
        pageDark,
        `.spr-page[data-spr-mode="visitor-system"] `,
      );
      if (rule !== undefined) {
        darkRules.push(rule);
      }
    }
    rules.push(`@media (prefers-color-scheme: dark){${darkRules.join("")}}`);
  }
  if (options.scene !== undefined) {
    rules.push(...sceneRules(theme, options.media));
  }
  return rules.join("");
}

/**
 * The two scene phase rules (T08.02): the Day phase renders the light
 * variant's backdrop, the Night phase the dark variant's. They override the
 * backdrop only — the palette, typography and controls keep following the
 * theme's appearance mode.
 */
function sceneRules(
  theme: PageTheme,
  media: ThemeMediaSource | undefined,
): readonly string[] {
  return (["day", "night"] as const).map((phase) => {
    const variant: ThemeVariant = phase === "day" ? "light" : "dark";
    const values = resolveThemeAppearance(theme, variant).values;
    return `.spr-page[data-spr-scene="${phase}"]{${backdropDeclarations(
      values.backdrop,
      media,
    ).join(";")}}`;
  });
}
