import {
  isEligibleLinkPreviewDestination,
  type LinkPreviewImage,
  type LinkPreviewMode,
  type LinkPreviewOutput,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { getOwnedMediaAssetDetail, type PlatformDb } from "@saas/db";
import { AppError, RateLimitedError } from "@saas/errors";
import {
  SSRF_USER_AGENT,
  SsrfError,
  assertSafeUrl,
  createGuardedSession,
  newUuidv7,
  type GuardedFetchOptions,
  type GuardedPolicySession,
  type GuardedSession,
  type GuardedSessionResponse,
} from "@saas/security";

import {
  ingestFetchedImage,
  DEFAULT_FETCHED_IMAGE_FILENAME,
} from "../media/ingest-fetched";
import type { MediaStorage } from "../storage/r2-media";
import { parseLinkMetadata } from "./parse";
import {
  evaluateRobotsForUrl,
  parseRobots,
  robotsFreshnessSeconds,
  robotsResponseStorable,
} from "./robots";
import {
  linkPreviewDestinationDigest,
  linkPreviewOriginDigest,
  type CachedLinkPreviewMetadata,
  type CachedRobotsPermission,
  type LinkPreviewStore,
} from "./store";

/**
 * Link metadata preview service (T07.04). The only outbound network path is a
 * guarded session: robots.txt and the page share one deadline, byte budget and
 * hop limit. Metadata comes from Open Graph or the document title; the image
 * passes through the T06.11 asset pipeline or is omitted. Automatic cache hits
 * and coalesced in-flight work do not consume quota.
 */

const KIBIBYTE = 1024;
const BYTES_PER_MIB = KIBIBYTE * KIBIBYTE;
const MS_PER_SECOND = 1000;
const HTML_CONTENT_TYPES = ["text/html", "application/xhtml+xml"] as const;
const HTML_MIME_TYPES = new Set<string>(HTML_CONTENT_TYPES);
const PAGE_ACCEPT = HTML_CONTENT_TYPES.join(",");
const ROBOTS_PATH = "/robots.txt";
const ROBOTS_ACCEPT = "text/plain, */*";
const IMAGE_ACCEPT = "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8";
const ROBOTS_STORED_HEADERS = [
  "cache-control",
  "expires",
  "date",
  "age",
  "etag",
  "last-modified",
] as const;
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const HTTP_NOT_MODIFIED = 304;
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;

class PreviewPolicyRefusal extends Error {
  constructor() {
    super("Optional link preview refused by fetch policy");
    this.name = "PreviewPolicyRefusal";
  }
}

export interface LinkPreviewGuardOptions {
  readonly resolve?: GuardedFetchOptions["resolve"];
  readonly transport?: GuardedFetchOptions["transport"];
  readonly onBlock?: GuardedFetchOptions["onBlock"];
}

export interface LinkPreviewServiceDeps {
  readonly store: LinkPreviewStore;
  readonly db: PlatformDb;
  readonly storage?: MediaStorage | undefined;
  readonly nowMs: () => number;
  readonly logger?: { warn(value: unknown): void } | undefined;
  readonly guard?: LinkPreviewGuardOptions | undefined;
}

export interface LinkPreviewRequest {
  readonly ownerId: string;
  readonly url: string;
  readonly mode: LinkPreviewMode;
}

export interface LinkPreviewService {
  preview(input: LinkPreviewRequest): Promise<LinkPreviewOutput>;
}

function isSuccessStatus(status: number): boolean {
  return status >= HTTP_OK_MIN && status < HTTP_OK_MAX;
}

function isHtmlContentType(contentType: string | null): boolean {
  if (contentType === null) {
    return false;
  }
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return HTML_MIME_TYPES.has(mime);
}

function isImageContentType(contentType: string | null): boolean {
  if (contentType === null) {
    return false;
  }
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return mime.startsWith("image/");
}

function pickRobotsHeaders(
  headers: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  const picked: Record<string, string> = {};
  for (const name of ROBOTS_STORED_HEADERS) {
    const value = headers[name];
    if (value !== undefined) {
      picked[name] = value;
    }
  }
  return picked;
}

function normalizePreviewUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!isEligibleLinkPreviewDestination(trimmed)) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  try {
    assertSafeUrl(url);
  } catch {
    return null;
  }
  return url;
}

