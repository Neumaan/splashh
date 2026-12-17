/// <reference types="node" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  contrastRatio,
  meetsWcagContrast,
  relativeLuminance,
  WCAG_AA_TEXT,
  WCAG_AA_UI,
} from "@saas/ui/contrast";

/**
 * Behaviors under test (from design-system.md §§2, 5, 8 and T05.01):
 * 1. WCAG 2.1 relative luminance and contrast ratio match hand-verified sRGB math
 *    (black=0, white=1, ratio 21:1; design-system.md §2.1 measured pairs) and
 *    reject malformed hex strings.
 * 2. packages/ui/tokens.css defines complete light (@theme) and dark
 *    ([data-theme="dark"] and prefers-color-scheme: dark) color palettes.
 * 3. Every used light and dark text/surface pair passes WCAG AA (>= 4.5:1).
 * 4. Every meaningful control-border, switch off-track, focus-ring, and
 *    warning-border boundary passes WCAG AA UI (>= 3.0:1), specifically fixing
 *    the historical #D9D4C9 control-border gap (1.4:1).
 * 5. Global accessibility rules (:focus-visible, prefers-reduced-motion,
 *    forced-colors) are present in tokens.css.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Permission/ownership/concurrent-request checks do not apply to pure
 *   deterministic color-contrast calculations and static CSS token parsing.
 */

const TOKENS_CSS_PATH = fileURLToPath(
  new URL("../tokens.css", import.meta.url),
);

const REQUIRED_COLOR_TOKENS = [
  "--color-bg",
  "--color-surface",
  "--color-card",
  "--color-card-quiet",
  "--color-line",
  "--color-divider",
  "--color-control-border",
  "--color-line-strong",
  "--color-ink",
  "--color-on-ink",
  "--color-ink-2",
  "--color-muted",
  "--color-muted-2",
  "--color-off",
  "--color-nav-active",
  "--color-focus-ring",
  "--color-ink-surface",
  "--color-ink-line",
  "--color-ink-text",
  "--color-ink-text-2",
  "--color-forest",
  "--color-on-forest",
  "--color-forest-ink",
  "--color-lime",
  "--color-lime-ink",
  "--color-lime-soft",
  "--color-lime-tint",
  "--color-good-bg",
  "--color-good-fg",
  "--color-warn-bg",
  "--color-warn-fg",
  "--color-warn-border",
  "--color-info-bg",
  "--color-info-fg",
  "--color-neutral-bg",
  "--color-neutral-fg",
  "--color-caution-bg",
  "--color-caution-fg",
  "--color-danger",
] as const;

type ColorTokenName = (typeof REQUIRED_COLOR_TOKENS)[number];

function extractBlock(source: string, headerPattern: RegExp): string {
  const match = headerPattern.exec(source);
  if (match === null) {
    throw new Error(`Missing CSS block matching ${String(headerPattern)}`);
  }
  const openBrace = source.indexOf("{", match.index);
  let depth = 0;
  for (let i = openBrace; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openBrace + 1, i);
      }
    }
  }
  throw new Error(`Unclosed CSS block matching ${String(headerPattern)}`);
}

function parseColorVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const pattern = /(--color-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/gu;
  for (const match of block.matchAll(pattern)) {
    const name = match[1];
    const value = match[2];
    if (name !== undefined && value !== undefined) {
      vars[name] = value.toUpperCase();
    }
  }
  return vars;
}

function token(vars: Record<string, string>, name: ColorTokenName): string {
  const value = vars[name];
  if (value === undefined) {
    throw new Error(`Missing token ${name}`);
  }
  return value;
}

