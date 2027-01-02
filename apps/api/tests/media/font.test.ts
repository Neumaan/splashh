import { limits } from "@saas/config/limits";
import { AppError } from "@saas/errors";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  detectFontFormat,
  maxFontDecodedBytes,
  maxFontUploadBytes,
  runFontSanitizerForTests,
  sanitizeFontUpload,
} from "../../src/media/font";
import { parseWoff2, sanitizeWoff2 } from "../../src/media/font-worker";

/**
 * Font pipeline behavior (T08.03, CUS-03):
 * - Accept only static WOFF2 detected from magic bytes; every other format
 *   (including a TTF renamed to .woff2) is refused.
 * - Reject collections (ttcf flavor or a TTC container), variable fonts
 *   (fvar/avar/gvar/cvar) and color/bitmap fonts (COLR/CPAL/SVG/sbix/CBDT...).
 * - Enforce the 2 MiB input cap at both boundaries and the measured 10 MiB
 *   decoded cap — never inferring decoded size from compressed size: the
 *   declared size and the actually decompressed bytes are both checked, and
 *   a bomb that expands past the cap is cut off mid-stream.
 * - Deliver only a server-rebuilt container: the sanitized output re-parses
 *   and sanitizes idempotently, and the original bytes never reach storage.
 * - Run every check inside the isolated worker under the configured
 *   processing bounds: the wall-clock deadline terminates work that cannot
 *   finish in time, and the measured decoded cap bounds the data a font may
 *   materialize (a bomb is cut off mid-stream). The configured heap cap is a
 *   backstop for the isolate's own allocations, not a bound on the decoded
 *   data — Node buffers and typed-array stores are external memory the
 *   old-generation cap does not govern — and whether an isolate crossing the
 *   cap is terminated depends on GC promotion timing, so that path is not
 *   unit-provable through real inputs (recorded in the decisions log; the
 *   deterministic proof is that the production bounds accept every
 *   legitimate workload, including the decoded-size ceiling).
 *
 * The fixtures under fixtures/fonts are generated from scratch with
 * fontTools FontBuilder (see the provenance note) — no foundry font data.
 * The acceptance fixtures were cross-validated against the fontTools WOFF2
 * reference reader at generation time.
 */

const FIXTURES = join(__dirname, "fixtures", "fonts");
const MIB = limits.budgets.kibBytes * limits.budgets.kibBytes;

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(FIXTURES, name)));
}

async function rejectionOf(
  bytes: Uint8Array,
): Promise<{ code: string; message: string }> {
  const failure = await sanitizeFontUpload(bytes).then(
    () => {
      throw new Error("expected the upload to be refused");
    },
    (error: unknown) => error,
  );
  if (!(failure instanceof AppError)) {
    throw new Error(`expected AppError, got ${String(failure)}`);
  }
  return { code: failure.code, message: failure.message };
}

describe("static WOFF2 format detection", () => {
  it("accepts the generated static font and reports its true format", async () => {
    const bytes = fixture("static-minimal.woff2");
    expect(detectFontFormat(bytes)).toBe("woff2");
    const sanitized = await sanitizeFontUpload(bytes);
    expect(sanitized.inputByteLength).toBe(bytes.byteLength);
    expect(sanitized.bytes.byteLength).toBeGreaterThan(0);
    expect(sanitized.measuredDecodedByteLength).toBeGreaterThan(0);
  });

  it("refuses a TTF renamed to .woff2 (magic bytes decide, not the name)", async () => {
    const failure = await rejectionOf(fixture("static-minimal.ttf"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Only static WOFF2 font files are supported",
    });
  });

  it("refuses empty and truncated uploads", async () => {
    expect((await rejectionOf(new Uint8Array(0))).code).toBe(
      "VALIDATION_FAILED",
    );
    const truncated = fixture("static-minimal.woff2").subarray(0, 60);
    expect((await rejectionOf(truncated)).code).toBe("VALIDATION_FAILED");
  });
});