function encodePreviewUrl(raw: string): string {
  return raw.trim();
}

interface RobotsPolicy {
  ensureAllowed(url: URL, session: GuardedPolicySession): Promise<void>;
}

interface RobotsPolicyContext {
  readonly store: LinkPreviewStore;
  readonly nowMs: () => number;
  readonly logger: { warn(value: unknown): void } | undefined;
}

async function readRobotsRecord(
  context: RobotsPolicyContext,
  originDigest: string,
): Promise<CachedRobotsPermission | null> {
  try {
    return await context.store.getRobots(originDigest);
  } catch {
    context.logger?.warn({ event: "links.preview_robots_cache_read_failed" });
    return null;
  }
}

async function writeRobotsRecord(
  context: RobotsPolicyContext,
  originDigest: string,
  record: CachedRobotsPermission,
): Promise<void> {
  const validator = record.etag !== null || record.lastModified !== null;
  const freshSeconds = Math.max(
    0,
    Math.floor((record.freshUntilMs - context.nowMs()) / MS_PER_SECOND),
  );
  const ttl = validator
    ? Math.max(limits.linkPreview.robotsPermissionSeconds, freshSeconds)
    : freshSeconds;
  if (ttl <= 0) {
    return;
  }
  try {
    await context.store.setRobots(originDigest, record, ttl);
  } catch {
    context.logger?.warn({ event: "links.preview_robots_cache_write_failed" });
  }
}

function enforceRobots(record: CachedRobotsPermission, url: URL): void {
  if (record.absent) {
    return;
  }
  const decision = evaluateRobotsForUrl(record.groups, SSRF_USER_AGENT, url);
  if (!decision.allowed) {
    throw new PreviewPolicyRefusal();
  }
}

function buildRobotsRecord(
  context: RobotsPolicyContext,
  base: {
    readonly absent: boolean;
    readonly groups: CachedRobotsPermission["groups"];
  },
  headers: Readonly<Record<string, string>>,
): CachedRobotsPermission {
  const freshness = robotsFreshnessSeconds(
    headers,
    limits.linkPreview.robotsPermissionSeconds,
    context.nowMs(),
  );
  return {
    absent: base.absent,
    groups: base.groups,
    etag: headers["etag"] ?? null,
    lastModified: headers["last-modified"] ?? null,
    freshUntilMs: context.nowMs() + freshness * MS_PER_SECOND,
    headers: pickRobotsHeaders(headers),
  };
}

async function requestRobots(
  session: GuardedPolicySession,
  origin: string,
  previous: CachedRobotsPermission | null,
): Promise<GuardedSessionResponse> {
  const headers: Record<string, string> = {};
  if (previous?.etag !== null && previous?.etag !== undefined) {
    headers["if-none-match"] = previous.etag;
  }
  if (previous?.lastModified !== null && previous?.lastModified !== undefined) {
    headers["if-modified-since"] = previous.lastModified;
  }
  return session.fetch(new URL(ROBOTS_PATH, origin), {
    accept: ROBOTS_ACCEPT,
    headers,
  });
}

async function storeStorableRobots(
  context: RobotsPolicyContext,
  originDigest: string,
  headers: Readonly<Record<string, string>>,
  record: CachedRobotsPermission,
): Promise<void> {
  if (robotsResponseStorable(headers)) {
    await writeRobotsRecord(context, originDigest, record);
  }
}

async function renewRobotsRecord(
  context: RobotsPolicyContext,
  originDigest: string,
  previous: CachedRobotsPermission,
  response: GuardedSessionResponse,
  url: URL,
): Promise<void> {
  if (previous.etag === null && previous.lastModified === null) {
    throw new PreviewPolicyRefusal();
  }
  const mergedHeaders: Record<string, string> = { ...previous.headers };
  delete mergedHeaders["age"];
  delete mergedHeaders["date"];
  Object.assign(mergedHeaders, response.headers);
  const renewed = buildRobotsRecord(
    context,
    { absent: previous.absent, groups: previous.groups },
    mergedHeaders,
  );
  const record: CachedRobotsPermission = {
    ...renewed,
    etag: response.headers["etag"] ?? previous.etag,
    lastModified: response.headers["last-modified"] ?? previous.lastModified,
  };
  await storeStorableRobots(context, originDigest, response.headers, record);
  enforceRobots(record, url);
}

