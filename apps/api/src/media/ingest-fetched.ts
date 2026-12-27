import { limits } from "@saas/config/limits";
import {
  confirmOwnedMediaAsset,
  failOwnedMediaAsset,
  findOwnedMediaAsset,
  reserveOwnedMediaUpload,
  type MediaVariantInput,
  type PlatformDb,
} from "@saas/db";

import { InternalError, UpstreamError } from "@saas/errors";

import { processImageBytes, type ProcessedImage } from "../media/image";
import { mediaUploadKey, type MediaStorage } from "../storage/r2-media";
import { storeProcessedImageObjects } from "./store-processed";

/**
 * Shared ingestion for an image fetched by the optional link preview
 * (T07.04): the bytes pass through the same T06.11 process, private storage,
 * owned media row and quota checks as an uploaded image. Any failure cleans up
 * stored objects and returns no asset so preview metadata can omit the image
 * without failing editing.
 */

export interface FetchedImageIngestInput {
  readonly ownerId: string;
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly now: Date;
}

export interface FetchedImageIngestDeps {
  readonly db: PlatformDb;
  readonly storage?: MediaStorage | undefined;
  readonly logger?: { warn(value: unknown): void } | undefined;
}

export interface FetchedImageAsset {
  readonly assetId: string;
}

export const DEFAULT_FETCHED_IMAGE_FILENAME = "link-preview";

async function deleteKeysBestEffort(
  storage: MediaStorage,
  keys: readonly string[],
): Promise<void> {
  for (const key of keys) {
    const removed = await storage.deleteObject(key).catch(() => ({
      status: "failed" as const,
    }));
    if (removed.status === "failed") {
      // Best-effort cleanup only; the media cleanup job reconciles leftovers.
    }
  }
}

function safeFilename(filename: string): string {
  const trimmed = filename.trim();
  if (trimmed.length === 0) {
    return DEFAULT_FETCHED_IMAGE_FILENAME;
  }
  return trimmed.slice(0, limits.media.filenameMaxChars);
}

async function processFetched(
  input: FetchedImageIngestInput,
): Promise<ProcessedImage | null> {
  try {
    return await processImageBytes(
      input.bytes,
      safeFilename(input.filename),
      "image",
    );
  } catch {
    return null;
  }
}

interface ReservedFetched {
  readonly assetId: string;
  readonly uploadKey: string;
}

async function reserveFetched(
  deps: FetchedImageIngestDeps,
  input: FetchedImageIngestInput,
  processed: ProcessedImage,
): Promise<ReservedFetched | null> {
  try {
    const reserved = await reserveOwnedMediaUpload(deps.db, {
      userId: input.ownerId,
      filename: safeFilename(input.filename),
      kind: "image",
      contentType: processed.contentType,
      byteLength: input.bytes.byteLength,
      uploadKeyFor: (assetId) => mediaUploadKey(input.ownerId, assetId),
      now: input.now,
    });
    if (!reserved.ok) {
      return null;
    }
    return {
      assetId: reserved.asset.id,
      uploadKey: reserved.asset.uploadKey,
    };
  } catch {
    return null;
  }
}

async function cleanupFailedIngest(
  deps: FetchedImageIngestDeps,
  storage: MediaStorage,
  input: FetchedImageIngestInput,
  assetId: string,
  storedKeys: readonly string[],
): Promise<void> {
  await failOwnedMediaAsset(deps.db, {
    assetId,
    userId: input.ownerId,
    reason: "PROCESSING_FAILED",
    now: input.now,
  }).catch(() => undefined);
  await deleteKeysBestEffort(storage, storedKeys);
  deps.logger?.warn({ event: "links.preview_image_ingest_failed" });
}

async function confirmFetchedAsset(
  deps: FetchedImageIngestDeps,
  input: FetchedImageIngestInput,
  reserved: ReservedFetched,
  processed: ProcessedImage,
  stored: {
    readonly originalKey: string;
    readonly variants: readonly MediaVariantInput[];
  },
): Promise<"confirmed" | "concurrent" | "failed"> {
  const confirmed = await confirmOwnedMediaAsset(deps.db, {
    assetId: reserved.assetId,
    userId: input.ownerId,
    contentType: processed.contentType,
    byteLength: input.bytes.byteLength,
    width: processed.width,
    height: processed.height,
    suggestedAlt: processed.suggestedAlt,
    originalKey: stored.originalKey,
    variants: [...stored.variants],
    now: input.now,
  });
  if (confirmed.ok) {
    return "confirmed";
  }
  if (
    confirmed.reason === "quota_exceeded" ||
    confirmed.reason === "not_found"
  ) {
    return "failed";
  }
  const current = await findOwnedMediaAsset(deps.db, {
    assetId: reserved.assetId,
    userId: input.ownerId,
  });
  return current?.status === "ready" ? "concurrent" : "failed";
}

/**
 * Processes, stores and confirms fetched image bytes as an owner-scoped ready
 * media asset. Returns null on every failure without leaking a thrown error to
 * the preview response.
 */
export async function ingestFetchedImage(
  deps: FetchedImageIngestDeps,
  input: FetchedImageIngestInput,
): Promise<FetchedImageAsset | null> {
  const storage = deps.storage;
  if (storage === undefined || !storage.isConfigured()) {
    return null;
  }
  const processed = await processFetched(input);
  if (processed === null) {
    return null;
  }
  const reserved = await reserveFetched(deps, input, processed);
  if (reserved === null) {
    return null;
  }
  const storedKeys: string[] = [];

  try {
    const stored = await storeProcessedImageObjects(
      storage,
      input.ownerId,
      reserved.assetId,
      processed,
      input.bytes,
    );
    storedKeys.push(...stored.storedKeys);
    if (!stored.ok) {
      throw new UpstreamError(undefined, `${stored.stage} store failed`);
    }
    const outcome = await confirmFetchedAsset(
      deps,
      input,
      reserved,
      processed,
      stored,
    );
    if (outcome === "failed") {
      throw new InternalError("confirmation failed");
    }
    // A concurrent confirmation already made the asset ready; its stored
    // objects are live and must not be deleted by this losing request.
    await deleteKeysBestEffort(storage, [reserved.uploadKey]);
    return { assetId: reserved.assetId };
  } catch {
    await cleanupFailedIngest(
      deps,
      storage,
      input,
      reserved.assetId,
      storedKeys,
    );
    return null;
  }
}
