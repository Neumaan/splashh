import { limits } from "@saas/config/limits";
import type { Page, Route } from "@playwright/test";

import { MEDIA_FIXTURES } from "./media-fixtures";
import { buildRpcPayload, type TestSession } from "./web-harness";

/**
 * Stateful browser-side media API intercepts for Playwright flows (T06.11,
 * D228/D234/D238/D239/D240). The real API behaviour is covered by API unit
 * and Postgres suites; these intercepts let the built web bundle exercise
 * owner upload, status presentation, search/filter/pagination, holds, holds
 * release, replacement and typed deletion against real fixture bytes.
 */

type MediaAssetKind = "image" | "avatar" | "font";
type MediaAssetStatus = "processing" | "ready" | "failed";
type MediaReferenceKind = "draft" | "live";
type MediaHoldScopeKind = "working_copy" | "page";

interface MediaAssetUsage {
  readonly draftCount: number;
  readonly liveCount: number;
  readonly holdCount: number;
}

interface MediaAsset {
  readonly id: string;
  readonly filename: string;
  readonly kind: MediaAssetKind;
  readonly status: MediaAssetStatus;
  readonly contentType: string | null;
  readonly byteLength: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly sanitizedByteLength: number | null;
  readonly failureReason: string | null;
  readonly suggestedAlt: string;
  readonly createdAt: string;
  readonly readyAt: string | null;
  readonly usage: MediaAssetUsage;
}

interface MediaPlacementUsage {
  readonly pageId: string;
  readonly blockId: string;
  readonly kind: MediaReferenceKind;
}

interface MediaVariant {
  readonly width: number;
  readonly height: number;
  readonly byteLength: number;
  readonly format: "webp";
}

interface MediaHold {
  readonly id: string;
  readonly assetId: string;
  readonly scopeKind: MediaHoldScopeKind;
  readonly scopeId: string;
  readonly acquiredAt: string;
}

interface MediaAssetDetail extends MediaAsset {
  readonly placements: readonly MediaPlacementUsage[];
  readonly holds: readonly MediaHold[];
  readonly variants: readonly MediaVariant[];
}

interface MediaUsage {
  readonly usedBytes: number;
  readonly budgetBytes: number;
  readonly assetCount: number;
  readonly assetCeiling: number;
}

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
const RPC_PREFIX = "/api/rpc";
const MEDIA_RPC_PREFIX = "/api/rpc/media/";
const UPLOAD_PREFIX = "/api/media-upload/";
const PREVIEW_PREFIX = "/api/media-preview/";
const OWNER_ID = "01945000-0000-7000-8000-000000000001";
const UUID_PREFIX = "01950000-0000-7000-8000-";
const UUID_PADDING = 12;
const FIRST_GENERATED_ID = 1000;
const CREATED_AT = "2026-12-10T10:00:00.000Z";
const READY_AT = "2026-12-10T10:00:05.000Z";
const EXPIRES_AT = "2026-12-10T10:05:00.000Z";
const DEFAULT_BYTE_LENGTH = 203;
const DEFAULT_WIDTH = 64;
const DEFAULT_HEIGHT = 48;
const STILL_WEBP_WIDTH = 64;
const STILL_WEBP_HEIGHT = 48;
const MIN_JPEG_BYTES = 20;
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;
const PNG_HEADER_LENGTH = 24;
const PNG_SIGNATURE_BASE64 = "iVBORw0KGgo=";
const PNG_SIGNATURE_BYTES = Buffer.from(PNG_SIGNATURE_BASE64, "base64");
const JPEG_SOF0 = 0xc0;
const JPEG_SOF2 = 0xc2;
const JPEG_MARKER = 0xff;
const JPEG_SOI_MARKER = 0xd8;
const JPEG_EOI_MARKER = 0xd9;
const JPEG_SOF_HEIGHT_OFFSET = 5;
const JPEG_SOF_WIDTH_OFFSET = 7;
const WEBP_CHUNK_OFFSET = 8;
const MAGIC_LENGTH = 4;
const HEADER_PEEK_LENGTH = 12;
const VARIANT_SIZE_DIVISOR = 2;
const MAX_IMAGE_DIMENSION = limits.media.maxDimension;
const MIB = limits.budgets.kibBytes * limits.budgets.kibBytes;
const ALLOWED_IMAGE_TYPES = new Set(
  limits.media.allowedFormats.map((format) => `image/${format}`),
);