async function revalidateRobots(
  context: RobotsPolicyContext,
  originDigest: string,
  previous: CachedRobotsPermission,
  session: GuardedPolicySession,
  url: URL,
): Promise<void> {
  const response = await requestRobots(session, url.origin, previous);
  if (response.status === HTTP_NOT_MODIFIED) {
    await renewRobotsRecord(context, originDigest, previous, response, url);
    return;
  }
  if (response.status === HTTP_NOT_FOUND || response.status === HTTP_GONE) {
    const record = buildRobotsRecord(
      context,
      { absent: true, groups: [] },
      response.headers,
    );
    await storeStorableRobots(context, originDigest, response.headers, record);
    return;
  }
  if (isSuccessStatus(response.status)) {
    const body = new TextDecoder().decode(response.body);
    const record = buildRobotsRecord(
      context,
      { absent: false, groups: parseRobots(body) },
      response.headers,
    );
    await storeStorableRobots(context, originDigest, response.headers, record);
    enforceRobots(record, url);
    return;
  }
  throw new PreviewPolicyRefusal();
}

async function fetchFreshRobots(
  context: RobotsPolicyContext,
  originDigest: string,
  session: GuardedPolicySession,
  url: URL,
): Promise<void> {
  const response = await requestRobots(session, url.origin, null);
  const { headers } = response;
  if (response.status === HTTP_NOT_FOUND || response.status === HTTP_GONE) {
    const fresh = buildRobotsRecord(
      context,
      { absent: true, groups: [] },
      headers,
    );
    await storeStorableRobots(context, originDigest, headers, fresh);
    return;
  }
  if (isSuccessStatus(response.status)) {
    const groups = parseRobots(new TextDecoder().decode(response.body));
    const fresh = buildRobotsRecord(
      context,
      { absent: false, groups },
      headers,
    );
    await storeStorableRobots(context, originDigest, headers, fresh);
    enforceRobots(fresh, url);
    return;
  }
  throw new PreviewPolicyRefusal();
}

async function ensureRobotsAllowed(
  context: RobotsPolicyContext,
  url: URL,
  session: GuardedPolicySession,
): Promise<void> {
  const originDigest = linkPreviewOriginDigest(url.origin);
  const record = await readRobotsRecord(context, originDigest);
  if (record !== null && record.freshUntilMs > context.nowMs()) {
    enforceRobots(record, url);
    return;
  }
  if (record !== null) {
    await revalidateRobots(context, originDigest, record, session, url);
    return;
  }
  await fetchFreshRobots(context, originDigest, session, url);
}

function createRobotsPolicy(
  store: LinkPreviewStore,
  nowMs: () => number,
  logger: { warn(value: unknown): void } | undefined,
): RobotsPolicy {
  const context: RobotsPolicyContext = { store, nowMs, logger };
  return {
    ensureAllowed: (url, session) => ensureRobotsAllowed(context, url, session),
  };
}

function createPolicySession(
  options: {
    readonly maxRedirects: number;
    readonly maxBytes: number;
    readonly timeoutMs: number;
    readonly accept: string;
    readonly guard: LinkPreviewGuardOptions | undefined;
  },
  policy: RobotsPolicy,
): GuardedSession {
  return createGuardedSession({
    ...(options.guard?.resolve === undefined
      ? {}
      : { resolve: options.guard.resolve }),
    ...(options.guard?.transport === undefined
      ? {}
      : { transport: options.guard.transport }),
    ...(options.guard?.onBlock === undefined
      ? {}
      : { onBlock: options.guard.onBlock }),
    maxRedirects: options.maxRedirects,
    maxBytes: options.maxBytes,
    timeoutMs: options.timeoutMs,
    userAgent: SSRF_USER_AGENT,
    accept: options.accept,
    beforeHop: (url, _hop, policySession) =>
      policy.ensureAllowed(url, policySession),
  });
}

function guardOptionsFor(guard: LinkPreviewGuardOptions | undefined): {
  readonly maxRedirects: number;
  readonly maxBytes: number;
  readonly timeoutMs: number;
  readonly guard: LinkPreviewGuardOptions | undefined;
} {
  return {
    maxRedirects: limits.linkPreview.maxRedirects,
    maxBytes: limits.linkPreview.maxBytesMib * BYTES_PER_MIB,
    timeoutMs: limits.linkPreview.timeoutMs,
    guard,
  };
}