describe("WCAG 2.1 contrast calculator", () => {
  it("computes relative luminance at sRGB black, white, low linear values, and midtones", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBe(1);
    expect(relativeLuminance("#FFF")).toBe(1);
    expect(relativeLuminance(" #123 ")).toBeCloseTo(
      relativeLuminance("#112233"),
      8,
    );
    // Low channel 5/255 = 0.0196 <= 0.04045 -> linear segment: (5/255)/12.92 = 0.0015176
    expect(relativeLuminance("#050505")).toBeCloseTo(5 / 255 / 12.92, 6);
    // Pure sRGB red: R=1 -> L = 0.2126
    expect(relativeLuminance("#FF0000")).toBeCloseTo(0.2126, 4);
  });

  it("computes symmetric contrast ratios matching design-system.md §2.1", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBe(1);

    // Design-system.md §2.1 measured light-mode pairs
    expect(contrastRatio("#1B1B18", "#FDFCFA")).toBeCloseTo(16.8, 1);
    expect(contrastRatio("#55544D", "#FDFCFA")).toBeCloseTo(7.4, 1);
    expect(contrastRatio("#0F5A3F", "#FDFCFA")).toBeCloseTo(8.0, 1);
    expect(contrastRatio("#FFFFFF", "#0F5A3F")).toBeCloseTo(8.2, 1);
    expect(contrastRatio("#123A22", "#E9F7D2")).toBeCloseTo(11.3, 1);
    expect(contrastRatio("#0E1A14", "#C6F26B")).toBeCloseTo(13.9, 1);
    // Historical failing border value cited in design-system.md §2.1
    expect(contrastRatio("#D9D4C9", "#FDFCFA")).toBeLessThan(WCAG_AA_UI);
  });

  it("checks AA text and UI thresholds and rejects invalid hex colors", () => {
    expect(WCAG_AA_TEXT).toBe(4.5);
    expect(WCAG_AA_UI).toBe(3.0);
    expect(meetsWcagContrast("#55544D", "#FDFCFA", WCAG_AA_TEXT)).toBe(true);
    expect(meetsWcagContrast("#D9D4C9", "#FDFCFA", WCAG_AA_UI)).toBe(false);

    expect(() => relativeLuminance("not-hex")).toThrow(RangeError);
    expect(() => relativeLuminance("#12345")).toThrow(RangeError);
    expect(() => relativeLuminance("#GGGGGG")).toThrow(RangeError);
    expect(() => contrastRatio("#12", "#FFFFFF")).toThrow(RangeError);
  });
});

