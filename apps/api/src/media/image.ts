import { limits } from "@saas/config/limits";
import { AppError } from "@saas/errors";
import sharp from "sharp";

/**
 * Image pipeline (T06.11, D228, D238): magic-byte format detection, still-only
 * enforcement (PNG/APNG chunk check, WebP animation flag, AVIF brand check),
 * dimension bounds inspected from headers before full decode, EXIF orientation
 * applied before resize, metadata stripped, and WebP variants bounded to the
 * configured widths and the source resolution.
 */

export type AllowedImageFormat = "jpeg" | "png" | "webp" | "avif";

export interface ImageVariantOutput {
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
}

export interface ProcessedImage {
  readonly format: AllowedImageFormat;
  readonly contentType: string;
  readonly width: number;
  readonly height: number;
  readonly suggestedAlt: string;
  readonly variants: readonly ImageVariantOutput[];
}

const textEncoder = new TextEncoder();
const PNG_SIGNATURE = Uint8Array.from(Buffer.from("89504e470d0a1a0a", "hex"));
const JPEG_SIGNATURE = Uint8Array.from(Buffer.from("ffd8ff", "hex"));
const WEBP_ANIMATION_FLAG = 0x02;
const CONTENT_TYPES: Record<AllowedImageFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};
const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "mif1",
  "msf1",
]);
const EXTENSION_PATTERN = /\.(?:jpe?g|png|webp|avif)$/iu;
const SEPARATOR_PATTERN = /[-_\s]+/gu;
const SVG_PROLOG_PATTERN =
  /^(?:\uFEFF)?(?:\s|<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)*<svg[\s>]/iu;

const BITS_PER_BYTE = 8;
const SHIFT_16 = 16;
const SHIFT_24 = 24;
const BYTES_PER_UINT32 = 4;
const EVEN_ALIGNMENT = 2;
const OFFSET_BYTE_1 = 1;
const OFFSET_BYTE_2 = 2;
const OFFSET_BYTE_3 = 3;
const PNG_CHUNK_HEADER_BYTES = 8;
const PNG_CRC_BYTES = 4;
const WEBP_HEADER_BYTES = 12;
const WEBP_MIN_FOURCC_BYTES = 16;
const WEBP_VP8X_FLAGS_OFFSET = 20;
const WEBP_VP8X_MIN_BYTES = 21;
const WEBP_RIFF_WEBP_OFFSET = 8;
const WEBP_RIFF_CHUNK_HEADER = 8;
const ISO_BMFF_FTYP_MIN_BYTES = 12;
const ISO_BMFF_FTYP_BOX_MIN_SIZE = 16;
const ISO_BMFF_FTYP_TAG_OFFSET = 4;
const ISO_BMFF_FTYP_HEADER_BYTES = 8;
const ISO_BMFF_FTYP_MINOR_VERSION_OFFSET = 12;
const SVG_HEAD_BYTES = 512;
const EXIF_ORIENTATION_SWAP = 5;

function ascii(text: string): Uint8Array {
  return textEncoder.encode(text);
}

function startsWithBytes(bytes: Uint8Array, prefix: Uint8Array): boolean {
  return (
    bytes.length >= prefix.length &&
    prefix.every((value, index) => bytes[index] === value)
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let text = "";
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[offset + index] ?? 0);
  }
  return text;
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << SHIFT_24) |
      ((bytes[offset + OFFSET_BYTE_1] ?? 0) << SHIFT_16) |
      ((bytes[offset + OFFSET_BYTE_2] ?? 0) << BITS_PER_BYTE) |
      (bytes[offset + OFFSET_BYTE_3] ?? 0)) >>>
    0
  );
}

function readUint32Le(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + OFFSET_BYTE_1] ?? 0) << BITS_PER_BYTE) |
      ((bytes[offset + OFFSET_BYTE_2] ?? 0) << SHIFT_16) |
      ((bytes[offset + OFFSET_BYTE_3] ?? 0) << SHIFT_24)) >>>
    0
  );
}

