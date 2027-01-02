import { parentPort } from "node:worker_threads";
import * as zlib from "node:zlib";

/**
 * The T08.03 font sanitizer core. This module also runs as an isolated worker
 * (spawned from `font.ts` with a capped heap and a wall-clock deadline), so a
 * malformed font can crash neither the API process nor its budget. It is
 * deliberately self-contained: every bound arrives as a parameter and the
 * only imports are Node builtins, so the main thread and the worker execute
 * byte-for-byte the same logic.
 */

export type FontSanitizeFailureCode =
  | "not-woff2"
  | "collection"
  | "variable"
  | "color"
  | "unknown-table"
  | "malformed"
  | "declared-too-large"
  | "decoded-too-large";

export type FontSanitizeResult =
  | {
      readonly ok: true;
      readonly bytes: Uint8Array;
      readonly measuredDecodedByteLength: number;
    }
  | { readonly ok: false; readonly reason: FontSanitizeFailureCode };

const WOFF2_HEADER_BYTES = 48;
const WOFF2_SIGNATURE = 0x774f4632; // 'wOF2'
const SFNT_TRUETYPE = 0x00010000;
const SFNT_TRUE = 0x74727565; // 'true'
const SFNT_CFF = 0x4f54544f; // 'OTTO'
const SFNT_COLLECTION = 0x74746366; // 'ttcf'
const UINT32_MAX = 0xffff_ffff;
/** sfnt tables and the reconstructed header are padded to four-byte alignment. */
const SFNT_ALIGNMENT_BYTES = 4;
const SFNT_ALIGNMENT_MASK = SFNT_ALIGNMENT_BYTES - 1;

const HEADER = {
  flavor: 4,
  length: 8,
  numTables: 12,
  reserved: 14,
  totalSfntSize: 16,
  totalCompressedSize: 20,
  majorVersion: 24,
  minorVersion: 26,
  metaOffset: 28,
  metaLength: 32,
  metaOrigLength: 36,
  privOffset: 40,
  privLength: 44,
} as const;

/**
 * The spec's known table tags in index order. A table outside this list, an
 * unknown transformation version or a duplicate tag is refused: the
 * sanitizer verifies structure, not foundry intent.
 */
const KNOWN_TABLE_TAGS = [
  "cmap",
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cvt ",
  "fpgm",
  "glyf",
  "loca",
  "prep",
  "CFF ",
  "VORG",
  "EBDT",
  "EBLC",
  "gasp",
  "hdmx",
  "LTSH",
  "PCLT",
  "VDMX",
  "vhea",
  "vmtx",
  "BASE",
  "GDEF",
  "GPOS",
  "GSUB",
  "EBSC",
  "JSTF",
  "MATH",
  "CBDT",
  "CBLC",
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "acnt",
  "avar",
  "bdat",
  "bloc",
  "bsln",
  "cvar",
  "fdsc",
  "feat",
  "fmtx",
  "fvar",
  "gvar",
  "hsty",
  "just",
  "lcar",
  "mort",
  "morx",
  "opbd",
  "prop",
  "trak",
  "Zapf",
  "Silf",
  "Glat",
  "Gloc",
  "Feat",
  "Sill",
] as const;

/** Variable-font tables: an upload declaring font variations is refused. */
const VARIABLE_TABLE_TAGS = new Set(["fvar", "avar", "gvar", "cvar"]);
/** Color-font and bitmap tables, plus the encoder-removed DSIG. */
const COLOR_TABLE_TAGS = new Set([
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "CBDT",
  "CBLC",
  "EBDT",
  "EBLC",
  "bdat",
  "bloc",
  "DSIG",
]);
/** The static-font tables every accepted upload must carry. */
const REQUIRED_TABLE_TAGS = new Set([
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cmap",
]);

const BYTE_1 = 1;
const BYTE_2 = 2;
const BYTE_3 = 3;
const BYTE_SHIFT_8 = 8;
const BYTE_SHIFT_16 = 16;
const BYTE_SHIFT_24 = 24;

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << BYTE_SHIFT_24) |
      ((bytes[offset + BYTE_1] ?? 0) << BYTE_SHIFT_16) |
      ((bytes[offset + BYTE_2] ?? 0) << BYTE_SHIFT_8) |
      (bytes[offset + BYTE_3] ?? 0)) >>>
    0
  );
}

function readUint16Be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << BYTE_SHIFT_8) | (bytes[offset + BYTE_1] ?? 0);
}

