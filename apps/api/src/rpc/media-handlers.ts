import type {
  MediaAsset,
  MediaAssetDetail,
  MediaAssetUsage,
  MediaHold,
  MediaInitUploadInput,
  MediaUsage,
  MediaVariant,
} from "@saas/api-contract";
import { mediaContract } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  acquireOwnedMediaHold,
  claimOwnedMediaDeletion,
  confirmOwnedMediaAsset,
  failOwnedMediaAsset,
  finalizeOwnedMediaDeletion,
  findOwnedMediaAsset,
  getOwnedMediaAssetDetail,
  listOwnedMediaAssets,
  releaseOwnedMediaDeletionClaim,
  releaseOwnedMediaHold,
  replaceOwnedMediaPlacements,
  reserveOwnedMediaUpload,
  type MediaAssetRecord,
  type MediaAssetWithUsage,
  type MediaHoldRecord,
  type MediaUsageRecord,
  type MediaVariantInput,
  type MediaVariantRecord,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { newUuidv7 } from "@saas/security";
import { implement } from "@orpc/server";

import {
  mediaOriginalKey,
  mediaUploadKey,
  mediaVariantKey,
  type MediaStorage,
  type MediaUploadAccess,
  type MediaStorageOutcome,
} from "../storage/r2-media";
import {
  restoreDraftBackups,
  rewriteDraftBackupsForReplacement,
} from "../media/draft-replacement";
import {
  maxImageBytes,
  processImageBytes,
  type ProcessedImage,
} from "../media/image";
import {
  requireActiveSession,
  type AuthenticatedSession,
  type RpcContext,
  type RpcDeps,
} from "./context";

const base = implement(mediaContract).$context<RpcContext>();
const ALLOWED_CONTENT_TYPES = new Set(
  limits.media.allowedFormats.map((format) =>
    format === "jpeg" ? "image/jpeg" : `image/${format}`,
  ),
);

function toUsage(usage: MediaUsageRecord): MediaUsage {
  return {
    usedBytes: usage.usedBytes,
    budgetBytes: usage.budgetBytes,
    assetCount: usage.assetCount,
    assetCeiling: usage.assetCeiling,
  };
}

function toAssetUsage(counts: MediaAssetUsage): MediaAssetUsage {
  return {
    draftCount: counts.draftCount,
    liveCount: counts.liveCount,
    holdCount: counts.holdCount,
  };
}

function toMediaAsset(
  record: MediaAssetRecord,
  usage: MediaAssetUsage,
): MediaAsset {
  return {
    id: record.id,
    filename: record.filename,
    kind: record.kind,
    status: record.status,
    contentType: record.contentType,
    byteLength: record.byteLength,
    width: record.width,
    height: record.height,
    failureReason: record.failureReason,
    suggestedAlt: record.suggestedAlt,
    createdAt: record.createdAt.toISOString(),
    readyAt: record.readyAt?.toISOString() ?? null,
    usage: toAssetUsage(usage),
  };
}

function toMediaAssetFromRow(
  entry: MediaAssetWithUsage,
): MediaAsset & { readonly usage: MediaAssetUsage } {
  return toMediaAsset(entry.asset, entry.usage);
}

function toVariant(record: MediaVariantRecord): MediaVariant {
  return {
    width: record.width,
    height: record.height,
    byteLength: record.byteLength,
    format: "webp",
  };
}

function toHold(record: MediaHoldRecord): MediaHold {
  return {
    id: record.id,
    assetId: record.assetId,
    scopeKind: record.scopeKind,
    scopeId: record.scopeId,
    acquiredAt: record.acquiredAt.toISOString(),
  };
}

function requireStorage(deps: RpcDeps): MediaStorage {
  if (deps.mediaStorage === undefined) {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Media storage is unconfigured");
  }
  return deps.mediaStorage;
}

function handleReserveFailure(
  reason: "quota_exceeded" | "asset_ceiling",
): never {
  throw new AppError(
    "QUOTA_EXCEEDED",
    reason === "quota_exceeded"
      ? "Media storage quota exceeded"
      : "Media asset ceiling reached",
  );
}