function isPng(bytes: Uint8Array): boolean {
  return startsWithBytes(bytes, PNG_SIGNATURE);
}

function isJpeg(bytes: Uint8Array): boolean {
  return startsWithBytes(bytes, JPEG_SIGNATURE);
}

function isWebp(bytes: Uint8Array): boolean {
  return (
    startsWithBytes(bytes, ascii("RIFF")) &&
    bytes.length >= WEBP_HEADER_BYTES &&
    startsWithBytes(bytes.subarray(WEBP_RIFF_WEBP_OFFSET), ascii("WEBP"))
  );
}

function isGif(bytes: Uint8Array): boolean {
  return (
    startsWithBytes(bytes, ascii("GIF87a")) ||
    startsWithBytes(bytes, ascii("GIF89a"))
  );
}

/**
 * Reads the ISO-BMFF `ftyp` box brands (major brand plus compatible brands)
 * bounded by the declared box size and the available bytes. Used to separate
 * still AVIF from animated AVIF (`avis`) and HEIC/HEIF inputs.
 */
function ftypBrands(bytes: Uint8Array): readonly string[] | undefined {
  if (
    bytes.length < ISO_BMFF_FTYP_MIN_BYTES ||
    readAscii(bytes, ISO_BMFF_FTYP_TAG_OFFSET, BYTES_PER_UINT32) !== "ftyp"
  ) {
    return undefined;
  }
  const declaredSize = readUint32Be(bytes, 0);
  const boxSize = Math.min(
    declaredSize >= ISO_BMFF_FTYP_BOX_MIN_SIZE ? declaredSize : bytes.length,
    bytes.length,
  );
  const brands: string[] = [];
  for (
    let offset = ISO_BMFF_FTYP_HEADER_BYTES;
    offset + BYTES_PER_UINT32 <= boxSize;
    offset += BYTES_PER_UINT32
  ) {
    if (offset === ISO_BMFF_FTYP_MINOR_VERSION_OFFSET) {
      continue; // minor_version, not a brand
    }
    brands.push(readAscii(bytes, offset, BYTES_PER_UINT32));
  }
  return brands;
}

function isHeicLike(bytes: Uint8Array): boolean {
  const brands = ftypBrands(bytes);
  if (brands === undefined) {
    return false;
  }
  return brands.some((brand) => HEIC_BRANDS.has(brand) && brand !== "mif1");
}

function isHeifGeneric(bytes: Uint8Array): boolean {
  const brands = ftypBrands(bytes);
  return (
    brands !== undefined && !brands.includes("avif") && brands.includes("mif1")
  );
}

function isAnimatedAvif(bytes: Uint8Array): boolean {
  const brands = ftypBrands(bytes);
  return brands !== undefined && brands.includes("avis");
}

function isStillAvif(bytes: Uint8Array): boolean {
  const brands = ftypBrands(bytes);
  if (brands === undefined || brands.includes("avis")) {
    return false;
  }
  if (brands.some((brand) => brand !== "mif1" && HEIC_BRANDS.has(brand))) {
    return false;
  }
  return brands.includes("avif");
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, SVG_HEAD_BYTES))
    .trimStart();
  return SVG_PROLOG_PATTERN.test(head);
}

/** Reads PNG chunks until the first image data to find an animation header. */
function isAnimatedPng(bytes: Uint8Array): boolean {
  let offset = PNG_SIGNATURE.length;
  while (offset + PNG_CHUNK_HEADER_BYTES <= bytes.length) {
    const length = readUint32Be(bytes, offset);
    const type = readAscii(bytes, offset + BYTES_PER_UINT32, BYTES_PER_UINT32);
    if (type === "acTL") {
      return true;
    }
    if (type === "IDAT" || type === "IEND") {
      return false;
    }
    offset += PNG_CHUNK_HEADER_BYTES + length + PNG_CRC_BYTES;
  }
  return false;
}