export interface PendingMediaUpload {
  readonly assetId: string;
  readonly filename: string;
  readonly contentType: string;
  readonly byteLength: number;
  bytes?: Uint8Array;
}

export interface StoredMediaAsset {
  asset: MediaAsset;
  placements: MediaPlacementUsage[];
  holds: MediaHold[];
  variants: MediaVariant[];
  bytes?: Uint8Array;
}

export interface RecordedMediaRequest {
  readonly path: string;
  readonly body: Record<string, unknown>;
}

export interface MediaHarnessState {
  readonly assets: Map<string, StoredMediaAsset>;
  readonly uploads: Map<string, PendingMediaUpload>;
  readonly requests: RecordedMediaRequest[];
  nextId: number;
  uploadPutCount: number;
}

export interface SeedMediaAssetInput extends Partial<MediaAsset> {
  readonly placements?: readonly MediaPlacementUsage[];
  readonly holds?: readonly MediaHold[];
  readonly variants?: readonly MediaVariant[];
}

type SniffedImage =
  | {
      readonly ok: true;
      readonly contentType: string;
      readonly width: number;
      readonly height: number;
    }
  | { readonly ok: false };

type JsonResult =
  | { readonly ok: true; readonly payload: unknown }
  | { readonly ok: false; readonly status: number; readonly code: string };

function zeroUsage(): MediaAssetUsage {
  return { draftCount: 0, liveCount: 0, holdCount: 0 };
}

function nextUuid(state: MediaHarnessState): string {
  const suffix = String(state.nextId).padStart(UUID_PADDING, "0");
  state.nextId += 1;
  return `${UUID_PREFIX}${suffix}`;
}

export function createMediaHarnessState(): MediaHarnessState {
  return {
    assets: new Map(),
    uploads: new Map(),
    requests: [],
    nextId: FIRST_GENERATED_ID,
    uploadPutCount: 0,
  };
}

function assetUsage(stored: StoredMediaAsset): MediaAssetUsage {
  const draftCount = stored.placements.filter((p) => p.kind === "draft").length;
  const liveCount = stored.placements.filter((p) => p.kind === "live").length;
  return { draftCount, liveCount, holdCount: stored.holds.length };
}

function toMediaAsset(stored: StoredMediaAsset): MediaAsset {
  return { ...stored.asset, usage: assetUsage(stored) };
}

function toMediaDetail(stored: StoredMediaAsset): MediaAssetDetail {
  return {
    ...toMediaAsset(stored),
    placements: stored.placements.map((p) => ({ ...p })),
    holds: stored.holds.map((h) => ({ ...h })),
    variants: stored.variants.map((v) => ({ ...v })),
  };
}

function harnessUsage(state: MediaHarnessState): MediaUsage {
  let usedBytes = 0;
  for (const stored of state.assets.values()) {
    usedBytes += stored.asset.byteLength;
    for (const variant of stored.variants) {
      usedBytes += variant.byteLength;
    }
  }
  return {
    usedBytes,
    budgetBytes: limits.media.storageBudgetMib * MIB,
    assetCount: state.assets.size,
    assetCeiling: limits.media.assetCeiling,
  };
}

function withDefault<T>(value: T | undefined, fallback: T): T {
  return value === undefined ? fallback : value;
}

export function seedMediaAsset(
  state: MediaHarnessState,
  input: SeedMediaAssetInput,
): StoredMediaAsset {
  const status: MediaAssetStatus = withDefault(input.status, "ready");
  const asset: MediaAsset = {
    id: input.id ?? nextUuid(state),
    filename: withDefault(input.filename, "image.png"),
    kind: withDefault(input.kind, "image"),
    status,
    contentType: withDefault(input.contentType, "image/png"),
    byteLength: withDefault(input.byteLength, DEFAULT_BYTE_LENGTH),
    width: withDefault(input.width, DEFAULT_WIDTH),
    height: withDefault(input.height, DEFAULT_HEIGHT),
    sanitizedByteLength:
      input.kind === "font" ? (input.sanitizedByteLength ?? null) : null,
    failureReason: withDefault(input.failureReason, null),
    suggestedAlt: withDefault(input.suggestedAlt, "image"),
    createdAt: withDefault(input.createdAt, CREATED_AT),
    readyAt: withDefault(input.readyAt, status === "ready" ? READY_AT : null),
    usage: zeroUsage(),
  };
  const stored: StoredMediaAsset = {
    asset,
    placements: [...(input.placements ?? [])],
    holds: [...(input.holds ?? [])],
    variants: [...(input.variants ?? [])],
  };
  state.assets.set(asset.id, stored);
  return stored;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value));
}