async function releaseReservation(
  ctx: AuthenticatedSession,
  assetId: string,
): Promise<void> {
  const claimed = await claimOwnedMediaDeletion(ctx.db, {
    userId: ctx.state.id,
    assetId,
    now: ctx.now,
  });
  if (claimed.ok) {
    await finalizeOwnedMediaDeletion(ctx.db, {
      userId: ctx.state.id,
      assetId,
    });
  }
}

function buildListHandler(deps: RpcDeps) {
  return base.list.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const listed = await listOwnedMediaAssets(ctx.db, {
      userId: ctx.state.id,
      search: input.search,
      filter: input.filter,
      cursor: input.cursor,
    });
    if (!listed.ok) {
      throw new AppError("VALIDATION_FAILED", "Invalid media cursor");
    }
    return {
      assets: listed.result.assets.map(toMediaAssetFromRow),
      nextCursor: listed.result.nextCursor,
      usage: toUsage(listed.result.usage),
    };
  });
}

function validateInitUploadInput(
  input: MediaInitUploadInput,
): "image" | "avatar" {
  const kind = input.kind ?? "image";
  if (input.byteLength > maxImageBytes(kind)) {
    throw new AppError(
      "PAYLOAD_TOO_LARGE",
      "Image exceeds the upload size limit",
    );
  }
  if (!ALLOWED_CONTENT_TYPES.has(input.contentType)) {
    throw new AppError(
      "UNSUPPORTED_MEDIA_TYPE",
      "Only still JPEG, PNG, WebP and AVIF images are supported",
    );
  }
  return kind;
}

function buildInitUploadHandler(deps: RpcDeps) {
  return base.initUpload.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const kind = validateInitUploadInput(input);
    const storage = requireStorage(deps);
    if (!storage.isConfigured()) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Media storage is unconfigured",
      );
    }
    const assetId = newUuidv7();
    const reserved = await reserveOwnedMediaUpload(ctx.db, {
      assetId,
      userId: ctx.state.id,
      filename: input.filename,
      kind,
      contentType: input.contentType,
      byteLength: input.byteLength,
      uploadKey: mediaUploadKey(ctx.state.id, assetId),
      now: ctx.now,
    });
    if (!reserved.ok) {
      handleReserveFailure(reserved.reason);
    }
    let access: MediaStorageOutcome<MediaUploadAccess>;
    try {
      access = await storage.createUploadAccess({
        ownerId: ctx.state.id,
        assetId,
        contentType: input.contentType,
      });
    } catch {
      await releaseReservation(ctx, assetId);
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Upload access could not be issued",
      );
    }
    if (access.status !== "ok") {
      await releaseReservation(ctx, assetId);
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Upload access could not be issued",
      );
    }
    return {
      assetId,
      uploadKey: access.value.uploadKey,
      uploadUrl: access.value.uploadUrl,
      uploadHeaders: { ...access.value.uploadHeaders },
      expiresAt: access.value.expiresAt.toISOString(),
    };
  });
}

async function deleteStoredKeysBestEffort(
  deps: RpcDeps,
  keys: readonly string[],
): Promise<void> {
  const storage = deps.mediaStorage;
  if (storage === undefined || !storage.isConfigured() || keys.length === 0) {
    return;
  }
  for (const key of keys) {
    const removed = await storage.deleteObject(key);
    if (removed.status === "failed") {
      deps.logger?.warn({ event: "media.stored_object_cleanup_failed" });
    }
  }
}

async function failConfirmation(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  assetId: string,
  error: unknown,
  storedKeys: readonly string[] = [],
): Promise<never> {
  const reason = error instanceof AppError ? error.code : "PROCESSING_FAILED";
  const failed = await failOwnedMediaAsset(ctx.db, {
    assetId,
    userId: ctx.state.id,
    reason,
    now: ctx.now,
  });
  if (failed === undefined) {
    const current = await findOwnedMediaAsset(ctx.db, {
      assetId,
      userId: ctx.state.id,
    });
    if (current?.status === "ready") {
      // A concurrent confirmation already made the asset ready; its stored
      // objects are live and must not be deleted by this losing request.
      throw new AppError("CONFLICT", "Asset is no longer processing");
    }
    await deleteStoredKeysBestEffort(deps, storedKeys);
    throw new AppError("CONFLICT", "Asset is no longer processing");
  }
  await deleteStoredKeysBestEffort(deps, storedKeys);
  if (error instanceof AppError) {
    throw error;
  }
  throw new AppError("UPSTREAM_UNAVAILABLE", "Image processing failed");
}