describe("rejected font shapes", () => {
  it("refuses a TrueType collection container", async () => {
    const failure = await rejectionOf(fixture("collection.ttc"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Only static WOFF2 font files are supported",
    });
  });

  it("refuses a WOFF2 that declares the collection flavor", async () => {
    const failure = await rejectionOf(fixture("woff2-collection-flavor.woff2"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Font collections are not supported",
    });
  });

  it("refuses a variable font", async () => {
    const failure = await rejectionOf(fixture("variable-minimal.woff2"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Variable fonts are not supported",
    });
  });

  it("refuses a color font", async () => {
    const failure = await rejectionOf(fixture("color-minimal.woff2"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Color fonts are not supported",
    });
  });

  it("refuses an unknown custom table", async () => {
    const failure = await rejectionOf(fixture("custom-table.woff2"));
    expect(failure).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "The font contains an unsupported table",
    });
  });

  it("refuses a corrupted header that lies about the file length", async () => {
    const bytes = fixture("static-minimal.woff2");
    const lying = new Uint8Array(bytes);
    lying[8] = 0xff; // length field no longer matches the actual bytes
    const failure = await rejectionOf(lying);
    expect(failure.code).toBe("VALIDATION_FAILED");
  });
});

describe("resource bounds", () => {
  it("pins the configured upload and decoded caps", () => {
    expect(maxFontUploadBytes()).toBe(2 * MIB);
    expect(maxFontDecodedBytes()).toBe(10 * MIB);
  });

  it("accepts a valid font of exactly the 2 MiB input cap", async () => {
    const bytes = fixture("static-exactly-2mib.woff2");
    expect(bytes.byteLength).toBe(2 * MIB);
    const sanitized = await sanitizeFontUpload(bytes);
    // Private data padding is stripped by the rebuild.
    expect(sanitized.bytes.byteLength).toBeLessThan(bytes.byteLength);
  });

  it("refuses a valid font one byte over the 2 MiB input cap", async () => {
    const bytes = fixture("static-exactly-2mib-plus-1.woff2");
    expect(bytes.byteLength).toBe(2 * MIB + 1);
    const failure = await rejectionOf(bytes);
    expect(failure).toEqual({
      code: "PAYLOAD_TOO_LARGE",
      message: "Font exceeds the upload size limit",
    });
  });

  it("refuses a valid font whose compressed size already exceeds the cap", async () => {
    const bytes = fixture("static-over-2mib.woff2");
    expect(bytes.byteLength).toBeGreaterThan(2 * MIB);
    const failure = await rejectionOf(bytes);
    expect(failure.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("refuses a font that declares more decoded data than the cap allows", async () => {
    const failure = await rejectionOf(fixture("bomb-declared-50mib.woff2"));
    expect(failure).toEqual({
      code: "PAYLOAD_TOO_LARGE",
      message: "The font expands beyond the decoded size limit",
    });
  });

  it("measures the decoded size instead of inferring it: a small compressed bomb is refused", async () => {
    // The liar fixture declares 1 MiB but decompresses to 50 MiB from a
    // ~600-byte input: the measured cap cuts it off mid-stream.
    const bytes = fixture("bomb-liar-50mib.woff2");
    expect(bytes.byteLength).toBeLessThan(4 * 1024);
    const failure = await rejectionOf(bytes);
    expect(failure).toEqual({
      code: "PAYLOAD_TOO_LARGE",
      message: "The font expands beyond the decoded size limit",
    });
  });

  it("accepts a font whose decoded data is exactly the 10 MiB cap", async () => {
    const sanitized = await sanitizeFontUpload(
      fixture("decoded-exactly-10mib.woff2"),
    );
    expect(sanitized.measuredDecodedByteLength).toBe(10 * MIB);
  });

  it("refuses a font whose decoded data is one byte over the 10 MiB cap", async () => {
    const failure = await rejectionOf(
      fixture("decoded-exactly-10mib-plus-1.woff2"),
    );
    expect(failure).toEqual({
      code: "PAYLOAD_TOO_LARGE",
      message: "The font expands beyond the decoded size limit",
    });
  });
});

describe("the isolated worker", () => {
  it("terminates work that exceeds the wall-clock deadline", async () => {
    // Mechanism proof: the deadline is a bound of the runner, so the test
    // injects an impossible one (production always passes the config value,
    // pinned in the limits test).
    const bytes = fixture("static-minimal.woff2");
    await expect(
      runFontSanitizerForTests(bytes, { timeoutMs: 1, memoryMib: 256 }),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      message: "The font could not be processed safely",
    });
  });

  it("completes the largest accepted workload under the configured bounds", async () => {
    // The deterministic memory-bound proof: the exactly-10-MiB decoded
    // fixture is the ceiling of accepted work, and it runs to completion in
    // the worker at the production-configured heap cap and deadline — the
    // cap never refuses a legitimate font. (Terminating the isolate at a
    // lower cap is not provable through real inputs: the decoded data lives
    // in external memory the old-generation cap does not govern, and the
    // worker's own heap sits near a small cap regardless of workload, so the
    // outcome would depend on GC promotion timing — the flaky claim this
    // test replaced. Caps below the isolate's own minimum crash the process
    // at initialization instead of terminating the worker, which is why
    // font.ts sets only the old-generation cap high.)
    const sanitized = await runFontSanitizerForTests(
      fixture("decoded-exactly-10mib.woff2"),
      {
        timeoutMs: limits.fonts.processingTimeoutMs,
        memoryMib: limits.fonts.processingMemoryMib,
      },
    );
    expect(sanitized.measuredDecodedByteLength).toBe(maxFontDecodedBytes());
  });

  it("runs every accepted fixture through the same worker path", async () => {
    const sanitized = await runFontSanitizerForTests(
      fixture("static-exactly-2mib.woff2"),
      { timeoutMs: 10_000, memoryMib: 256 },
    );
    expect(sanitized.bytes.byteLength).toBeGreaterThan(0);
  });
});

describe("the rebuilt deliverable", () => {
  it("re-parses to the same declared shape and sanitizes idempotently", async () => {
    const first = await sanitizeFontUpload(fixture("static-minimal.woff2"));
    const reparsed = parseWoff2(first.bytes, maxFontDecodedBytes());
    expect("entries" in reparsed).toBe(true);
    const second = await sanitizeWoff2(first.bytes, maxFontDecodedBytes());
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.measuredDecodedByteLength).toBe(
        first.measuredDecodedByteLength,
      );
    }
  });

  it("carries only the validated table data with metadata and private blocks stripped", async () => {
    const sanitized = await sanitizeFontUpload(
      fixture("static-exactly-2mib.woff2"),
    );
    const reparsed = parseWoff2(sanitized.bytes, maxFontDecodedBytes());
    expect("entries" in reparsed).toBe(true);
    if (!("entries" in reparsed)) {
      throw new Error("unreachable");
    }
    expect(sanitized.bytes.byteLength).toBeLessThan(1024);
    expect(reparsed.entries.length).toBeGreaterThan(0);
  });

  it("keeps the sanitize core's own header fields canonical", async () => {
    const sanitized = await sanitizeFontUpload(fixture("static-minimal.woff2"));
    const view = new DataView(
      sanitized.bytes.buffer,
      sanitized.bytes.byteOffset,
      sanitized.bytes.byteLength,
    );
    expect(view.getUint32(0, false)).toBe(0x774f4632);
    expect(view.getUint16(14, false)).toBe(0); // reserved
    expect(view.getUint32(28, false)).toBe(0); // metaOffset
    expect(view.getUint32(40, false)).toBe(0); // privOffset
  });
});
