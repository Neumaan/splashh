/**
 * QR export policy (Spec 7 confirmed design, T07.07). Black-on-white SVG and
 * PNG with no logos, M error correction and a four-module quiet zone. PNG
 * presets are 256, 512 (default) and 1,024 px; every output renders
 * whole-pixel modules and pads with white to the exact requested dimension.
 * Encoded URLs carry the configured source parameter so scans are attributed
 * to the QR category.
 */
export interface QrPolicy {
  readonly formats: readonly ["svg", "png"];
  readonly defaultFormat: "svg" | "png";
  readonly pngSizesPx: readonly number[];
  readonly defaultSizePx: number;
  readonly errorCorrectionLevel: "M";
  readonly quietZoneModules: number;
  readonly foregroundColor: string;
  readonly backgroundColor: string;
  readonly svgNamespace: string;
  readonly sourceParam: string;
  readonly sourceValue: string;
}

const PNG_SIZE_SMALL = 256;
const PNG_SIZE_DEFAULT = 512;
const PNG_SIZE_LARGE = 1024;

export const qr = {
  formats: ["svg", "png"],
  defaultFormat: "png",
  pngSizesPx: [PNG_SIZE_SMALL, PNG_SIZE_DEFAULT, PNG_SIZE_LARGE],
  defaultSizePx: PNG_SIZE_DEFAULT,
  errorCorrectionLevel: "M",
  quietZoneModules: 4,
  foregroundColor: "#000000",
  backgroundColor: "#ffffff",
  svgNamespace: "http://www.w3.org/2000/svg",
  sourceParam: "src",
  sourceValue: "qr",
} as const satisfies QrPolicy;

export type QrFormat = (typeof qr.formats)[number];
export type QrSizePx = (typeof qr.pngSizesPx)[number];