async function readAssetWithUsage(
  ctx: AuthenticatedSession,
  assetId: string,
): Promise<MediaAsset> {
  const detail = await getOwnedMediaAssetDetail(ctx.db, {
    assetId,
    userId: ctx.state.id,
  });
  if (detail === undefined) {
    throw new AppError("NOT_FOUND", "Asset not found");
  }
  return toMediaAsset(detail.asset, detail.usage);
}

async function readUploadedAssetBytes(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  asset: MediaAssetRecord,
): Promise<Uint8Array> {
  const storage = requireStorage(deps);
  let read: Awaited<ReturnType<MediaStorage["readObject"]>>;
  try {
    read = await storage.readObject(asset.uploadKey);
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Uploaded object could not be read",
    );
  }
  if (read.status === "not-configured" || read.status === "failed") {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Uploaded object could not be read",
    );
  }
  if (read.status === "absent") {
    return failConfirmation(
      deps,
      ctx,
      asset.id,
      new AppError("VALIDATION_FAILED", "Uploaded object was not found"),
    );
  }
  if (read.bytes.byteLength !== asset.byteLength) {
    return failConfirmation(
      deps,
      ctx,
      asset.id,
      new AppError("VALIDATION_FAILED", "Uploaded object size mismatch"),
    );
  }
  return read.bytes;
}

async function processUploadedImage(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  asset: MediaAssetRecord,
  bytes: Uint8Array,
): Promise<ProcessedImage> {
  let processed: ProcessedImage;
  try {
    processed = await processImageBytes(bytes, asset.filename, asset.kind);
  } catch (error) {
    return failConfirmation(deps, ctx, asset.id, error);
  }
  if (asset.contentType !== processed.contentType) {
    return failConfirmation(
      deps,
      ctx,
      asset.id,
      new AppError(
        "UNSUPPORTED_MEDIA_TYPE",
        "Uploaded content type does not match image bytes",
      ),
    );
  }
  return processed;
}

interface StoredProcessedObjects {
  readonly originalKey: string;
  readonly variants: readonly MediaVariantInput[];
  readonly storedKeys: readonly string[];
}

async function storeProcessedObjects(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  assetId: string,
  processed: ProcessedImage,
  bytes: Uint8Array,
): Promise<StoredProcessedObjects> {
  const storage = requireStorage(deps);
  const storedKeys: string[] = [];
  const originalKey = mediaOriginalKey(ctx.state.id, assetId);
  const originalPut = await storage
    .putObject({
      key: originalKey,
      bytes,
      contentType: processed.contentType,
    })
    .catch(() => ({ status: "failed" as const }));
  if (originalPut.status !== "stored") {
    return failConfirmation(
      deps,
      ctx,
      assetId,
      new AppError("UPSTREAM_UNAVAILABLE", "Original could not be stored"),
      storedKeys,
    );
  }
  storedKeys.push(originalKey);
  const variants: MediaVariantInput[] = [];
  for (const variant of processed.variants) {
    const storageKey = mediaVariantKey(ctx.state.id, assetId, variant.width);
    const put = await storage
      .putObject({
        key: storageKey,
        bytes: variant.bytes,
        contentType: "image/webp",
      })
      .catch(() => ({ status: "failed" as const }));
    if (put.status !== "stored") {
      return failConfirmation(
        deps,
        ctx,
        assetId,
        new AppError("UPSTREAM_UNAVAILABLE", "Variant could not be stored"),
        storedKeys,
      );
    }
    storedKeys.push(storageKey);
    variants.push({
      width: variant.width,
      height: variant.height,
      byteLength: variant.bytes.byteLength,
      format: "webp",
      storageKey,
    });
  }
  return { originalKey, variants, storedKeys };
}