interface LinkPreviewServiceContext {
  readonly deps: LinkPreviewServiceDeps;
  readonly nowMs: () => number;
  readonly logger: { warn(value: unknown): void } | undefined;
  readonly robotsPolicy: RobotsPolicy;
  readonly inFlight: Map<string, Promise<CachedLinkPreviewMetadata | null>>;
}

async function materializePreviewImage(
  context: LinkPreviewServiceContext,
  ownerId: string,
  imageAssetId: string | null,
): Promise<LinkPreviewImage | null> {
  if (imageAssetId === null) {
    return null;
  }
  const { storage } = context.deps;
  if (storage === undefined || !storage.isConfigured()) {
    return null;
  }
  try {
    const detail = await getOwnedMediaAssetDetail(context.deps.db, {
      assetId: imageAssetId,
      userId: ownerId,
    });
    if (detail === undefined || detail.asset.status !== "ready") {
      return null;
    }
    const target =
      detail.variants.find(
        (variant) => variant.width >= limits.media.previewWidth,
      ) ?? detail.variants.at(-1);
    if (target === undefined) {
      return null;
    }
    const access = await storage.createPreviewAccess({
      key: target.storageKey,
    });
    if (access.status !== "ok") {
      return null;
    }
    return {
      assetId: imageAssetId,
      url: access.value.url,
      expiresAt: access.value.expiresAt.toISOString(),
    };
  } catch {
    context.logger?.warn({ event: "links.preview_image_access_failed" });
    return null;
  }
}

async function buildPreviewOutput(
  context: LinkPreviewServiceContext,
  ownerId: string,
  requestedUrl: string,
  metadata: CachedLinkPreviewMetadata | null,
): Promise<LinkPreviewOutput> {
  if (metadata === null) {
    return {
      url: requestedUrl,
      status: "unavailable",
      title: null,
      image: null,
    };
  }
  const image = await materializePreviewImage(
    context,
    ownerId,
    metadata.imageAssetId,
  );
  const ready = metadata.title !== null || image !== null;
  return {
    url: requestedUrl,
    status: ready ? "ready" : "unavailable",
    title: ready ? metadata.title : null,
    image: ready ? image : null,
  };
}

async function readPreviewMetadata(
  context: LinkPreviewServiceContext,
  ownerId: string,
  destinationDigest: string,
): Promise<CachedLinkPreviewMetadata | null> {
  try {
    return await context.deps.store.getMetadata(ownerId, destinationDigest);
  } catch {
    context.logger?.warn({ event: "links.preview_cache_read_failed" });
    return null;
  }
}

async function writePreviewMetadata(
  context: LinkPreviewServiceContext,
  ownerId: string,
  destinationDigest: string,
  metadata: CachedLinkPreviewMetadata,
): Promise<void> {
  try {
    await context.deps.store.setMetadata(
      ownerId,
      destinationDigest,
      metadata,
      limits.linkPreview.metadataCacheSeconds,
    );
  } catch {
    context.logger?.warn({ event: "links.preview_cache_write_failed" });
  }
}

async function fetchPreviewImageAsset(
  context: LinkPreviewServiceContext,
  ownerId: string,
  imageUrl: string,
  session: GuardedSession,
): Promise<string | null> {
  try {
    const response = await session.fetch(imageUrl, { accept: IMAGE_ACCEPT });
    if (
      !isSuccessStatus(response.status) ||
      !isImageContentType(response.contentType)
    ) {
      return null;
    }
    const ingested = await ingestFetchedImage(
      {
        db: context.deps.db,
        storage: context.deps.storage,
        logger: context.logger,
      },
      {
        ownerId,
        bytes: response.body,
        filename: DEFAULT_FETCHED_IMAGE_FILENAME,
        now: new Date(context.nowMs()),
      },
    );
    return ingested?.assetId ?? null;
  } catch (error) {
    if (!(error instanceof SsrfError)) {
      context.logger?.warn({ event: "links.preview_image_unavailable" });
    }
    return null;
  }
}