function stringField(
  body: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = body[key];
  return typeof value === "string" ? value : undefined;
}

function rpcBody(route: Route): Record<string, unknown> {
  try {
    const parsed: unknown = route.request().postDataJSON();
    const record = asRecord(parsed);
    if ("json" in record) {
      return asRecord(record["json"]);
    }
    return record;
  } catch {
    return {};
  }
}

function corsHeaders(webOrigin: string): Record<string, string> {
  return {
    "access-control-allow-origin": webOrigin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type, cf-turnstile-response",
    "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
  };
}

async function fulfillJson(
  route: Route,
  webOrigin: string,
  status: number,
  payload: unknown,
): Promise<void> {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: corsHeaders(webOrigin),
    body: JSON.stringify({ json: payload }),
  });
}

async function fulfillError(
  route: Route,
  webOrigin: string,
  status: number,
  code: string,
): Promise<void> {
  await fulfillJson(route, webOrigin, status, {
    defined: true,
    code,
    status,
    message: code,
    data: { error: { code, message: code, requestId: "req_media_e2e" } },
  });
}

function bufferIncludes(bytes: Uint8Array, needle: string): boolean {
  return Buffer.from(bytes).includes(needle);
}

function isPng(bytes: Uint8Array): boolean {
  const data = Buffer.from(bytes);
  if (data.length < PNG_HEADER_LENGTH) {
    return false;
  }
  return data
    .subarray(0, PNG_SIGNATURE_BYTES.length)
    .equals(PNG_SIGNATURE_BYTES);
}

function jpegDimensions(
  bytes: Uint8Array,
): { readonly width: number; readonly height: number } | null {
  const data = Buffer.from(bytes);
  for (let index = 0; index < data.length - MIN_JPEG_BYTES; index += 1) {
    if (data[index] !== JPEG_MARKER) {
      continue;
    }
    const marker = data[index + 1];
    if (marker !== JPEG_SOF0 && marker !== JPEG_SOF2) {
      continue;
    }
    const height = data.readUInt16BE(index + JPEG_SOF_HEIGHT_OFFSET);
    const width = data.readUInt16BE(index + JPEG_SOF_WIDTH_OFFSET);
    if (width > 0 && height > 0) {
      return { width, height };
    }
  }
  return null;
}

function isJpeg(bytes: Uint8Array): boolean {
  const data = Buffer.from(bytes);
  if (
    data.length < MIN_JPEG_BYTES ||
    data[0] !== JPEG_MARKER ||
    data[1] !== JPEG_SOI_MARKER ||
    data[2] !== JPEG_MARKER
  ) {
    return false;
  }
  const last = data.length - 1;
  return data[last] === JPEG_EOI_MARKER && data[last - 1] === JPEG_MARKER;
}

function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < HEADER_PEEK_LENGTH) {
    return false;
  }
  const head = Buffer.from(bytes)
    .subarray(0, HEADER_PEEK_LENGTH)
    .toString("latin1");
  return (
    head.slice(0, MAGIC_LENGTH) === "RIFF" &&
    head.slice(WEBP_CHUNK_OFFSET, WEBP_CHUNK_OFFSET + MAGIC_LENGTH) === "WEBP"
  );
}

function isAvif(bytes: Uint8Array): boolean {
  if (bytes.length < HEADER_PEEK_LENGTH) {
    return false;
  }
  const head = Buffer.from(bytes)
    .subarray(0, HEADER_PEEK_LENGTH)
    .toString("latin1");
  const brand = head.slice(WEBP_CHUNK_OFFSET);
  return (
    head.slice(MAGIC_LENGTH, WEBP_CHUNK_OFFSET) === "ftyp" &&
    (brand.includes("avif") || brand.includes("avis"))
  );
}