async function finalizeStoredConfirmation(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  asset: MediaAssetRecord,
  processed: ProcessedImage,
  bytes: Uint8Array,
  stored: StoredProcessedObjects,
): Promise<MediaAsset> {
  const confirmed = await confirmOwnedMediaAsset(ctx.db, {
    assetId: asset.id,
    userId: ctx.state.id,
    contentType: processed.contentType,
    byteLength: bytes.byteLength,
    width: processed.width,
    height: processed.height,
    suggestedAlt: processed.suggestedAlt,
    originalKey: stored.originalKey,
    variants: stored.variants,
    now: ctx.now,
  });
  if (!confirmed.ok) {
    if (confirmed.reason === "quota_exceeded") {
      return failConfirmation(
        deps,
        ctx,
        asset.id,
        new AppError("QUOTA_EXCEEDED", "Media storage quota exceeded"),
        stored.storedKeys,
      );
    }
    if (confirmed.reason === "not_found") {
      await deleteStoredKeysBestEffort(deps, stored.storedKeys);
      throw new AppError("NOT_FOUND", "Asset not found");
    }
    // A concurrent confirm may have completed first: return the ready asset
    // without re-emitting the success event or touching stored objects.
    const current = await findOwnedMediaAsset(ctx.db, {
      assetId: asset.id,
      userId: ctx.state.id,
    });
    if (current?.status === "ready") {
      return readAssetWithUsage(ctx, current.id);
    }
    await deleteStoredKeysBestEffort(deps, stored.storedKeys);
    throw new AppError("CONFLICT", "Asset is no longer processing");
  }
  const stagedRemoval = await requireStorage(deps).deleteObject(
    asset.uploadKey,
  );
  if (stagedRemoval.status === "failed") {
    deps.logger?.warn({
      event: "media.upload_staging_delete_failed",
      assetId: asset.id,
    });
  }
  deps.analytics?.trackAssetUploaded(ctx.state.id, asset.id);
  return readAssetWithUsage(ctx, confirmed.asset.id);
}

function buildConfirmUploadHandler(deps: RpcDeps) {
  return base.confirmUpload.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const asset = await findOwnedMediaAsset(ctx.db, {
      assetId: input.assetId,
      userId: ctx.state.id,
    });
    if (asset === undefined) {
      throw new AppError("NOT_FOUND", "Asset not found");
    }
    if (asset.status === "ready") {
      // Retries after a successful confirm are idempotent and emit no event.
      return readAssetWithUsage(ctx, asset.id);
    }
    if (asset.status === "failed") {
      throw new AppError("VALIDATION_FAILED", "Asset processing failed");
    }
    if (asset.deletionClaimedAt !== null) {
      throw new AppError("CONFLICT", "Asset is being deleted");
    }
    if (asset.uploadKey !== mediaUploadKey(ctx.state.id, asset.id)) {
      throw new AppError("NOT_FOUND", "Asset not found");
    }
    const bytes = await readUploadedAssetBytes(deps, ctx, asset);
    const processed = await processUploadedImage(deps, ctx, asset, bytes);
    const stored = await storeProcessedObjects(
      deps,
      ctx,
      asset.id,
      processed,
      bytes,
    );
    return finalizeStoredConfirmation(
      deps,
      ctx,
      asset,
      processed,
      bytes,
      stored,
    );
  });
}

function buildGetHandler(deps: RpcDeps) {
  return base.get.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const detail = await getOwnedMediaAssetDetail(ctx.db, {
      assetId: input.assetId,
      userId: ctx.state.id,
    });
    if (detail === undefined) {
      throw new AppError("NOT_FOUND", "Asset not found");
    }
    const result: MediaAssetDetail = {
      ...toMediaAsset(detail.asset, detail.usage),
      placements: detail.placements.map((placement) => ({
        pageId: placement.pageId,
        blockId: placement.blockId,
        kind: placement.kind,
      })),
      holds: detail.holds.map(toHold),
      variants: detail.variants.map(toVariant),
    };
    return result;
  });
}

