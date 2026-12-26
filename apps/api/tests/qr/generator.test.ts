import { limits } from "@saas/config/limits";
import { qr } from "@saas/config/qr";
import { describe, expect, it } from "vitest";

import { generateQr } from "../../src/qr/generator";
import {
  createQrService,
  profileQrPayload,
  qrFilename,
  shortLinkQrPayload,
} from "../../src/qr/service";
import {
  decodeQr,
  rasterize,
  rgbaAt,
  type DecodedQr,
  type RasterImage,
} from "./support";

const BLACK = "0,0,0,255";
const WHITE = "255,255,255,255";

function colorKey(rgba: readonly [number, number, number, number]): string {
  return rgba.join(",");
}

function isInsideSymbol(
  x: number,
  y: number,
  offsetPx: number,
  renderedPx: number,
): boolean {
  return (
    x >= offsetPx &&
    x < offsetPx + renderedPx &&
    y >= offsetPx &&
    y < offsetPx + renderedPx
  );
}

function assertBlackWhiteAndWhitePadding(
  raster: RasterImage,
  sizePx: number,
  offsetPx: number,
  renderedPx: number,
): void {
  for (let y = 0; y < sizePx; y += 1) {
    for (let x = 0; x < sizePx; x += 1) {
      const key = colorKey(rgbaAt(raster, x, y));
      if (key !== BLACK && key !== WHITE) {
        throw new Error(`pixel ${x},${y} is not black/white: ${key}`);
      }
      if (!isInsideSymbol(x, y, offsetPx, renderedPx) && key !== WHITE) {
        throw new Error(`padding pixel ${x},${y} is not white`);
      }
    }
  }
}

function assertModuleSolid(
  raster: RasterImage,
  startX: number,
  startY: number,
  moduleSizePx: number,
): void {
  const expected = colorKey(rgbaAt(raster, startX, startY));
  for (let dy = 0; dy < moduleSizePx; dy += 1) {
    for (let dx = 0; dx < moduleSizePx; dx += 1) {
      if (colorKey(rgbaAt(raster, startX + dx, startY + dy)) !== expected) {
        throw new Error("a module is not a solid pixel block");
      }
    }
  }
}

function assertWholePixelModules(
  raster: RasterImage,
  moduleCount: number,
  moduleSizePx: number,
  offsetPx: number,
): void {
  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      const startX = offsetPx + (column + qr.quietZoneModules) * moduleSizePx;
      const startY = offsetPx + (row + qr.quietZoneModules) * moduleSizePx;
      assertModuleSolid(raster, startX, startY, moduleSizePx);
    }
  }
}

function assertWhiteRect(
  raster: RasterImage,
  xStart: number,
  xEnd: number,
  yStart: number,
  yEnd: number,
): void {
  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      if (colorKey(rgbaAt(raster, x, y)) !== WHITE) {
        throw new Error(`quiet-zone pixel ${x},${y} is not white`);
      }
    }
  }
}

function assertQuietZone(
  raster: RasterImage,
  offsetPx: number,
  renderedPx: number,
  quietPx: number,
): void {
  const xStart = offsetPx;
  const yStart = offsetPx;
  const xEnd = offsetPx + renderedPx;
  const yEnd = offsetPx + renderedPx;
  assertWhiteRect(raster, xStart, xEnd, yStart, yStart + quietPx);
  assertWhiteRect(raster, xStart, xEnd, yEnd - quietPx, yEnd);
  assertWhiteRect(
    raster,
    xStart,
    xStart + quietPx,
    yStart + quietPx,
    yEnd - quietPx,
  );
  assertWhiteRect(
    raster,
    xEnd - quietPx,
    xEnd,
    yStart + quietPx,
    yEnd - quietPx,
  );
}

/**
 * Verifies the rendered square is black-on-white only, uses whole-pixel
 * modules aligned to the configured quiet zone, and pads with white to the
 * exact preset dimension.
 */