function insideDimensionLimit(width: number, height: number): boolean {
  return (
    width > 0 &&
    height > 0 &&
    width <= MAX_IMAGE_DIMENSION &&
    height <= MAX_IMAGE_DIMENSION &&
    width * height <= limits.media.maxPixels
  );
}

function sniffPng(bytes: Uint8Array): SniffedImage {
  if (!isPng(bytes) || bufferIncludes(bytes, "acTL")) {
    return { ok: false };
  }
  const data = Buffer.from(bytes);
  const width = data.readUInt32BE(PNG_WIDTH_OFFSET);
  const height = data.readUInt32BE(PNG_HEIGHT_OFFSET);
  if (!insideDimensionLimit(width, height)) {
    return { ok: false };
  }
  return { ok: true, contentType: "image/png", width, height };
}

function sniffJpeg(bytes: Uint8Array): SniffedImage {
  if (!isJpeg(bytes)) {
    return { ok: false };
  }
  const dimensions = jpegDimensions(bytes);
  if (
    dimensions === null ||
    !insideDimensionLimit(dimensions.width, dimensions.height)
  ) {
    return { ok: false };
  }
  return { ok: true, contentType: "image/jpeg", ...dimensions };
}

function sniffImageBytes(bytes: Uint8Array): SniffedImage {
  if (isPng(bytes)) {
    return sniffPng(bytes);
  }
  if (isJpeg(bytes)) {
    return sniffJpeg(bytes);
  }
  if (isWebp(bytes)) {
    if (bufferIncludes(bytes, "ANIM") || bufferIncludes(bytes, "ANMF")) {
      return { ok: false };
    }
    return {
      ok: true,
      contentType: "image/webp",
      width: STILL_WEBP_WIDTH,
      height: STILL_WEBP_HEIGHT,
    };
  }
  if (isAvif(bytes)) {
    if (bufferIncludes(bytes, "avis")) {
      return { ok: false };
    }
    return {
      ok: true,
      contentType: "image/avif",
      width: STILL_WEBP_WIDTH,
      height: STILL_WEBP_HEIGHT,
    };
  }
  return { ok: false };
}

function suggestAlt(filename: string): string {
  return filename
    .replace(/\.[^.]+$/u, "")
    .replace(/[-_]+/gu, " ")
    .trim()
    .slice(0, limits.content.imageAlt);
}

/**
 * The font confirmation path (T08.03): actual-format validation on the
 * uploaded bytes (magic text, never the extension) and the sanitized WOFF2
 * becomes the asset's only retained deliverable.
 */
function confirmSanitizedFont(
  stored: StoredMediaAsset,
  pending: PendingMediaUpload | undefined,
): boolean {
  const bytes = pending?.bytes;
  if (
    pending === undefined ||
    bytes === undefined ||
    bytes.byteLength !== pending.byteLength ||
    !isWoff2(bytes)
  ) {
    markConfirmationFailed(stored);
    return false;
  }
  stored.asset = {
    ...stored.asset,
    status: "ready",
    byteLength: bytes.byteLength,
    width: null,
    height: null,
    sanitizedByteLength: bytes.byteLength,
    failureReason: null,
    readyAt: READY_AT,
  };
  stored.bytes = bytes;
  stored.variants = [];
  return true;
}

/** The WOFF2 signature the actual-format validation requires. */
function isWoff2(bytes: Uint8Array): boolean {
  const signature = "wOF2";
  if (bytes.length < signature.length) {
    return false;
  }
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature.charCodeAt(index)) {
      return false;
    }
  }
  return true;
}

function markConfirmationFailed(stored: StoredMediaAsset): void {
  stored.asset = {
    ...stored.asset,
    status: "failed",
    width: null,
    height: null,
    failureReason: "VALIDATION_FAILED",
    readyAt: null,
  };
}