/** A UIntBase128 value is at most five bytes (2^32-1 in base 128). */
const BASE128_MAX_BYTES = 5;
const BASE128_RADIX = 128;
const BASE128_CONTINUATION = 0x80;
const BASE128_VALUE_MASK = 0x7f;

/** UIntBase128 with the spec's shortest-form and five-byte limits enforced. */
function readBase128(
  bytes: Uint8Array,
  offset: number,
): { readonly value: number; readonly next: number } | undefined {
  let value = 0;
  let position = offset;
  let count = 0;
  while (position < bytes.length) {
    const byte = bytes[position];
    if (byte === undefined || count === BASE128_MAX_BYTES) {
      return undefined;
    }
    if (byte === BASE128_CONTINUATION && count === 0) {
      return undefined; // non-shortest encodings are refused
    }
    value = value * BASE128_RADIX + (byte & BASE128_VALUE_MASK);
    position += 1;
    count += 1;
    if (value > UINT32_MAX) {
      return undefined;
    }
    if ((byte & BASE128_CONTINUATION) === 0) {
      return { value, next: position };
    }
  }
  return undefined;
}

function writeBase128(value: number): number[] {
  const out: number[] = [value % BASE128_RADIX];
  let rest = Math.floor(value / BASE128_RADIX);
  while (rest > 0) {
    out.push((rest % BASE128_RADIX) | BASE128_CONTINUATION);
    rest = Math.floor(rest / BASE128_RADIX);
  }
  return out.toReversed();
}

interface DirectoryEntry {
  readonly tag: string;
  readonly flags: number;
  readonly origLength: number;
  readonly transformLength: number | null;
}

interface ParsedWoff2 {
  readonly flavor: number;
  readonly numTables: number;
  readonly totalSfntSize: number;
  readonly totalCompressedSize: number;
  readonly compressedStart: number;
  readonly entries: readonly DirectoryEntry[];
}

type ParseFailure = { readonly reason: FontSanitizeFailureCode };
type ParsedOrFailure = ParsedWoff2 | ParseFailure;

function isFailure(value: object | ParseFailure): value is ParseFailure {
  return "reason" in value;
}

const TRANSFORM_VERSION_MASK = 0x03;
const GLYF_NULL_TRANSFORM_VERSION = 3;
const HMTX_TRANSFORM_VERSION = 1;
/** The reconstructed sfnt header size and per-table directory entry size. */
const SFNT_HEADER_BYTES = 12;
const SFNT_DIRECTORY_ENTRY_BYTES = 16;
/** Bits 0-5 of a directory entry's flags hold the known-table tag index. */
const TAG_INDEX_MASK = 0x3f;
/** Bits 6-7 of a directory entry's flags hold the transformation version. */
const TRANSFORM_VERSION_SHIFT = 6;
/** Tag index 63 means a four-byte arbitrary tag follows — refused here. */
const CUSTOM_TAG_INDEX = 63;

/**
 * Reads one entry's transformLength when the table was transformed:
 * glyf/loca use version 3 as the null transform, hmtx uses version 1 for its
 * clause-5.4 transform, and every other table must stay at the null version 0.
 */
function parseTransformLength(
  bytes: Uint8Array,
  offset: number,
  tag: string,
  flags: number,
): { readonly length: number | null; readonly next: number } | undefined {
  const version = (flags >> TRANSFORM_VERSION_SHIFT) & TRANSFORM_VERSION_MASK;
  if (tag === "glyf" || tag === "loca") {
    if (version === GLYF_NULL_TRANSFORM_VERSION) {
      return { length: null, next: offset };
    }
    const read = readBase128(bytes, offset);
    if (read === undefined || (tag === "loca" && read.value !== 0)) {
      return undefined;
    }
    return { length: read.value, next: read.next };
  }
  if (tag === "hmtx") {
    if (version === HMTX_TRANSFORM_VERSION) {
      const read = readBase128(bytes, offset);
      if (read === undefined) {
        return undefined;
      }
      return { length: read.value, next: read.next };
    }
    if (version !== 0) {
      return undefined;
    }
    return { length: null, next: offset };
  }
  return version === 0 ? { length: null, next: offset } : undefined;
}

/** The parsed header plus its table directory, with every bound enforced. */
interface Woff2HeaderShape {
  readonly flavor: number;
  readonly numTables: number;
  readonly totalSfntSize: number;
  readonly totalCompressedSize: number;
  readonly metaOffset: number;
  readonly metaLength: number;
  readonly privOffset: number;
  readonly privLength: number;
}