function hasWebpAnimationChunk(bytes: Uint8Array): boolean {
  let offset = WEBP_HEADER_BYTES;
  while (offset + WEBP_RIFF_CHUNK_HEADER <= bytes.length) {
    const id = readAscii(bytes, offset, BYTES_PER_UINT32);
    if (id === "ANIM" || id === "ANMF") {
      return true;
    }
    const size = readUint32Le(bytes, offset + BYTES_PER_UINT32);
    offset += WEBP_RIFF_CHUNK_HEADER + size + (size % EVEN_ALIGNMENT);
  }
  return false;
}

function isAnimatedWebp(bytes: Uint8Array): boolean {
  if (bytes.length < WEBP_MIN_FOURCC_BYTES) {
    return false;
  }
  const fourcc = readAscii(bytes, WEBP_HEADER_BYTES, BYTES_PER_UINT32);
  if (
    fourcc === "VP8X" &&
    bytes.length >= WEBP_VP8X_MIN_BYTES &&
    ((bytes[WEBP_VP8X_FLAGS_OFFSET] ?? 0) & WEBP_ANIMATION_FLAG) !== 0
  ) {
    return true;
  }
  // A malformed or non-canonical container may still carry ANIM/ANMF chunks;
  // walk the RIFF chunks so animation cannot bypass the VP8X flag.
  return hasWebpAnimationChunk(bytes);
}

export function detectImageFormat(
  bytes: Uint8Array,
): AllowedImageFormat | undefined {
  if (isJpeg(bytes)) {
    return "jpeg";
  }
  if (isPng(bytes)) {
    return "png";
  }
  if (isWebp(bytes)) {
    return "webp";
  }
  if (isStillAvif(bytes)) {
    return "avif";
  }
  return undefined;
}

function assertStillAndKnown(bytes: Uint8Array): AllowedImageFormat {
  if (isGif(bytes) || looksLikeSvg(bytes)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Only still JPEG, PNG, WebP and AVIF images are supported",
    );
  }
  if (isAnimatedAvif(bytes)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Animated AVIF images are not supported",
    );
  }
  if (isHeicLike(bytes) || isHeifGeneric(bytes)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "HEIC and HEIF images are not supported",
    );
  }
  if (isPng(bytes) && isAnimatedPng(bytes)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Animated PNG images are not supported",
    );
  }
  if (isWebp(bytes) && isAnimatedWebp(bytes)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Animated WebP images are not supported",
    );
  }
  const format = detectImageFormat(bytes);
  if (format === undefined) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Unrecognized or unsupported image format",
    );
  }
  return format;
}

export function maxImageBytes(kind: "image" | "avatar" = "image"): number {
  const mib =
    kind === "avatar" ? limits.uploads.avatarsMib : limits.uploads.imagesMib;
  return mib * limits.budgets.kibBytes * limits.budgets.kibBytes;
}

export function assertWithinByteLimit(
  byteLength: number,
  kind: "image" | "avatar" = "image",
): void {
  const maxBytes = maxImageBytes(kind);
  if (byteLength <= 0 || byteLength > maxBytes) {
    throw new AppError(
      byteLength > maxBytes ? "PAYLOAD_TOO_LARGE" : "VALIDATION_FAILED",
      byteLength > maxBytes
        ? "Image exceeds the upload size limit"
        : "Image is empty",
    );
  }
}

export function suggestedAltFromFilename(filename: string): string {
  const base = filename.replace(EXTENSION_PATTERN, "");
  const words = base.replace(SEPARATOR_PATTERN, " ").trim();
  const fallback = words.length > 0 ? words : filename.trim();
  return fallback.slice(0, limits.content.imageAlt);
}

interface SharpMetadataLike {
  readonly format?: string | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly pages?: number | undefined;
  readonly orientation?: number | undefined;
}

function metadataFormatMatches(
  metadataFormat: string | undefined,
  format: AllowedImageFormat,
): boolean {
  if (metadataFormat === format) {
    return true;
  }
  // libvips reports AVIF through the HEIF container decoder.
  return format === "avif" && metadataFormat === "heif";
}