function applyProcessedImage(
  stored: StoredMediaAsset,
  pending: PendingMediaUpload,
  sniffed: SniffedImage & { readonly ok: true },
): void {
  if (pending.bytes === undefined) {
    markConfirmationFailed(stored);
    return;
  }
  stored.asset = {
    ...stored.asset,
    status: "ready",
    contentType: sniffed.contentType,
    byteLength: pending.bytes.byteLength,
    width: sniffed.width,
    height: sniffed.height,
    failureReason: null,
    suggestedAlt: suggestAlt(pending.filename),
    readyAt: READY_AT,
  };
  stored.bytes = pending.bytes;
  stored.variants = [
    {
      width: sniffed.width,
      height: sniffed.height,
      byteLength: Math.max(
        1,
        Math.floor(pending.bytes.byteLength / VARIANT_SIZE_DIVISOR),
      ),
      format: "webp",
    },
  ];
}

/**
 * The font reservation policy mirrors the real API (T08.03): an explicit
 * licence acknowledgement, the static WOFF2 content type and its own cap.
 */
type InitCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: number; readonly code: string };

function parseFontInitInput(
  body: Record<string, unknown>,
  contentType: string,
  byteLength: number,
): InitCheck {
  if (body["licenceAcknowledged"] !== true) {
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  if (byteLength > limits.fonts.uploadMib * MIB) {
    return {
      ok: false,
      status: HTTP_PAYLOAD_TOO_LARGE,
      code: "PAYLOAD_TOO_LARGE",
    };
  }
  if (contentType !== limits.fonts.uploadContentType) {
    return {
      ok: false,
      status: HTTP_UNSUPPORTED_MEDIA_TYPE,
      code: "UNSUPPORTED_MEDIA_TYPE",
    };
  }
  return { ok: true };
}

function parseInitInput(body: Record<string, unknown>):
  | {
      readonly ok: true;
      readonly filename: string;
      readonly contentType: string;
      readonly byteLength: number;
      readonly kind: MediaAssetKind;
    }
  | { readonly ok: false; readonly status: number; readonly code: string } {
  const filename = stringField(body, "filename");
  const contentType = stringField(body, "contentType");
  const byteLength = body["byteLength"];
  if (
    filename === undefined ||
    filename.length === 0 ||
    contentType === undefined ||
    typeof byteLength !== "number" ||
    !Number.isInteger(byteLength) ||
    byteLength <= 0
  ) {
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  const kindField = stringField(body, "kind");
  const kind: MediaAssetKind =
    kindField === "avatar" ? "avatar" : kindField === "font" ? "font" : "image";
  if (kind === "font") {
    const font = parseFontInitInput(body, contentType, byteLength);
    return font.ok
      ? { ok: true, filename, contentType, byteLength, kind }
      : font;
  }
  const limitMib =
    kind === "avatar" ? limits.uploads.avatarsMib : limits.uploads.imagesMib;
  if (byteLength > limitMib * MIB) {
    return {
      ok: false,
      status: HTTP_PAYLOAD_TOO_LARGE,
      code: "PAYLOAD_TOO_LARGE",
    };
  }
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    return {
      ok: false,
      status: HTTP_UNSUPPORTED_MEDIA_TYPE,
      code: "UNSUPPORTED_MEDIA_TYPE",
    };
  }
  return { ok: true, filename, contentType, byteLength, kind };
}

function initUploadResult(
  state: MediaHarnessState,
  webOrigin: string,
  body: Record<string, unknown>,
): JsonResult {
  const parsed = parseInitInput(body);
  if (!parsed.ok) {
    return parsed;
  }
  const assetId = nextUuid(state);
  seedMediaAsset(state, {
    id: assetId,
    filename: parsed.filename,
    kind: parsed.kind,
    status: "processing",
    contentType: parsed.contentType,
    byteLength: parsed.byteLength,
    width: null,
    height: null,
    suggestedAlt: "",
    createdAt: CREATED_AT,
    readyAt: null,
  });
  state.uploads.set(assetId, {
    assetId,
    filename: parsed.filename,
    contentType: parsed.contentType,
    byteLength: parsed.byteLength,
  });
  return {
    ok: true,
    payload: {
      assetId,
      uploadKey: `media/${OWNER_ID}/${assetId}/upload`,
      uploadUrl: `${webOrigin}${UPLOAD_PREFIX}${assetId}`,
      uploadHeaders: { "content-type": parsed.contentType },
      expiresAt: EXPIRES_AT,
    },
  };
}

function confirmUploadResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const assetId = stringField(body, "assetId");
  const stored = assetId === undefined ? undefined : state.assets.get(assetId);
  if (assetId === undefined || stored === undefined) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  if (stored.asset.status === "failed") {
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  if (stored.asset.status === "ready") {
    return { ok: true, payload: toMediaAsset(stored) };
  }
  const pending = state.uploads.get(assetId);
  if (stored.asset.kind === "font") {
    const sanitized = confirmSanitizedFont(stored, pending);
    return sanitized
      ? { ok: true, payload: toMediaAsset(stored) }
      : { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  const sniffed =
    pending?.bytes === undefined
      ? { ok: false as const }
      : sniffImageBytes(pending.bytes);
  if (
    pending === undefined ||
    !sniffed.ok ||
    pending.bytes === undefined ||
    pending.bytes.byteLength !== pending.byteLength
  ) {
    markConfirmationFailed(stored);
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  applyProcessedImage(stored, pending, sniffed);
  return { ok: true, payload: toMediaAsset(stored) };
}

function listSortKey(asset: MediaAsset): string {
  return `${asset.createdAt}:${asset.id}`;
}

function filterListAssets(
  state: MediaHarnessState,
  search: string,
  filter: string,
): MediaAsset[] {
  const needle = search.trim().toLowerCase();
  const assets: MediaAsset[] = [];
  for (const stored of state.assets.values()) {
    const asset = toMediaAsset(stored);
    const usage = asset.usage;
    if (needle.length > 0 && !asset.filename.toLowerCase().includes(needle)) {
      continue;
    }
    if (
      filter === "unused" &&
      usage.draftCount + usage.liveCount + usage.holdCount > 0
    ) {
      continue;
    }
    // Kind filters mirror the real media/list policy (T08.03).
    if (filter === "images" && asset.kind === "font") {
      continue;
    }
    if (filter === "fonts" && asset.kind !== "font") {
      continue;
    }
    assets.push(asset);
  }
  return assets.toSorted((a, b) =>
    listSortKey(b).localeCompare(listSortKey(a)),
  );
}

function listResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const search = stringField(body, "search") ?? "";
  const filter = stringField(body, "filter") ?? "all";
  const cursor = stringField(body, "cursor");
  let offset = 0;
  if (cursor !== undefined) {
    const parsed = Number(cursor);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return {
        ok: false,
        status: HTTP_BAD_REQUEST,
        code: "VALIDATION_FAILED",
      };
    }
    offset = parsed;
  }
  const filtered = filterListAssets(state, search, filter);
  const assets = filtered.slice(offset, offset + limits.media.listBatchSize);
  const nextOffset = offset + limits.media.listBatchSize;
  return {
    ok: true,
    payload: {
      assets,
      nextCursor: nextOffset < filtered.length ? String(nextOffset) : null,
      usage: harnessUsage(state),
    },
  };
}

function detailResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const assetId = stringField(body, "assetId");
  const stored = assetId === undefined ? undefined : state.assets.get(assetId);
  if (stored === undefined) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  return { ok: true, payload: toMediaDetail(stored) };
}

function previewResult(
  state: MediaHarnessState,
  webOrigin: string,
  body: Record<string, unknown>,
): JsonResult {
  const assetId = stringField(body, "assetId");
  const stored = assetId === undefined ? undefined : state.assets.get(assetId);
  if (
    assetId === undefined ||
    stored === undefined ||
    stored.asset.status !== "ready"
  ) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  return {
    ok: true,
    payload: {
      url: `${webOrigin}${PREVIEW_PREFIX}${assetId}.webp`,
      expiresAt: EXPIRES_AT,
    },
  };
}

interface RequestedPlacement {
  readonly pageId: string;
  readonly blockId: string;
}

function parsePlacements(raw: unknown): RequestedPlacement[] | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const placements: RequestedPlacement[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    const pageId = stringField(record, "pageId");
    const blockId = stringField(record, "blockId");
    if (pageId === undefined || blockId === undefined) {
      return null;
    }
    placements.push({ pageId, blockId });
  }
  return placements;
}