/** The 48-byte header: signature, flavor, self-consistent length and bounds. */
function parseWoff2Header(bytes: Uint8Array): Woff2HeaderShape | ParseFailure {
  if (bytes.length < WOFF2_HEADER_BYTES) {
    return { reason: "not-woff2" };
  }
  if (readUint32Be(bytes, 0) !== WOFF2_SIGNATURE) {
    return { reason: "not-woff2" };
  }
  const flavor = readUint32Be(bytes, HEADER.flavor);
  if (flavor === SFNT_COLLECTION) {
    return { reason: "collection" };
  }
  if (flavor !== SFNT_TRUETYPE && flavor !== SFNT_TRUE && flavor !== SFNT_CFF) {
    return { reason: "malformed" };
  }
  if (readUint32Be(bytes, HEADER.length) !== bytes.length) {
    return { reason: "malformed" };
  }
  if (readUint16Be(bytes, HEADER.reserved) !== 0) {
    return { reason: "malformed" };
  }
  const numTables = readUint16Be(bytes, HEADER.numTables);
  if (numTables === 0) {
    return { reason: "malformed" };
  }
  const totalSfntSize = readUint32Be(bytes, HEADER.totalSfntSize);
  // The decoded-data cap applies to the decompressed stream the sanitizer
  // materializes (declared below, measured in decompressMeasured);
  // totalSfntSize is a derived reconstruction that is never built, so it is
  // only checked for consistency with the directory after parsing it.
  if (totalSfntSize <= 0) {
    return { reason: "malformed" };
  }
  const totalCompressedSize = readUint32Be(bytes, HEADER.totalCompressedSize);
  if (totalCompressedSize === 0) {
    return { reason: "malformed" };
  }
  const metaOffset = readUint32Be(bytes, HEADER.metaOffset);
  const metaLength = readUint32Be(bytes, HEADER.metaLength);
  const privOffset = readUint32Be(bytes, HEADER.privOffset);
  const privLength = readUint32Be(bytes, HEADER.privLength);
  if ((metaLength === 0) !== (metaOffset === 0)) {
    return { reason: "malformed" };
  }
  if ((privLength === 0) !== (privOffset === 0)) {
    return { reason: "malformed" };
  }
  return {
    flavor,
    numTables,
    totalSfntSize,
    totalCompressedSize,
    metaOffset,
    metaLength,
    privOffset,
    privLength,
  };
}

interface DirectoryShape {
  readonly entries: readonly DirectoryEntry[];
  readonly compressedStart: number;
  readonly streamLength: number;
  readonly sfntSize: number;
}

/** The table policy for one tag: banned families map to their refusal. */
function tablePolicyFailure(tag: string): FontSanitizeFailureCode | undefined {
  if (VARIABLE_TABLE_TAGS.has(tag)) {
    return "variable";
  }
  if (COLOR_TABLE_TAGS.has(tag)) {
    return "color";
  }
  return undefined;
}

/** Reads every table directory entry with the tag policy applied. */
function parseDirectoryEntries(
  bytes: Uint8Array,
  numTables: number,
): DirectoryShape | ParseFailure {
  const entries: DirectoryEntry[] = [];
  const seen = new Set<string>();
  let offset = WOFF2_HEADER_BYTES;
  let streamLength = 0;
  let sfntSize = SFNT_HEADER_BYTES + SFNT_DIRECTORY_ENTRY_BYTES * numTables;
  for (let index = 0; index < numTables; index += 1) {
    const entry = parseDirectoryEntry(bytes, offset);
    if (entry === undefined) {
      return { reason: "malformed" };
    }
    if ("refusal" in entry) {
      return { reason: entry.refusal };
    }
    offset = entry.next;
    const policyFailure = tablePolicyFailure(entry.entry.tag);
    if (policyFailure !== undefined) {
      return { reason: policyFailure };
    }
    if (seen.has(entry.entry.tag)) {
      return { reason: "malformed" };
    }
    seen.add(entry.entry.tag);
    entries.push(entry.entry);
    streamLength += entry.entry.transformLength ?? entry.entry.origLength;
    sfntSize += align4(entry.entry.origLength);
  }
  return { entries, compressedStart: offset, streamLength, sfntSize };
}

function align4(value: number): number {
  return (
    value +
    ((SFNT_ALIGNMENT_BYTES - (value & SFNT_ALIGNMENT_MASK)) &
      SFNT_ALIGNMENT_MASK)
  );
}