function assertMetadataWithinLimits(
  metadata: SharpMetadataLike,
  format: AllowedImageFormat,
): { readonly width: number; readonly height: number } {
  if (!metadataFormatMatches(metadata.format, format)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Image content does not match its detected format",
    );
  }
  if ((metadata.pages ?? 1) > 1) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Animated images are not supported",
    );
  }
  const rawWidth = metadata.width ?? 0;
  const rawHeight = metadata.height ?? 0;
  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new AppError("VALIDATION_FAILED", "Image dimensions are invalid");
  }
  if (
    rawWidth > limits.media.maxDimension ||
    rawHeight > limits.media.maxDimension ||
    rawWidth * rawHeight > limits.media.maxPixels
  ) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Image dimensions exceed the allowed limits",
    );
  }
  const swapped = (metadata.orientation ?? 1) >= EXIF_ORIENTATION_SWAP;
  return swapped
    ? { width: rawHeight, height: rawWidth }
    : { width: rawWidth, height: rawHeight };
}

function sharpOptions() {
  return {
    limitInputPixels: limits.media.maxPixels,
    failOn: "error" as const,
    animated: false,
  };
}

interface InspectedImage {
  readonly format: AllowedImageFormat;
  readonly width: number;
  readonly height: number;
}

/**
 * Inspects bytes from magic numbers and image headers only, enforcing the byte
 * cap, still-format rules and dimension/pixel bounds before any full decode.
 */
async function inspectImageBytes(
  bytes: Uint8Array,
  kind: "image" | "avatar",
): Promise<InspectedImage> {
  assertWithinByteLimit(bytes.byteLength, kind);
  const format = assertStillAndKnown(bytes);
  let metadata: SharpMetadataLike;
  try {
    metadata = await sharp(bytes, sharpOptions()).metadata();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes("pixel limit")
    ) {
      throw new AppError(
        "PAYLOAD_TOO_LARGE",
        "Image dimensions exceed the allowed limits",
      );
    }
    throw new AppError("VALIDATION_FAILED", "Image could not be decoded");
  }
  const dimensions = assertMetadataWithinLimits(metadata, format);
  return { format, ...dimensions };
}

/** Reads headers only (no full decode) to enforce bounds before processing. */
export async function inspectImage(bytes: Uint8Array): Promise<InspectedImage> {
  return inspectImageBytes(bytes, "image");
}

function widthTargets(
  kind: "image" | "avatar",
  sourceWidth: number,
): readonly number[] {
  const configured =
    kind === "avatar"
      ? limits.media.variantWidths.avatar
      : [...limits.media.thumbnailWidths, ...limits.media.variantWidths.image];
  const widths = [...new Set(configured)]
    .toSorted((left, right) => left - right)
    .filter((width) => width <= sourceWidth);
  return widths.length > 0 ? widths : [sourceWidth];
}

export async function processImageBytes(
  bytes: Uint8Array,
  filename: string,
  kind: "image" | "avatar" = "image",
): Promise<ProcessedImage> {
  const inspected = await inspectImageBytes(bytes, kind);
  const targets = widthTargets(kind, inspected.width);
  const variants: ImageVariantOutput[] = [];
  for (const targetWidth of targets) {
    try {
      const output = await sharp(bytes, sharpOptions())
        .rotate()
        .resize({ width: targetWidth, withoutEnlargement: true })
        .webp({ quality: limits.media.webpQuality })
        .toBuffer({ resolveWithObject: true });
      variants.push({
        width: output.info.width,
        height: output.info.height,
        bytes: new Uint8Array(output.data),
      });
    } catch {
      throw new AppError("VALIDATION_FAILED", "Image could not be processed");
    }
  }
  return {
    format: inspected.format,
    contentType: CONTENT_TYPES[inspected.format],
    width: inspected.width,
    height: inspected.height,
    suggestedAlt: suggestedAltFromFilename(filename),
    variants,
  };
}
