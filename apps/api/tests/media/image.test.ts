import { limits } from "@saas/config/limits";
import { AppError } from "@saas/errors";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  assertWithinByteLimit,
  detectImageFormat,
  inspectImage,
  processImageBytes,
  suggestedAltFromFilename,
} from "../../src/media/image";

/**
 * Image pipeline behavior (T06.11, D228, D238):
 * - Accept still JPEG, PNG, WebP and AVIF detected from actual bytes.
 * - Reject GIF, SVG, HEIC, animated PNG (acTL before IDAT), animated WebP
 *   (VP8X animation flag) and animated AVIF (avis brand) with
 *   UNSUPPORTED_MEDIA_TYPE.
 * - Enforce empty (VALIDATION_FAILED) and >5 MiB (PAYLOAD_TOO_LARGE) byte caps.
 * - Inspect dimensions from headers before full decode and reject images over
 *   8,192 px per dimension or 40,000,000 total pixels.
 * - Apply EXIF orientation before resizing, strip metadata, preserve
 *   transparency, and generate WebP variants bounded to configured widths and
 *   source resolution.
 * - Suggest alt text from filename without extension, bounded to imageAlt.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function makePng(
  width: number,
  height: number,
  options?: { alpha?: boolean },
): Promise<Uint8Array> {
  return sharp({
    create: {
      width,
      height,
      channels: options?.alpha ? 4 : 3,
      background: options?.alpha
        ? { r: 20, g: 120, b: 220, alpha: 0.5 }
        : { r: 20, g: 120, b: 220 },
    },
  })
    .png()
    .toBuffer()
    .then((buf) => new Uint8Array(buf));
}

function makeAnimatedPngHeader(): Uint8Array {
  // PNG signature + minimal acTL chunk header + zero payload + zero CRC
  const chunk = new Uint8Array(16);
  chunk.set([0x00, 0x00, 0x00, 0x08], 0); // length 8
  chunk.set([0x61, 0x63, 0x54, 0x4c], 4); // "acTL"
  const out = new Uint8Array(PNG_SIGNATURE.length + chunk.length);
  out.set(PNG_SIGNATURE, 0);
  out.set(chunk, PNG_SIGNATURE.length);
  return out;
}

function makeAnimatedWebpHeader(): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  bytes.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  bytes[20] = 0x02; // animation flag
  return bytes;
}

function makeFtypHeader(brand: string): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0x66, 0x74, 0x79, 0x70], 4); // ftyp
  for (let i = 0; i < 4; i += 1) {
    bytes[8 + i] = brand.charCodeAt(i);
  }
  return bytes;
}

async function makeStillAvif(width = 64, height = 48): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 40, g: 160, b: 90 },
      },
    })
      .avif()
      .toBuffer(),
  );
}

async function frame(red: number): Promise<Buffer> {
  return sharp({
    create: {
      width: 32,
      height: 24,
      channels: 3,
      background: { r: red, g: 20, b: 30 },
    },
  })
    .png()
    .toBuffer();
}

async function makeAnimatedWebp(): Promise<Uint8Array> {
  const [first, second] = await Promise.all([frame(0), frame(200)]);
  return new Uint8Array(
    await sharp([first, second], { join: { animated: true } })
      .webp()
      .toBuffer(),
  );
}

function patchPngDimensions(
  png: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const patched = new Uint8Array(png);
  const view = new DataView(patched.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return patched;
}

describe("detectImageFormat", () => {
  it("detects JPEG, PNG, WebP and still AVIF from magic bytes", async () => {
    const png = await makePng(8, 8);
    const jpeg = new Uint8Array(await sharp(png).jpeg().toBuffer());
    const webp = new Uint8Array(await sharp(png).webp().toBuffer());
    const avif = makeFtypHeader("avif");

    expect(detectImageFormat(jpeg)).toBe("jpeg");
    expect(detectImageFormat(png)).toBe("png");
    expect(detectImageFormat(webp)).toBe("webp");
    expect(detectImageFormat(avif)).toBe("avif");
  });

  it("returns undefined for GIF, SVG, HEIC and animated AVIF headers", () => {
    expect(
      detectImageFormat(new TextEncoder().encode("GIF89a......")),
    ).toBeUndefined();
    expect(
      detectImageFormat(new TextEncoder().encode("<svg></svg>")),
    ).toBeUndefined();
    expect(detectImageFormat(makeFtypHeader("heic"))).toBeUndefined();
    expect(detectImageFormat(makeFtypHeader("avis"))).toBeUndefined();
  });
});

describe("assertWithinByteLimit", () => {
  const maxBytes =
    limits.uploads.imagesMib *
    limits.budgets.kibBytes *
    limits.budgets.kibBytes;

  it("accepts 1 byte through the configured 5 MiB ceiling", () => {
    expect(() => assertWithinByteLimit(1)).not.toThrow();
    expect(() => assertWithinByteLimit(maxBytes)).not.toThrow();
  });

  it("rejects empty input with VALIDATION_FAILED", () => {
    expect(() => assertWithinByteLimit(0)).toThrow(AppError);
    expect(() => assertWithinByteLimit(0)).toThrow(
      expect.objectContaining({ code: "VALIDATION_FAILED" }),
    );
  });

  it("rejects oversized input with PAYLOAD_TOO_LARGE", () => {
    expect(() => assertWithinByteLimit(maxBytes + 1)).toThrow(
      expect.objectContaining({ code: "PAYLOAD_TOO_LARGE" }),
    );
  });

  it("enforces the smaller 2 MiB avatar byte ceiling", () => {
    const avatarMax =
      limits.uploads.avatarsMib *
      limits.budgets.kibBytes *
      limits.budgets.kibBytes;
    expect(avatarMax).toBeLessThan(maxBytes);
    expect(() => assertWithinByteLimit(avatarMax, "avatar")).not.toThrow();
    expect(() => assertWithinByteLimit(avatarMax + 1, "avatar")).toThrow(
      expect.objectContaining({ code: "PAYLOAD_TOO_LARGE" }),
    );
    expect(() => assertWithinByteLimit(maxBytes, "avatar")).toThrow(
      expect.objectContaining({ code: "PAYLOAD_TOO_LARGE" }),
    );
  });
});

describe("suggestedAltFromFilename", () => {
  it("strips image extensions and normalizes separators", () => {
    expect(suggestedAltFromFilename("my-cover_photo.jpeg")).toBe(
      "my cover photo",
    );
    expect(suggestedAltFromFilename("hero.png")).toBe("hero");
  });

  it("truncates to limits.content.imageAlt", () => {
    const longName = `${"a".repeat(limits.content.imageAlt + 40)}.webp`;
    expect(suggestedAltFromFilename(longName)).toHaveLength(
      limits.content.imageAlt,
    );
  });
});

describe("inspectImage", () => {
  it.each([
    { label: "GIF", bytes: new TextEncoder().encode("GIF89a123456") },
    {
      label: "SVG",
      bytes: new TextEncoder().encode(
        "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
      ),
    },
    {
      label: "XML SVG",
      bytes: new TextEncoder().encode("<?xml version='1.0'?><svg></svg>"),
    },
    { label: "HEIC", bytes: makeFtypHeader("heic") },
    { label: "APNG", bytes: makeAnimatedPngHeader() },
    { label: "animated WebP", bytes: makeAnimatedWebpHeader() },
    { label: "animated AVIF", bytes: makeFtypHeader("avis") },
  ])("rejects $label with UNSUPPORTED_MEDIA_TYPE", async ({ bytes }) => {
    await expect(inspectImage(bytes)).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("rejects a real animated WebP produced by libvips", async () => {
    const animated = await makeAnimatedWebp();
    await expect(inspectImage(animated)).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("rejects an animated AVIF brand even with a decodable still payload", async () => {
    const still = await makeStillAvif();
    const animated = new Uint8Array(still);
    animated.set(new TextEncoder().encode("avis"), 8);
    await expect(inspectImage(animated)).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  });

  it("rejects malformed bytes with a valid JPEG signature", async () => {
    const malformed = Uint8Array.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]);
    await expect(inspectImage(malformed)).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
  });

  it("returns dimensions for a valid still PNG", async () => {
    const png = await makePng(64, 48);
    await expect(inspectImage(png)).resolves.toStrictEqual({
      format: "png",
      width: 64,
      height: 48,
    });
  });

  it("accepts a real still AVIF and reports the AVIF format", async () => {
    const avif = await makeStillAvif(64, 48);
    await expect(inspectImage(avif)).resolves.toStrictEqual({
      format: "avif",
      width: 64,
      height: 48,
    });
  });

  it("rejects images exceeding the 8,192 px dimension limit", async () => {
    const tooWide = await sharp({
      create: {
        width: 8193,
        height: 10,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .png()
      .toBuffer();

    await expect(inspectImage(new Uint8Array(tooWide))).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
    });
  });

  it("rejects headers exceeding the 40,000,000 pixel ceiling before decode", async () => {
    const header = patchPngDimensions(await makePng(8, 8), 8000, 5001);
    await expect(inspectImage(header)).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
    });
  });
});

describe("processImageBytes", () => {
  it("produces WebP variants bounded to source width for image and avatar kinds", async () => {
    const source = await makePng(800, 400);
    const imageResult = await processImageBytes(
      source,
      "banner_image.png",
      "image",
    );

    expect(imageResult.format).toBe("png");
    expect(imageResult.contentType).toBe("image/png");
    expect(imageResult.width).toBe(800);
    expect(imageResult.height).toBe(400);
    expect(imageResult.suggestedAlt).toBe("banner image");
    expect(imageResult.variants.map((v) => v.width)).toStrictEqual([
      96, 192, 320, 384, 640,
    ]);

    const avatarResult = await processImageBytes(
      source,
      "avatar.png",
      "avatar",
    );
    expect(avatarResult.variants.map((v) => v.width)).toStrictEqual([
      96, 192, 384,
    ]);
  });

  it("falls back to source width when source is smaller than smallest target", async () => {
    const tiny = await makePng(50, 40);
    const result = await processImageBytes(tiny, "icon.png", "image");
    expect(result.variants.map((v) => v.width)).toStrictEqual([50]);
  });

  it("preserves alpha transparency in WebP output", async () => {
    const transparent = await makePng(120, 120, { alpha: true });
    const result = await processImageBytes(transparent, "logo.png", "avatar");
    const first = result.variants[0];
    expect(first).toBeDefined();
    const meta = await sharp(first?.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.hasAlpha).toBe(true);
  });

  it("applies EXIF orientation and strips metadata from WebP variants", async () => {
    const rawJpeg = await sharp({
      create: {
        width: 100,
        height: 60,
        channels: 3,
        background: { r: 200, g: 50, b: 50 },
      },
    })
      .withMetadata({ orientation: 6 }) // 90 deg CW: display dimensions 60x100
      .jpeg()
      .toBuffer();

    const result = await processImageBytes(
      new Uint8Array(rawJpeg),
      "portrait-photo.jpg",
      "image",
    );
    expect(result.width).toBe(60);
    expect(result.height).toBe(100);
    const variant = result.variants[0];
    expect(variant).toBeDefined();
    const meta = await sharp(variant?.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(60);
    expect(meta.height).toBe(100);
    expect(meta.exif).toBeUndefined();
  });

  it("strips GPS/EXIF metadata from variants while keeping a real AVIF pipeline", async () => {
    const rawJpeg = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 30, g: 80, b: 180 },
      },
    })
      .withExif({
        IFD0: {
          Artist: "Asha",
          GPSLatitude: "37/1 46/1 30/1",
          GPSLongitude: "122/1 25/1 10/1",
        },
      })
      .jpeg()
      .toBuffer();
    const source = new Uint8Array(rawJpeg);
    expect((await sharp(source).metadata()).exif).toBeDefined();

    const jpegResult = await processImageBytes(
      source,
      "gps-photo.jpg",
      "image",
    );
    expect(jpegResult.variants).toHaveLength(1);
    const jpegVariant = jpegResult.variants[0];
    expect(jpegVariant).toBeDefined();
    const jpegMeta = await sharp(jpegVariant?.bytes).metadata();
    expect(jpegMeta.exif).toBeUndefined();
    expect(jpegMeta.format).toBe("webp");

    const avif = await makeStillAvif(80, 60);
    const avifResult = await processImageBytes(avif, "cover.avif", "image");
    expect(avifResult.format).toBe("avif");
    expect(avifResult.contentType).toBe("image/avif");
    expect(avifResult.width).toBe(80);
    expect(avifResult.height).toBe(60);
    expect(avifResult.variants.map((variant) => variant.width)).toStrictEqual([
      80,
    ]);
    const avifVariantMeta = await sharp(
      avifResult.variants[0]?.bytes,
    ).metadata();
    expect(avifVariantMeta.format).toBe("webp");
  });
});