function parseDirectoryEntry(
  bytes: Uint8Array,
  offset: number,
):
  | { readonly entry: DirectoryEntry; readonly next: number }
  | { readonly refusal: FontSanitizeFailureCode }
  | undefined {
  const flags = bytes[offset];
  if (flags === undefined) {
    return undefined;
  }
  const tagIndex = flags & TAG_INDEX_MASK;
  if (tagIndex === CUSTOM_TAG_INDEX) {
    // The sanitizer's strict policy: no arbitrary tables.
    return { refusal: "unknown-table" };
  }
  const tag = KNOWN_TABLE_TAGS[tagIndex];
  if (tag === undefined) {
    return undefined;
  }
  const orig = readBase128(bytes, offset + BYTE_1);
  if (orig === undefined) {
    return undefined;
  }
  const transform = parseTransformLength(bytes, orig.next, tag, flags);
  if (transform === undefined) {
    return undefined;
  }
  return {
    entry: {
      tag,
      flags,
      origLength: orig.value,
      transformLength: transform.length,
    },
    next: transform.next,
  };
}

/** No extraneous data: blocks follow each other and stay inside the file. */
function validateBlockLayout(
  bytes: Uint8Array,
  header: Woff2HeaderShape,
  compressedEnd: number,
): FontSanitizeFailureCode | undefined {
  let expectedNext = compressedEnd;
  if (header.metaLength > 0) {
    if (
      header.metaOffset !== expectedNext ||
      header.metaOffset + header.metaLength > bytes.length
    ) {
      return "malformed";
    }
    expectedNext = header.metaOffset + header.metaLength;
  }
  if (header.privLength > 0) {
    if (
      header.privOffset !== expectedNext ||
      header.privOffset + header.privLength > bytes.length
    ) {
      return "malformed";
    }
    expectedNext = header.privOffset + header.privLength;
  }
  return expectedNext === bytes.length ? undefined : "malformed";
}

/** The static-font table set every accepted upload must carry. */
function validateTableSet(
  entries: readonly DirectoryEntry[],
  flavor: number,
): FontSanitizeFailureCode | undefined {
  const tags = new Set(entries.map((entry) => entry.tag));
  for (const tag of REQUIRED_TABLE_TAGS) {
    if (!tags.has(tag)) {
      return "malformed";
    }
  }
  if (flavor === SFNT_CFF) {
    return tags.has("CFF ") ? undefined : "malformed";
  }
  if (!tags.has("glyf") || !tags.has("loca")) {
    return "malformed";
  }
  // The spec's decoder rule: loca follows glyf (the reference encoder sorts
  // the directory alphabetically, where loca naturally lands after glyf).
  const glyfIndex = entries.findIndex((entry) => entry.tag === "glyf");
  const locaIndex = entries.findIndex((entry) => entry.tag === "loca");
  return glyfIndex < 0 || locaIndex < 0 || glyfIndex >= locaIndex
    ? "malformed"
    : undefined;
}

/** The parsed header plus its table directory, with every bound enforced. */
export function parseWoff2(
  bytes: Uint8Array,
  decodedMaxBytes: number,
): ParsedOrFailure {
  const header = parseWoff2Header(bytes);
  if (isFailure(header)) {
    return header;
  }
  const directory = parseDirectoryEntries(bytes, header.numTables);
  if (isFailure(directory)) {
    return directory;
  }
  if (directory.sfntSize !== header.totalSfntSize) {
    return { reason: "malformed" };
  }
  if (directory.streamLength > decodedMaxBytes) {
    return { reason: "declared-too-large" };
  }
  const compressedEnd = directory.compressedStart + header.totalCompressedSize;
  if (compressedEnd > bytes.length) {
    return { reason: "malformed" };
  }
  const layoutFailure = validateBlockLayout(bytes, header, compressedEnd);
  if (layoutFailure !== undefined) {
    return { reason: layoutFailure };
  }
  const tableFailure = validateTableSet(directory.entries, header.flavor);
  if (tableFailure !== undefined) {
    return { reason: tableFailure };
  }
  return {
    flavor: header.flavor,
    numTables: header.numTables,
    totalSfntSize: header.totalSfntSize,
    totalCompressedSize: header.totalCompressedSize,
    compressedStart: directory.compressedStart,
    entries: directory.entries,
  };
}

/**
 * Streaming brotli decompression that measures the decoded bytes and stops
 * the moment they exceed the cap, so a bomb never materializes.
 */
async function decompressMeasured(
  bytes: Uint8Array,
  start: number,
  end: number,
  maxOutputBytes: number,
): Promise<
  { readonly measured: number; readonly data: Uint8Array } | undefined
