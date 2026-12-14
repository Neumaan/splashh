/**
 * Pure WCAG 2.1 relative-luminance and contrast-ratio helpers.
 * Used by token contrast gates and future creator-theme checks.
 */

export const WCAG_AA_TEXT = 4.5;
export const WCAG_AA_LARGE_TEXT = 3.0;
export const WCAG_AA_UI = 3.0;

const SHORT_HEX_LENGTH = 3;
const HEX_RADIX = 16;
const MAX_RGB_CHANNEL = 255;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;
const BYTE_MASK = 0xff;

const SRGB_LINEAR_THRESHOLD = 0.04045;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_GAMMA_OFFSET = 0.055;
const SRGB_GAMMA_SCALE = 1.055;
const SRGB_GAMMA_EXPONENT = 2.4;

const LUMINANCE_RED_WEIGHT = 0.2126;
const LUMINANCE_GREEN_WEIGHT = 0.7152;
const LUMINANCE_BLUE_WEIGHT = 0.0722;
const CONTRAST_LUMINANCE_OFFSET = 0.05;

const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/u;

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function expandHexBody(raw: string): string {
  const body = raw.slice(1);
  if (body.length === SHORT_HEX_LENGTH) {
    return body
      .split("")
      .map((digit) => `${digit}${digit}`)
      .join("");
  }
  return body;
}

export function parseHexColor(hex: string): RgbColor {
  const trimmed = hex.trim();
  if (!HEX_COLOR_PATTERN.test(trimmed)) {
    throw new RangeError(`Invalid sRGB hex color "${hex}"`);
  }
  const normalized = expandHexBody(trimmed);
  const packed = Number.parseInt(normalized, HEX_RADIX);
  return {
    r: (packed >> RED_SHIFT) & BYTE_MASK,
    g: (packed >> GREEN_SHIFT) & BYTE_MASK,
    b: packed & BYTE_MASK,
  };
}

function linearizeChannel(channel: number): number {
  const srgb = channel / MAX_RGB_CHANNEL;
  return srgb <= SRGB_LINEAR_THRESHOLD
    ? srgb / SRGB_LINEAR_DIVISOR
    : ((srgb + SRGB_GAMMA_OFFSET) / SRGB_GAMMA_SCALE) ** SRGB_GAMMA_EXPONENT;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  return (
    LUMINANCE_RED_WEIGHT * linearizeChannel(r) +
    LUMINANCE_GREEN_WEIGHT * linearizeChannel(g) +
    LUMINANCE_BLUE_WEIGHT * linearizeChannel(b)
  );
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (
    (lighter + CONTRAST_LUMINANCE_OFFSET) / (darker + CONTRAST_LUMINANCE_OFFSET)
  );
}

export function meetsWcagContrast(
  hexA: string,
  hexB: string,
  minimumRatio: number,
): boolean {
  return contrastRatio(hexA, hexB) >= minimumRatio;
}