function buildPreviewAccessHandler(deps: RpcDeps) {
  return base.previewAccess.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const detail = await getOwnedMediaAssetDetail(ctx.db, {
      assetId: input.assetId,
      userId: ctx.state.id,
    });
    if (detail === undefined || detail.asset.status !== "ready") {
      throw new AppError("NOT_FOUND", "Ready asset not found");
    }
    const requestedWidth = input.width ?? limits.media.previewWidth;
    const target =
      detail.variants.find((variant) => variant.width >= requestedWidth) ??
      detail.variants.at(-1);
    if (target === undefined) {
      throw new AppError("NOT_FOUND", "Ready asset has no preview variant");
    }
    const storage = requireStorage(deps);
    const access = await storage.createPreviewAccess({
      key: target.storageKey,
    });
    if (access.status === "not-configured") {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Media storage is unconfigured",
      );
    }
    if (access.status !== "ok") {
      throw new AppError("UPSTREAM_UNAVAILABLE", "Preview access failed");
    }
    return {
      url: access.value.url,
      expiresAt: access.value.expiresAt.toISOString(),
    };
  });
}

function replacementError(
  reason:
    | "asset_not_ready"
    | "deletion_claimed"
    | "not_found"
    | "placements_unmatched",
): AppError {
  if (reason === "not_found") {
    return new AppError("NOT_FOUND", "Asset not found");
  }
  if (reason === "asset_not_ready") {
    return new AppError("CONFLICT", "Replacement asset is not ready");
  }
  if (reason === "deletion_claimed") {
    return new AppError("CONFLICT", "Replacement asset is being deleted");
  }
  return new AppError(
    "CONFLICT",
    "Selected draft placements do not match the source asset",
  );
}

async function assertReplacementAssets(
  ctx: AuthenticatedSession,
  input: { readonly fromAssetId: string; readonly toAssetId: string },
): Promise<void> {
  const source = await findOwnedMediaAsset(ctx.db, {
    assetId: input.fromAssetId,
    userId: ctx.state.id,
  });
  if (source === undefined) {
    throw new AppError("NOT_FOUND", "Asset not found");
  }
  const target = await findOwnedMediaAsset(ctx.db, {
    assetId: input.toAssetId,
    userId: ctx.state.id,
  });
  if (target === undefined) {
    throw new AppError("NOT_FOUND", "Asset not found");
  }
  if (target.status !== "ready") {
    throw new AppError("CONFLICT", "Replacement asset is not ready");
  }
  if (target.deletionClaimedAt !== null) {
    throw new AppError("CONFLICT", "Replacement asset is being deleted");
  }
}

function buildReplacePlacementsHandler(deps: RpcDeps) {
  return base.replacePlacements.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    await assertReplacementAssets(ctx, {
      fromAssetId: input.fromAssetId,
      toAssetId: input.toAssetId,
    });
    const saved = await rewriteDraftBackupsForReplacement(deps, ctx, {
      fromAssetId: input.fromAssetId,
      toAssetId: input.toAssetId,
      placements: input.placements,
    });
    let result;
    try {
      result = await replaceOwnedMediaPlacements(ctx.db, {
        userId: ctx.state.id,
        fromAssetId: input.fromAssetId,
        toAssetId: input.toAssetId,
        placements: input.placements,
        now: ctx.now,
      });
    } catch (error) {
      await restoreDraftBackups(deps, ctx, saved);
      throw error;
    }
    if (!result.ok) {
      await restoreDraftBackups(deps, ctx, saved);
      throw replacementError(result.reason);
    }
    const detail = await getOwnedMediaAssetDetail(ctx.db, {
      assetId: result.asset.id,
      userId: ctx.state.id,
    });
    if (detail === undefined) {
      throw new AppError("NOT_FOUND", "Asset not found");
    }
    return {
      replaced: result.replaced,
      asset: toMediaAsset(detail.asset, detail.usage),
    };
  });
}