function samePlacement(
  left: { readonly pageId: string; readonly blockId: string },
  right: { readonly pageId: string; readonly blockId: string },
): boolean {
  return left.pageId === right.pageId && left.blockId === right.blockId;
}

function hasDraftPlacement(
  stored: StoredMediaAsset,
  placement: RequestedPlacement,
): boolean {
  return stored.placements.some(
    (p) => p.kind === "draft" && samePlacement(p, placement),
  );
}

function replacePlacementsResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const fromId = stringField(body, "fromAssetId");
  const toId = stringField(body, "toAssetId");
  const from = fromId === undefined ? undefined : state.assets.get(fromId);
  const to = toId === undefined ? undefined : state.assets.get(toId);
  if (from === undefined || to === undefined || fromId === toId) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  if (to.asset.status !== "ready") {
    return { ok: false, status: HTTP_CONFLICT, code: "CONFLICT" };
  }
  const placements = parsePlacements(body["placements"]);
  if (placements === null) {
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  if (!placements.every((p) => hasDraftPlacement(from, p))) {
    return { ok: false, status: HTTP_CONFLICT, code: "CONFLICT" };
  }
  for (const placement of placements) {
    from.placements = from.placements.filter(
      (p) => !(p.kind === "draft" && samePlacement(p, placement)),
    );
    if (!to.placements.some((p) => samePlacement(p, placement))) {
      to.placements.push({ ...placement, kind: "draft" });
    }
  }
  return {
    ok: true,
    payload: { replaced: placements.length, asset: toMediaAsset(to) },
  };
}

function deleteResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const assetId = stringField(body, "assetId");
  const stored = assetId === undefined ? undefined : state.assets.get(assetId);
  if (assetId === undefined || stored === undefined) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  if (stored.placements.length > 0 || stored.holds.length > 0) {
    return { ok: false, status: HTTP_CONFLICT, code: "CONFLICT" };
  }
  state.assets.delete(assetId);
  return { ok: true, payload: { deleted: true } };
}

function releaseHoldResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const holdId = stringField(body, "holdId");
  const confirmFilename = stringField(body, "confirmFilename");
  if (
    holdId === undefined ||
    body["mode"] !== "discarded" ||
    confirmFilename === undefined
  ) {
    return { ok: false, status: HTTP_BAD_REQUEST, code: "VALIDATION_FAILED" };
  }
  for (const stored of state.assets.values()) {
    const matching = stored.holds.find((hold) => hold.id === holdId);
    if (matching === undefined) {
      continue;
    }
    if (stored.asset.filename !== confirmFilename) {
      return {
        ok: false,
        status: HTTP_BAD_REQUEST,
        code: "VALIDATION_FAILED",
      };
    }
    stored.holds = stored.holds.filter((hold) => hold.id !== holdId);
    return { ok: true, payload: { released: true } };
  }
  return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
}

function acquireHoldResult(
  state: MediaHarnessState,
  body: Record<string, unknown>,
): JsonResult {
  const assetId = stringField(body, "assetId");
  const scopeId = stringField(body, "scopeId");
  const scopeKind =
    stringField(body, "scopeKind") === "page" ? "page" : "working_copy";
  const stored = assetId === undefined ? undefined : state.assets.get(assetId);
  if (assetId === undefined || stored === undefined) {
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  }
  if (
    stored.asset.status !== "ready" ||
    scopeId === undefined ||
    scopeId.length === 0 ||
    (scopeKind === "working_copy" && stringField(body, "pageId") === undefined)
  ) {
    return { ok: false, status: HTTP_CONFLICT, code: "CONFLICT" };
  }
  const hold: MediaHold = {
    id: nextUuid(state),
    assetId,
    scopeKind,
    scopeId,
    acquiredAt: CREATED_AT,
  };
  stored.holds.push(hold);
  return { ok: true, payload: hold };
}

async function handleUploadPut(
  route: Route,
  webOrigin: string,
  state: MediaHarnessState,
  pathname: string,
): Promise<void> {
  const assetId = pathname.slice(UPLOAD_PREFIX.length);
  const pending = state.uploads.get(assetId);
  const bytes = route.request().postDataBuffer();
  if (pending !== undefined && bytes !== null) {
    pending.bytes = Uint8Array.from(bytes);
    state.uploadPutCount += 1;
  }
  await route.fulfill({ status: HTTP_OK, headers: corsHeaders(webOrigin) });
}

