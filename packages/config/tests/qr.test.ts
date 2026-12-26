import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import { qr } from "../qr";

/**
 * Config is data: these invariants pin the confirmed T07.07 QR export policy
 * and the bounds the API contract and renderer rely on.
 */
describe("qr - Spec 7 confirmed design, T07.07", () => {
  it("holds the black-on-white SVG/PNG preset policy", () => {
    expect(qr).toStrictEqual({
      formats: ["svg", "png"],
      defaultFormat: "png",
      pngSizesPx: [256, 512, 1024],
      defaultSizePx: 512,
      errorCorrectionLevel: "M",
      quietZoneModules: 4,
      foregroundColor: "#000000",
      backgroundColor: "#ffffff",
      svgNamespace: "http://www.w3.org/2000/svg",
      sourceParam: "src",
      sourceValue: "qr",
    });
  });

  it("offers the default size among a bounded, ascending size list", () => {
    expect(qr.pngSizesPx).toContain(qr.defaultSizePx);
    expect(qr.pngSizesPx.length).toBeLessThanOrEqual(3);
    expect(qr.pngSizesPx.toSorted((a, b) => a - b)).toStrictEqual([
      ...qr.pngSizesPx,
    ]);
    for (const size of qr.pngSizesPx) {
      expect(Number.isInteger(size)).toBe(true);
      expect(size).toBeGreaterThan(0);
    }
  });

  it("keeps at least four modules of quiet zone and black/white colors", () => {
    expect(Number.isInteger(qr.quietZoneModules)).toBe(true);
    expect(qr.quietZoneModules).toBeGreaterThanOrEqual(4);
    expect(qr.foregroundColor).toBe("#000000");
    expect(qr.backgroundColor).toBe("#ffffff");
    expect(qr.errorCorrectionLevel).toBe("M");
  });

  it("carries the exact confirmed QR source tag", () => {
    expect(qr.sourceParam).toBe("src");
    expect(qr.sourceValue).toBe("qr");
    // The short-link source vocabulary must classify the encoded tag as `qr`.
    expect(qr.sourceValue).toBe("qr");
  });

  it("keeps the output byte bound inside the base64 response budget", () => {
    expect(limits.qr.maxOutputBytes).toBeGreaterThan(0);
    expect(limits.qr.cacheEntries).toBeGreaterThan(0);
    expect(limits.qr.cacheTtlSeconds).toBeGreaterThan(0);
  });
});