async function fetchPreviewMetadata(
  context: LinkPreviewServiceContext,
  ownerId: string,
  pageUrl: URL,
): Promise<CachedLinkPreviewMetadata | null> {
  try {
    const session = createPolicySession(
      {
        ...guardOptionsFor(context.deps.guard),
        accept: PAGE_ACCEPT,
      },
      context.robotsPolicy,
    );
    const response = await session.fetch(pageUrl);
    if (
      !isSuccessStatus(response.status) ||
      !isHtmlContentType(response.contentType)
    ) {
      return null;
    }
    const html = new TextDecoder().decode(response.body);
    const parsed = parseLinkMetadata(html, response.url, limits.text.linkTitle);
    if (parsed.title === null && parsed.imageUrl === null) {
      return null;
    }
    const imageAssetId =
      parsed.imageUrl === null
        ? null
        : await fetchPreviewImageAsset(
            context,
            ownerId,
            parsed.imageUrl,
            session,
          );
    if (parsed.title === null && imageAssetId === null) {
      return null;
    }
    const metadata: CachedLinkPreviewMetadata = {
      title: parsed.title,
      imageAssetId,
    };
    await writePreviewMetadata(
      context,
      ownerId,
      linkPreviewDestinationDigest(pageUrl),
      metadata,
    );
    return metadata;
  } catch (error) {
    if (!(error instanceof SsrfError)) {
      context.logger?.warn({ event: "links.preview_fetch_unavailable" });
    }
    return null;
  }
}

async function consumePreviewJob(
  context: LinkPreviewServiceContext,
  ownerId: string,
  destinationDigest: string,
  mode: LinkPreviewMode,
): Promise<void> {
  let decision;
  try {
    decision = await context.deps.store.consumeJob({
      ownerId,
      destinationDigest,
      kind: mode === "refresh" ? "manual" : "automatic",
      nowMs: context.nowMs(),
      jobId: newUuidv7(),
    });
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Link preview allowance could not be checked",
    );
  }
  if (!decision.allowed) {
    throw new RateLimitedError(
      { retryAfter: Math.max(1, decision.retryAfterSeconds) },
      "Link preview limit reached; try again later",
    );
  }
}

async function dispatchPreview(
  context: LinkPreviewServiceContext,
  ownerId: string,
  destinationDigest: string,
  pageUrl: URL,
  mode: LinkPreviewMode,
): Promise<CachedLinkPreviewMetadata | null> {
  await consumePreviewJob(context, ownerId, destinationDigest, mode);
  return fetchPreviewMetadata(context, ownerId, pageUrl);
}

async function getOrDispatchPreview(
  context: LinkPreviewServiceContext,
  ownerId: string,
  destinationDigest: string,
  pageUrl: URL,
  mode: LinkPreviewMode,
): Promise<CachedLinkPreviewMetadata | null> {
  if (mode === "automatic") {
    const cached = await readPreviewMetadata(
      context,
      ownerId,
      destinationDigest,
    );
    if (cached !== null) {
      return cached;
    }
  }
  const key = `${ownerId}:${destinationDigest}`;
  const existing = context.inFlight.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const task = dispatchPreview(
    context,
    ownerId,
    destinationDigest,
    pageUrl,
    mode,
  );
  context.inFlight.set(key, task);
  try {
    return await task;
  } finally {
    if (context.inFlight.get(key) === task) {
      context.inFlight.delete(key);
    }
  }
}

async function previewLink(
  context: LinkPreviewServiceContext,
  input: LinkPreviewRequest,
): Promise<LinkPreviewOutput> {
  const requestedUrl = encodePreviewUrl(input.url);
  const pageUrl = normalizePreviewUrl(requestedUrl);
  if (pageUrl === null) {
    return {
      url: requestedUrl,
      status: "unavailable",
      title: null,
      image: null,
    };
  }
  const destinationDigest = linkPreviewDestinationDigest(pageUrl);
  const metadata = await getOrDispatchPreview(
    context,
    input.ownerId,
    destinationDigest,
    pageUrl,
    input.mode,
  );
  return buildPreviewOutput(context, input.ownerId, requestedUrl, metadata);
}

export function createLinkPreviewService(
  deps: LinkPreviewServiceDeps,
): LinkPreviewService {
  const context: LinkPreviewServiceContext = {
    deps,
    nowMs: deps.nowMs,
    logger: deps.logger,
    robotsPolicy: createRobotsPolicy(deps.store, deps.nowMs, deps.logger),
    inFlight: new Map(),
  };
  return {
    preview: (input) => previewLink(context, input),
  };
}