describe("tokens.css light & dark palette contrast gates", () => {
  const css = readFileSync(TOKENS_CSS_PATH, "utf8");
  const lightBlock = extractBlock(css, /@theme\s*\{/u);
  const darkAttrBlock = extractBlock(css, /:root\[data-theme="dark"\]\s*\{/u);
  const darkMediaBlock = extractBlock(
    css,
    /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/u,
  );
  const light = parseColorVars(lightBlock);
  const darkAttr = parseColorVars(darkAttrBlock);
  const darkMedia = parseColorVars(darkMediaBlock);

  it("defines every required color token in light and both dark blocks identically", () => {
    for (const name of REQUIRED_COLOR_TOKENS) {
      expect(light[name], `light ${name}`).toMatch(/^#[0-9A-F]{6}$/u);
      expect(darkAttr[name], `dark attr ${name}`).toMatch(/^#[0-9A-F]{6}$/u);
      expect(darkMedia[name], `dark media ${name}`).toBe(darkAttr[name]);
    }
  });

  const textPairs: ReadonlyArray<
    readonly [string, ColorTokenName, ColorTokenName]
  > = [
    ["ink on bg", "--color-ink", "--color-bg"],
    ["ink on surface", "--color-ink", "--color-surface"],
    ["ink on card", "--color-ink", "--color-card"],
    ["ink on card-quiet", "--color-ink", "--color-card-quiet"],
    ["ink on nav-active", "--color-ink", "--color-nav-active"],
    ["ink on lime-tint", "--color-ink", "--color-lime-tint"],
    ["on-ink on ink", "--color-on-ink", "--color-ink"],
    ["ink-2 on bg", "--color-ink-2", "--color-bg"],
    ["ink-2 on surface", "--color-ink-2", "--color-surface"],
    ["ink-2 on card", "--color-ink-2", "--color-card"],
    ["muted on bg", "--color-muted", "--color-bg"],
    ["muted on surface", "--color-muted", "--color-surface"],
    ["muted on card", "--color-muted", "--color-card"],
    ["muted-2 on bg", "--color-muted-2", "--color-bg"],
    ["muted-2 on surface", "--color-muted-2", "--color-surface"],
    ["muted-2 on card", "--color-muted-2", "--color-card"],
    ["forest on bg", "--color-forest", "--color-bg"],
    ["forest on surface", "--color-forest", "--color-surface"],
    ["forest on card", "--color-forest", "--color-card"],
    ["on-forest on forest", "--color-on-forest", "--color-forest"],
    ["forest-ink on lime-soft", "--color-forest-ink", "--color-lime-soft"],
    ["lime-ink on lime", "--color-lime-ink", "--color-lime"],
    ["good-fg on good-bg", "--color-good-fg", "--color-good-bg"],
    ["warn-fg on warn-bg", "--color-warn-fg", "--color-warn-bg"],
    ["info-fg on info-bg", "--color-info-fg", "--color-info-bg"],
    ["neutral-fg on neutral-bg", "--color-neutral-fg", "--color-neutral-bg"],
    ["caution-fg on caution-bg", "--color-caution-fg", "--color-caution-bg"],
    ["danger on surface", "--color-danger", "--color-surface"],
    ["danger on card", "--color-danger", "--color-card"],
    ["ink-text on ink-surface", "--color-ink-text", "--color-ink-surface"],
    ["ink-text-2 on ink-surface", "--color-ink-text-2", "--color-ink-surface"],
  ];

  it.each(textPairs)(
    "light mode text pair '%s' meets >= 4.5:1",
    (label, fg, bg) => {
      const ratio = contrastRatio(token(light, fg), token(light, bg));
      expect(ratio, `${label} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(
        WCAG_AA_TEXT,
      );
    },
  );

  it.each(textPairs)(
    "dark mode text pair '%s' meets >= 4.5:1",
    (label, fg, bg) => {
      const ratio = contrastRatio(token(darkAttr, fg), token(darkAttr, bg));
      expect(ratio, `${label} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(
        WCAG_AA_TEXT,
      );
    },
  );

  const uiPairsLight: ReadonlyArray<
    readonly [string, ColorTokenName, ColorTokenName]
  > = [
    ["control-border on card", "--color-control-border", "--color-card"],
    ["control-border on surface", "--color-control-border", "--color-surface"],
    [
      "control-border on card-quiet",
      "--color-control-border",
      "--color-card-quiet",
    ],
    ["control-border on bg", "--color-control-border", "--color-bg"],
    ["off on card", "--color-off", "--color-card"],
    ["off on surface", "--color-off", "--color-surface"],
    ["focus-ring on card", "--color-focus-ring", "--color-card"],
    ["focus-ring on surface", "--color-focus-ring", "--color-surface"],
    ["focus-ring on bg", "--color-focus-ring", "--color-bg"],
    ["ink-line on ink-surface", "--color-ink-line", "--color-ink-surface"],
  ];

  const uiPairsDark: ReadonlyArray<
    readonly [string, ColorTokenName, ColorTokenName]
  > = [
    ...uiPairsLight,
    ["warn-border on warn-bg", "--color-warn-border", "--color-warn-bg"],
    ["warn-border on card", "--color-warn-border", "--color-card"],
  ];

  it.each(uiPairsLight)(
    "light mode UI boundary '%s' meets >= 3.0:1",
    (label, fg, bg) => {
      const ratio = contrastRatio(token(light, fg), token(light, bg));
      expect(ratio, `${label} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(
        WCAG_AA_UI,
      );
    },
  );

  it.each(uiPairsDark)(
    "dark mode UI boundary '%s' meets >= 3.0:1",
    (label, fg, bg) => {
      const ratio = contrastRatio(token(darkAttr, fg), token(darkAttr, bg));
      expect(ratio, `${label} (${ratio.toFixed(2)}:1)`).toBeGreaterThanOrEqual(
        WCAG_AA_UI,
      );
    },
  );

  it("defines fixed print tokens for black-on-white output", () => {
    expect(light["--color-print-bg"]).toBe("#FFFFFF");
    expect(light["--color-print-ink"]).toBe("#000000");
  });

  it("includes global focus-visible, prefers-reduced-motion, and forced-colors rules", () => {
    expect(css).toMatch(/:focus-visible/u);
    expect(css).toMatch(
      /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/u,
    );
    expect(css).toMatch(/transition-duration\s*:\s*0\.01ms\s*!important/u);
    expect(css).toMatch(/animation-duration\s*:\s*0\.01ms\s*!important/u);
    expect(css).toMatch(/@media\s*\(\s*forced-colors\s*:\s*active\s*\)/u);
    expect(css).toMatch(/CanvasText/u);
    expect(css).toMatch(/Highlight/u);
  });
});
