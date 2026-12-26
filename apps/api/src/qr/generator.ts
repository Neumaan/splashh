import { limits } from "@saas/config/limits";
import { qr, type QrFormat, type QrSizePx } from "@saas/config/qr";
import { AppError } from "@saas/errors";
import * as QRCode from "qrcode";
import sharp from "sharp";

/**
 * Black-on-white QR renderer (T07.07, Spec 7 confirmed design). The matrix is
 * created by `qrcode` at the configured M error-correction level; rendering
 * uses whole-pixel modules with the configured quiet zone, white padding to
 * the exact requested square dimension and no logo or other decoration. SVG
 * and PNG share the same module layout so both rasterize to the same symbol.
 */

export interface QrGenerateInput {
  readonly payload: string;
  readonly format: QrFormat;
  readonly sizePx: number;
}

export type QrContentType = "image/svg+xml" | "image/png";

export interface QrGeneratedImage {
  readonly bytes: Buffer;
  readonly format: QrFormat;
  readonly sizePx: QrSizePx;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly contentType: QrContentType;
}

export const QR_CONTENT_TYPES: Readonly<Record<QrFormat, QrContentType>> = {
  svg: "image/svg+xml",
  png: "image/png",
};

const HEX_COLOR_PATTERN = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/iu;
const SHORT_HEX_LENGTH = 3;
const HEX_PAIR_LENGTH = 2;
const HEX_GREEN_OFFSET = HEX_PAIR_LENGTH;
const HEX_BLUE_OFFSET = 4;
const HEX_RADIX = 16;
const QUIET_ZONE_SIDES = 2;
const CENTER_DIVISOR = 2;
const RGB_CHANNELS = 3;
const GREEN_CHANNEL = 1;
const BLUE_CHANNEL = 2;

interface RgbColor {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

interface ModuleLayout {
  readonly sizePx: QrSizePx;
  readonly moduleCount: number;
  readonly moduleSizePx: number;
  readonly offsetPx: number;
  readonly quietZoneModules: number;
  readonly modules: Uint8Array;
}

function parseChannel(hex: string, offset: number): number {
  return Number.parseInt(
    hex.slice(offset, offset + HEX_PAIR_LENGTH),
    HEX_RADIX,
  );
}

function parseHexColor(value: string): RgbColor {
  if (!HEX_COLOR_PATTERN.test(value)) {
    throw new AppError("INTERNAL", "Invalid QR color configuration");
  }
  const hex = value.slice(1);
  const expanded =
    hex.length === SHORT_HEX_LENGTH
      ? hex
          .split("")
          .map((part) => `${part}${part}`)
          .join("")
      : hex;
  return {
    red: parseChannel(expanded, 0),
    green: parseChannel(expanded, HEX_GREEN_OFFSET),
    blue: parseChannel(expanded, HEX_BLUE_OFFSET),
  };
}

function assertSupportedInput(input: QrGenerateInput): void {
  const payloadBytes = Buffer.byteLength(input.payload, "utf8");
  if (payloadBytes === 0) {
    throw new AppError("VALIDATION_FAILED", "QR payload is empty");
  }
  if (payloadBytes > limits.qr.maxPayloadBytes) {
    throw new AppError("PAYLOAD_TOO_LARGE", "QR payload is too large");
  }
  if (!(qr.formats as readonly string[]).includes(input.format)) {
    throw new AppError("VALIDATION_FAILED", "Unsupported QR format");
  }
}

function requireSupportedSize(sizePx: number): QrSizePx {
  const supported = qr.pngSizesPx.find((candidate) => candidate === sizePx);
  if (supported === undefined) {
    throw new AppError("VALIDATION_FAILED", "Unsupported QR size");
  }
  return supported;
}

function buildLayout(input: QrGenerateInput): ModuleLayout {
  assertSupportedInput(input);
  const sizePx = requireSupportedSize(input.sizePx);
  let symbol: QRCode.QRCode;
  try {
    symbol = QRCode.create(input.payload, {
      errorCorrectionLevel: qr.errorCorrectionLevel,
    });
  } catch {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "QR payload exceeds QR code capacity",
    );
  }
  const quietZoneModules = qr.quietZoneModules;
  const moduleCount = symbol.modules.size;
  const totalModules = moduleCount + quietZoneModules * QUIET_ZONE_SIDES;
  const moduleSizePx = Math.floor(sizePx / totalModules);
  if (moduleSizePx < 1) {
    throw new AppError(
      "VALIDATION_FAILED",
      "QR payload does not fit the selected size",
    );
  }
  const renderedPx = totalModules * moduleSizePx;
  if (renderedPx > sizePx) {
    throw new AppError("INTERNAL", "QR module layout exceeds output size");
  }
  return {
    sizePx,
    moduleCount,
    moduleSizePx,
    offsetPx: Math.floor((sizePx - renderedPx) / CENTER_DIVISOR),
    quietZoneModules,
    modules: symbol.modules.data,
  };
}