> {
  return new Promise((resolve) => {
    const stream = zlib.createBrotliDecompress();
    const chunks: Buffer[] = [];
    let measured = 0;
    let settled = false;
    const finish = (
      value:
        { readonly measured: number; readonly data: Uint8Array } | undefined,
    ): void => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    stream.on("data", (chunk: Buffer) => {
      measured += chunk.length;
      if (measured > maxOutputBytes) {
        chunks.length = 0;
        stream.destroy();
        finish(undefined);
        return;
      }
      chunks.push(chunk);
    });
    stream.on("error", () => {
      chunks.length = 0;
      finish(undefined);
    });
    stream.on("end", () => {
      const joined = new Uint8Array(measured);
      let position = 0;
      for (const chunk of chunks) {
        joined.set(chunk, position);
        position += chunk.length;
      }
      finish({ measured, data: joined });
    });
    stream.end(bytes.subarray(start, end));
  });
}

/**
 * Re-serializes the container: the validated table directory plus the
 * server's own brotli stream, with normalized version fields and metadata
 * and private blocks stripped. The rebuilt WOFF2 is a function of the
 * validated table data and the server's compressor — the original bytes are
 * never stored or delivered.
 */
function rebuildWoff2Container(
  parsed: ParsedWoff2,
  compressed: Uint8Array,
): Uint8Array {
  const directory: number[] = [];
  for (const entry of parsed.entries) {
    directory.push(entry.flags);
    directory.push(...writeBase128(entry.origLength));
    if (entry.transformLength !== null) {
      directory.push(...writeBase128(entry.transformLength));
    }
  }
  const rebuilt = new Uint8Array(
    WOFF2_HEADER_BYTES + directory.length + compressed.length,
  );
  const view = new DataView(rebuilt.buffer);
  view.setUint32(0, WOFF2_SIGNATURE, false);
  view.setUint32(HEADER.flavor, parsed.flavor, false);
  view.setUint16(HEADER.numTables, parsed.numTables, false);
  view.setUint16(HEADER.reserved, 0, false);
  view.setUint32(HEADER.totalSfntSize, parsed.totalSfntSize, false);
  view.setUint32(HEADER.totalCompressedSize, compressed.length, false);
  view.setUint16(HEADER.majorVersion, 1, false);
  view.setUint16(HEADER.minorVersion, 0, false);
  view.setUint32(HEADER.length, rebuilt.length, false);
  for (let index = 0; index < directory.length; index += 1) {
    rebuilt[WOFF2_HEADER_BYTES + index] = directory[index] ?? 0;
  }
  rebuilt.set(compressed, WOFF2_HEADER_BYTES + directory.length);
  return rebuilt;
}

/**
 * The core sanitizer: parse, validate, decompress with measurement, then
 * rebuild the container from the validated data and self-check the result.
 */
export async function sanitizeWoff2(
  bytes: Uint8Array,
  decodedMaxBytes: number,
): Promise<FontSanitizeResult> {
  const parsed = parseWoff2(bytes, decodedMaxBytes);
  if (isFailure(parsed)) {
    return { ok: false, reason: parsed.reason };
  }
  const declaredLength = parsed.entries.reduce(
    (total, entry) => total + (entry.transformLength ?? entry.origLength),
    0,
  );
  const decompressed = await decompressMeasured(
    bytes,
    parsed.compressedStart,
    parsed.compressedStart + parsed.totalCompressedSize,
    decodedMaxBytes,
  );
  if (decompressed === undefined) {
    return { ok: false, reason: "decoded-too-large" };
  }
  if (decompressed.measured !== declaredLength) {
    // The font lied about its decoded size: never a delivery candidate.
    return { ok: false, reason: "decoded-too-large" };
  }
  const compressed = zlib.brotliCompressSync(decompressed.data, {
    params: {
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT,
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
    },
  });
  const rebuilt = rebuildWoff2Container(parsed, compressed);
  // Self-check: the rebuilt container parses back with the same shape.
  const reparsed = parseWoff2(rebuilt, decodedMaxBytes);
  if (isFailure(reparsed)) {
    return { ok: false, reason: "malformed" };
  }
  return {
    ok: true,
    bytes: rebuilt,
    measuredDecodedByteLength: decompressed.measured,
  };
}

if (parentPort !== null) {
  const port = parentPort;
  parentPort.on(
    "message",
    (payload: {
      readonly bytes: Uint8Array;
      readonly decodedMaxBytes: number;
    }) => {
      void (async () => {
        let result: FontSanitizeResult;
        try {
          result = await sanitizeWoff2(payload.bytes, payload.decodedMaxBytes);
        } catch {
          result = { ok: false, reason: "malformed" };
        }
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- worker_threads postMessage, not the DOM API
        port.postMessage(result);
      })();
    },
  );
}
