import jsQR from "jsqr";
import sharp from "sharp";

const RGBA_CHANNELS = 4;
const GREEN_CHANNEL = 1;
const BLUE_CHANNEL = 2;
const ALPHA_CHANNEL = 3;

/** Raw RGBA raster size and pixels used by independent QR decoding tests. */
export interface RasterImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface DecodedQr {
  readonly data: string;
  readonly version: number;
  readonly raster: RasterImage;
}

/**
 * Rasterizes an SVG or PNG buffer through sharp/libvips and returns the raw
 * RGBA pixels. SVG is rasterized at its intrinsic px dimensions.
 */
export async function rasterize(
  bytes: Uint8Array,
  format: "svg" | "png",
): Promise<RasterImage> {
  const pipeline =
    format === "svg"
      ? sharp(Buffer.from(bytes), { density: 72 })
      : sharp(Buffer.from(bytes));
  const { data, info } = await pipeline
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data),
  };
}

/** Independently decodes a QR image with jsQR. */
export async function decodeQr(
  bytes: Uint8Array,
  format: "svg" | "png",
): Promise<DecodedQr> {
  const raster = await rasterize(bytes, format);
  const decoded = jsQR(raster.data, raster.width, raster.height, {
    inversionAttempts: "dontInvert",
  });
  if (decoded === null) {
    throw new Error(`jsQR could not decode the ${format} output`);
  }
  return {
    data: decoded.data,
    version: decoded.version,
    raster,
  };
}

export function rgbaAt(
  raster: RasterImage,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const offset = (y * raster.width + x) * RGBA_CHANNELS;
  return [
    raster.data[offset] ?? 0,
    raster.data[offset + GREEN_CHANNEL] ?? 0,
    raster.data[offset + BLUE_CHANNEL] ?? 0,
    raster.data[offset + ALPHA_CHANNEL] ?? 0,
  ];
}