async function deleteClaimedAssetObjects(
  deps: RpcDeps,
  claimed: {
    readonly asset: MediaAssetRecord;
    readonly variants: readonly MediaVariantRecord[];
  },
): Promise<void> {
  const storage = deps.mediaStorage;
  if (storage === undefined || !storage.isConfigured()) {
    // Every asset row owns an upload key; refusing here keeps the row (and
    // its deletion claim released by the caller) so cleanup can retry later
    // instead of stranding stored bytes.
    throw new AppError("UPSTREAM_UNAVAILABLE", "Media storage is unconfigured");
  }
  const keys = [
    claimed.asset.uploadKey,
    ...(claimed.asset.originalKey === null ? [] : [claimed.asset.originalKey]),
    ...claimed.variants.map((variant) => variant.storageKey),
  ];
  for (const key of keys) {
    let removed: Awaited<ReturnType<MediaStorage["deleteObject"]>>;
    try {
      removed = await storage.deleteObject(key);
    } catch {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Stored media object could not be deleted",
      );
    }
    if (removed.status !== "deleted") {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Stored media object could not be deleted",
      );
    }
  }
}

function deletionError(
  reason: "not_found" | "held" | "referenced" | "already_claimed",
): AppError {
  if (reason === "not_found") {
    return new AppError("NOT_FOUND", "Asset not found");
  }
  if (reason === "held") {
    return new AppError("CONFLICT", "Asset is held by a working copy");
  }
  if (reason === "referenced") {
    return new AppError("CONFLICT", "Asset is still referenced");
  }
  return new AppError("CONFLICT", "Asset deletion is already claimed");
}

function buildDeleteHandler(deps: RpcDeps) {
  return base.delete.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const claimed = await claimOwnedMediaDeletion(ctx.db, {
      userId: ctx.state.id,
      assetId: input.assetId,
      now: ctx.now,
    });
    if (!claimed.ok) {
      throw deletionError(claimed.reason);
    }
    try {
      await deleteClaimedAssetObjects(deps, claimed);
      const finalized = await finalizeOwnedMediaDeletion(ctx.db, {
        userId: ctx.state.id,
        assetId: claimed.asset.id,
      });
      if (!finalized) {
        throw new AppError("NOT_FOUND", "Asset not found");
      }
    } catch (error) {
      await releaseOwnedMediaDeletionClaim(ctx.db, {
        userId: ctx.state.id,
        assetId: claimed.asset.id,
        now: ctx.now,
      });
      throw error;
    }
    deps.analytics?.trackAssetDeleted(ctx.state.id, claimed.asset.id);
    return { deleted: true };
  });
}

function buildAcquireHoldHandler(deps: RpcDeps) {
  return base.holds.acquire.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const result = await acquireOwnedMediaHold(ctx.db, {
      userId: ctx.state.id,
      assetId: input.assetId,
      scopeKind: input.scopeKind,
      scopeId: input.scopeId,
      now: ctx.now,
    });
    if (!result.ok) {
      if (result.reason === "not_found") {
        throw new AppError("NOT_FOUND", "Asset not found");
      }
      if (result.reason === "not_ready") {
        throw new AppError("CONFLICT", "Asset is not ready");
      }
      throw new AppError("CONFLICT", "Asset deletion has been claimed");
    }
    return toHold(result.hold);
  });
}

function buildReleaseHoldHandler(deps: RpcDeps) {
  return base.holds.release.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const result = await releaseOwnedMediaHold(ctx.db, {
      userId: ctx.state.id,
      holdId: input.holdId,
      mode: input.mode,
      now: ctx.now,
    });
    if (!result.ok) {
      throw new AppError("NOT_FOUND", "Active hold not found");
    }
    return { released: true };
  });
}

/** Media RPC handlers (T06.11, D228/D234/D238/D239/D240). */
export function buildMediaHandlers(deps: RpcDeps) {
  return {
    list: buildListHandler(deps),
    initUpload: buildInitUploadHandler(deps),
    confirmUpload: buildConfirmUploadHandler(deps),
    get: buildGetHandler(deps),
    previewAccess: buildPreviewAccessHandler(deps),
    replacePlacements: buildReplacePlacementsHandler(deps),
    delete: buildDeleteHandler(deps),
    holds: {
      acquire: buildAcquireHoldHandler(deps),
      release: buildReleaseHoldHandler(deps),
    },
  };
}
