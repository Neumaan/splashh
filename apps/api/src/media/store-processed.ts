import type { MediaVariantInput } from "@saas/db";

import type { ProcessedImage } from "./image";
import {
  mediaOriginalKey,
  mediaSanitizedFontKey,
  mediaVariantKey,
  type MediaStorage,
} from "../storage/r2-media";

/**
 * Shared T06.11 image-object storage for uploaded and fetched images. It writes
 * the original followed by each processed WebP variant into private media
 * storage and reports which keys were already stored on failure so the caller
 * can clean up without removing live objects it did not write.
 */

export type StoreProcessedStage = "original" | "variant";

export type StoreProcessedOutcome =
  | {
      readonly ok: true;
      readonly originalKey: string;
      readonly variants: readonly MediaVariantInput[];
      readonly storedKeys: readonly string[];
    }
  | {
      readonly ok: false;
      readonly stage: StoreProcessedStage;
      readonly storedKeys: readonly string[];
    };

export async function storeProcessedImageObjects(
  storage: MediaStorage,
  ownerId: string,
  assetId: string,
  processed: ProcessedImage,
  bytes: Uint8Array,
): Promise<StoreProcessedOutcome> {
  const storedKeys: string[] = [];
  const originalKey = mediaOriginalKey(ownerId, assetId);
  const originalPut = await storage
    .putObject({
      key: originalKey,
      bytes,
      contentType: processed.contentType,
    })
    .catch(() => ({ status: "failed" as const }));
  if (originalPut.status !== "stored") {
    return { ok: false, stage: "original", storedKeys };
  }
  storedKeys.push(originalKey);
  const variants: MediaVariantInput[] = [];
  for (const variant of processed.variants) {
    const storageKey = mediaVariantKey(ownerId, assetId, variant.width);
    const put = await storage
      .putObject({
        key: storageKey,
        bytes: variant.bytes,
        contentType: "image/webp",
      })
      .catch(() => ({ status: "failed" as const }));
    if (put.status !== "stored") {
      return { ok: false, stage: "variant", storedKeys };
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
  return { ok: true, originalKey, variants, storedKeys };
}

export type StoreSanitizedFontOutcome =
  | {
      readonly ok: true;
      readonly sanitizedKey: string;
      readonly storedKeys: readonly string[];
    }
  | { readonly ok: false; readonly storedKeys: readonly string[] };

/**
 * T08.03 font-object storage: the sanitized rebuilt WOFF2 is the only object
 * a font asset retains — the original upload is never stored, so nothing but
 * the validated rebuild can ever be delivered.
 */
export async function storeSanitizedFontObject(
  storage: MediaStorage,
  ownerId: string,
  assetId: string,
  sanitized: Uint8Array,
): Promise<StoreSanitizedFontOutcome> {
  const sanitizedKey = mediaSanitizedFontKey(ownerId, assetId);
  const put = await storage
    .putObject({
      key: sanitizedKey,
      bytes: sanitized,
      contentType: "font/woff2",
    })
    .catch(() => ({ status: "failed" as const }));
  if (put.status !== "stored") {
    return { ok: false, storedKeys: [] };
  }
  return { ok: true, sanitizedKey, storedKeys: [sanitizedKey] };
}