async function handlePreviewRoute(
  route: Route,
  webOrigin: string,
): Promise<void> {
  const body = Buffer.from(MEDIA_FIXTURES.stillWebp.base64, "base64");
  await route.fulfill({
    status: HTTP_OK,
    contentType: "image/webp",
    headers: {
      ...corsHeaders(webOrigin),
      "cache-control": "private, no-store",
    },
    body,
  });
}

async function handleRpcRoute(
  route: Route,
  webOrigin: string,
  state: MediaHarnessState,
  pathname: string,
  body: Record<string, unknown>,
): Promise<void> {
  const path = pathname.slice(RPC_PREFIX.length);
  state.requests.push({ path: pathname, body });
  if (path === "/media/list") {
    const result = listResult(state, body);
    await (result.ok
      ? fulfillJson(route, webOrigin, HTTP_OK, result.payload)
      : fulfillError(route, webOrigin, result.status, result.code));
    return;
  }
  if (path === "/media/initUpload") {
    const result = initUploadResult(state, webOrigin, body);
    await (result.ok
      ? fulfillJson(route, webOrigin, HTTP_OK, result.payload)
      : fulfillError(route, webOrigin, result.status, result.code));
    return;
  }
  await handleRpcMutation(route, webOrigin, state, path, body);
}

async function handleRpcMutation(
  route: Route,
  webOrigin: string,
  state: MediaHarnessState,
  path: string,
  body: Record<string, unknown>,
): Promise<void> {
  const mutate = (): JsonResult => {
    if (path === "/media/confirmUpload") {
      return confirmUploadResult(state, body);
    }
    if (path === "/media/get") {
      return detailResult(state, body);
    }
    if (path === "/media/previewAccess") {
      return previewResult(state, webOrigin, body);
    }
    if (path === "/media/replacePlacements") {
      return replacePlacementsResult(state, body);
    }
    if (path === "/media/delete") {
      return deleteResult(state, body);
    }
    if (path === "/media/holds/release") {
      return releaseHoldResult(state, body);
    }
    if (path === "/media/holds/acquire") {
      return acquireHoldResult(state, body);
    }
    return { ok: false, status: HTTP_NOT_FOUND, code: "NOT_FOUND" };
  };
  const result = mutate();
  await (result.ok
    ? fulfillJson(route, webOrigin, HTTP_OK, result.payload)
    : fulfillError(route, webOrigin, result.status, result.code));
}

async function handleRoute(
  route: Route,
  webOrigin: string,
  state: MediaHarnessState,
  initialSession: TestSession | null,
): Promise<void> {
  if (route.request().method() === "OPTIONS") {
    await route.fulfill({ status: HTTP_OK, headers: corsHeaders(webOrigin) });
    return;
  }
  const pathname = new URL(route.request().url()).pathname;
  if (pathname.startsWith(UPLOAD_PREFIX)) {
    await handleUploadPut(route, webOrigin, state, pathname);
    return;
  }
  if (pathname.startsWith(PREVIEW_PREFIX)) {
    await handlePreviewRoute(route, webOrigin);
    return;
  }
  if (pathname.startsWith(MEDIA_RPC_PREFIX)) {
    await handleRpcRoute(route, webOrigin, state, pathname, rpcBody(route));
    return;
  }
  if (pathname.startsWith(RPC_PREFIX)) {
    await route.fulfill({
      status: HTTP_OK,
      contentType: "application/json",
      headers: corsHeaders(webOrigin),
      body: JSON.stringify(buildRpcPayload(pathname, initialSession)),
    });
    return;
  }
  await fulfillError(route, webOrigin, HTTP_NOT_FOUND, "NOT_FOUND");
}

export async function installMediaApiRoutes(
  page: Page,
  webOrigin: string,
  state: MediaHarnessState,
  initialSession: TestSession | null = null,
): Promise<void> {
  await page.route("**/api/**", async (route) => {
    await handleRoute(route, webOrigin, state, initialSession);
  });
}