function isDark(layout: ModuleLayout, row: number, column: number): boolean {
  return layout.modules[row * layout.moduleCount + column] === 1;
}

function renderSvg(layout: ModuleLayout): Buffer {
  const segments: string[] = [];
  for (let row = 0; row < layout.moduleCount; row += 1) {
    for (let column = 0; column < layout.moduleCount; column += 1) {
      if (!isDark(layout, row, column)) {
        continue;
      }
      const x =
        layout.offsetPx +
        (column + layout.quietZoneModules) * layout.moduleSizePx;
      const y =
        layout.offsetPx + (row + layout.quietZoneModules) * layout.moduleSizePx;
      const size = layout.moduleSizePx;
      segments.push(
        `M${String(x)} ${String(y)}h${String(size)}v${String(size)}h-${String(size)}z`,
      );
    }
  }
  const size = layout.sizePx;
  const svg =
    `<svg xmlns="${qr.svgNamespace}" width="${String(size)}" height="${String(size)}" viewBox="0 0 ${String(size)} ${String(size)}" shape-rendering="crispEdges">` +
    `<rect width="${String(size)}" height="${String(size)}" fill="${qr.backgroundColor}"/>` +
    `<path fill="${qr.foregroundColor}" d="${segments.join("")}"/>` +
    `</svg>`;
  return Buffer.from(svg, "utf8");
}

function writeRgb(pixels: Buffer, offset: number, color: RgbColor): void {
  pixels[offset] = color.red;
  pixels[offset + GREEN_CHANNEL] = color.green;
  pixels[offset + BLUE_CHANNEL] = color.blue;
}

function paintDarkModule(
  pixels: Buffer,
  layout: ModuleLayout,
  row: number,
  column: number,
  foreground: RgbColor,
): void {
  const startX =
    layout.offsetPx + (column + layout.quietZoneModules) * layout.moduleSizePx;
  const startY =
    layout.offsetPx + (row + layout.quietZoneModules) * layout.moduleSizePx;
  for (let y = 0; y < layout.moduleSizePx; y += 1) {
    for (let x = 0; x < layout.moduleSizePx; x += 1) {
      const pixelIndex = (startY + y) * layout.sizePx + (startX + x);
      writeRgb(pixels, pixelIndex * RGB_CHANNELS, foreground);
    }
  }
}

async function renderPng(layout: ModuleLayout): Promise<Buffer> {
  const foreground = parseHexColor(qr.foregroundColor);
  const background = parseHexColor(qr.backgroundColor);
  const side = layout.sizePx;
  const pixelCount = side * side;
  const pixels = Buffer.alloc(pixelCount * RGB_CHANNELS);
  for (let index = 0; index < pixelCount; index += 1) {
    writeRgb(pixels, index * RGB_CHANNELS, background);
  }
  for (let row = 0; row < layout.moduleCount; row += 1) {
    for (let column = 0; column < layout.moduleCount; column += 1) {
      if (isDark(layout, row, column)) {
        paintDarkModule(pixels, layout, row, column, foreground);
      }
    }
  }
  return sharp(pixels, {
    raw: { width: side, height: side, channels: RGB_CHANNELS },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function generateQr(
  input: QrGenerateInput,
): Promise<QrGeneratedImage> {
  const layout = buildLayout(input);
  const bytes =
    input.format === "svg" ? renderSvg(layout) : await renderPng(layout);
  if (bytes.byteLength > limits.qr.maxOutputBytes) {
    throw new AppError("PAYLOAD_TOO_LARGE", "QR output is too large");
  }
  return {
    bytes,
    format: input.format,
    sizePx: layout.sizePx,
    widthPx: layout.sizePx,
    heightPx: layout.sizePx,
    contentType: QR_CONTENT_TYPES[input.format],
  };
}