function assertGeometry(decoded: DecodedQr, sizePx: number): void {
  const { raster, version } = decoded;
  expect(raster.width).toBe(sizePx);
  expect(raster.height).toBe(sizePx);

  const moduleCount = version * 4 + 17;
  const totalModules = moduleCount + qr.quietZoneModules * 2;
  const moduleSizePx = Math.floor(sizePx / totalModules);
  const renderedPx = totalModules * moduleSizePx;
  const offsetPx = Math.floor((sizePx - renderedPx) / 2);
  expect(moduleSizePx).toBeGreaterThanOrEqual(1);
  expect(qr.quietZoneModules).toBeGreaterThanOrEqual(4);

  assertBlackWhiteAndWhitePadding(raster, sizePx, offsetPx, renderedPx);
  assertWholePixelModules(raster, moduleCount, moduleSizePx, offsetPx);
  assertQuietZone(
    raster,
    offsetPx,
    renderedPx,
    qr.quietZoneModules * moduleSizePx,
  );
}

function sampleModule(
  decoded: DecodedQr,
  sizePx: number,
  row: number,
  column: number,
): string {
  const moduleCount = decoded.version * 4 + 17;
  const totalModules = moduleCount + qr.quietZoneModules * 2;
  const moduleSizePx = Math.floor(sizePx / totalModules);
  const renderedPx = totalModules * moduleSizePx;
  const offsetPx = Math.floor((sizePx - renderedPx) / 2);
  const x =
    offsetPx +
    (column + qr.quietZoneModules) * moduleSizePx +
    Math.floor(moduleSizePx / 2);
  const y =
    offsetPx +
    (row + qr.quietZoneModules) * moduleSizePx +
    Math.floor(moduleSizePx / 2);
  return colorKey(rgbaAt(decoded.raster, x, y));
}

/**
 * Reads both copies of the format information's error-correction bits.
 * The raw format word is XORed with 0x5412; level M has data bits 00, so both
 * copies carry bit 14 = dark and bit 13 = light.
 */
function assertErrorCorrectionM(decoded: DecodedQr, sizePx: number): void {
  const moduleCount = decoded.version * 4 + 17;
  expect(sampleModule(decoded, sizePx, 8, 0)).toBe(BLACK);
  expect(sampleModule(decoded, sizePx, 8, 1)).toBe(WHITE);
  expect(sampleModule(decoded, sizePx, moduleCount - 1, 8)).toBe(BLACK);
  expect(sampleModule(decoded, sizePx, moduleCount - 2, 8)).toBe(WHITE);
}

function maxPayload(prefix: string): string {
  const bytes = Buffer.byteLength(prefix, "utf8");
  const filler = "a".repeat(limits.qr.maxPayloadBytes - bytes);
  return `${prefix}${filler}`;
}

describe("QR generator (T07.07)", () => {
  const payloads = [
    ["profile", profileQrPayload("ada")],
    ["short link", shortLinkQrPayload("ab12cd34")],
    [
      "maximum profile payload",
      maxPayload("https://splashh.me/@ada?src=qr&pad="),
    ],
    [
      "maximum short-link payload",
      maxPayload("https://splashh.me/l/ab12cd34?src=qr&pad="),
    ],
  ] as const;

  it("encodes the configured source tag on both URL types", () => {
    expect(profileQrPayload("ada")).toBe("https://splashh.me/@ada?src=qr");
    expect(shortLinkQrPayload("ab12cd34")).toBe(
      "https://splashh.me/l/ab12cd34?src=qr",
    );
    for (const [kind, payload] of payloads) {
      const parsed = new URL(payload);
      expect(parsed.searchParams.get("src"), kind).toBe("qr");
    }
  });

  it("independently decodes both URL types and maximum payloads at every PNG preset and rasterized SVG", async () => {
    for (const [kind, payload] of payloads) {
      for (const sizePx of qr.pngSizesPx) {
        const png = await generateQr({ payload, format: "png", sizePx });
        expect(png.contentType, `${kind} png ${sizePx}`).toBe("image/png");
        expect(png.widthPx).toBe(sizePx);
        expect(png.heightPx).toBe(sizePx);
        const decodedPng = await decodeQr(png.bytes, "png");
        expect(decodedPng.data, `${kind} png ${sizePx}`).toBe(payload);
        assertGeometry(decodedPng, sizePx);
        assertErrorCorrectionM(decodedPng, sizePx);

        const svg = await generateQr({ payload, format: "svg", sizePx });
        expect(svg.contentType, `${kind} svg ${sizePx}`).toBe("image/svg+xml");
        expect(svg.widthPx).toBe(sizePx);
        expect(svg.heightPx).toBe(sizePx);
        const decodedSvg = await decodeQr(svg.bytes, "svg");
        expect(decodedSvg.data, `${kind} svg ${sizePx}`).toBe(payload);
        assertGeometry(decodedSvg, sizePx);
        assertErrorCorrectionM(decodedSvg, sizePx);
      }
    }
  }, 60_000);

  it("renders SVG at exact dimensions with only the configured black/white fills and no logos", async () => {
    const svg = await generateQr({
      payload: profileQrPayload("ada"),
      format: "svg",
      sizePx: 512,
    });
    const markup = svg.bytes.toString("utf8");
    expect(markup).toContain(
      `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"`,
    );
    expect(markup).toContain(`fill="${qr.backgroundColor}"`);
    expect(markup).toContain(`fill="${qr.foregroundColor}"`);
    expect(markup).not.toMatch(/<image|<use|href=/iu);
    const raster = await rasterize(svg.bytes, "svg");
    expect(raster.width).toBe(512);
    expect(raster.height).toBe(512);
  });

  it("selects the default PNG 512 preset and caches repeated renders", async () => {
    const service = createQrService({ nowMs: () => 0 });
    const first = await service.render({
      payload: profileQrPayload("ada"),
      filename: qrFilename("page-ada-qr", "png"),
    });
    expect(first).toMatchObject({
      url: "https://splashh.me/@ada?src=qr",
      format: "png",
      sizePx: qr.defaultSizePx,
      widthPx: 512,
      heightPx: 512,
      contentType: "image/png",
      filename: "page-ada-qr.png",
    });
    expect(first.byteLength).toBe(
      Buffer.from(first.dataBase64, "base64").length,
    );
    const decoded = await decodeQr(
      Buffer.from(first.dataBase64, "base64"),
      "png",
    );
    expect(decoded.data).toBe("https://splashh.me/@ada?src=qr");
    assertGeometry(decoded, 512);

    let generateCalls = 0;
    const cached = createQrService({
      nowMs: () => 0,
      generate: async (input) => {
        generateCalls += 1;
        return generateQr(input);
      },
    });
    const request = {
      payload: profileQrPayload("ada"),
      filename: "page-ada-qr.png",
    };
    const a = await cached.render(request);
    const b = await cached.render(request);
    expect(generateCalls).toBe(1);
    expect(b.dataBase64).toBe(a.dataBase64);
    await cached.render({ ...request, format: "svg", sizePx: 256 });
    expect(generateCalls).toBe(2);
    await cached.render({ ...request, format: "svg", sizePx: 1024 });
    expect(generateCalls).toBe(3);
  });

  it("refuses empty, oversized and unsupported requests", async () => {
    await expect(
      generateQr({ payload: "", format: "png", sizePx: 512 }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(
      generateQr({
        payload: "a".repeat(limits.qr.maxPayloadBytes + 1),
        format: "png",
        sizePx: 512,
      }),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
    await expect(
      generateQr({
        payload: profileQrPayload("ada"),
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- proves the runtime guard rejects formats outside the configured union
        format: "gif" as "png",
        sizePx: 512,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await expect(
      generateQr({
        payload: profileQrPayload("ada"),
        format: "png",
        sizePx: 300,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
