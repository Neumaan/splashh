import { findOwnedMediaAsset, type PlatformDb } from "@saas/db";
import { AppError } from "@saas/errors";

/**
 * Publish readiness seam (T06.11, D228/D238): every image placement in a
 * publish snapshot must reference an owned, ready asset before Publish may
 * succeed. Spec 8 calls this from its publish validation with the document's
 * image block asset IDs; unready or failed assets block Publish.
 */

export interface PublishMediaReadiness {
  readonly ok: boolean;
  readonly unreadyAssetIds: readonly string[];
}

export async function checkPublishMediaReadiness(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly assetIds: readonly string[];
  },
): Promise<PublishMediaReadiness> {
  const unique = [...new Set(input.assetIds)];
  const unready: string[] = [];
  for (const assetId of unique) {
    const asset = await findOwnedMediaAsset(db, {
      assetId,
      userId: input.userId,
    });
    if (asset === undefined || asset.status !== "ready") {
      unready.push(assetId);
    }
  }
  return { ok: unready.length === 0, unreadyAssetIds: unready };
}

export async function assertPublishMediaReady(
  db: PlatformDb,
  input: {
    readonly userId: string;
    readonly assetIds: readonly string[];
  },
): Promise<void> {
  const readiness = await checkPublishMediaReadiness(db, input);
  if (!readiness.ok) {
    throw new AppError(
      "VALIDATION_FAILED",
      `Publish requires ready images (${String(readiness.unreadyAssetIds.length)} unresolved)`,
    );
  }
}

/** Minimal structural document reader for Spec 8 handoff. */
export function collectImageAssetIds(document: unknown): readonly string[] {
  if (typeof document !== "object" || document === null) {
    return [];
  }
  const blocks =
    "blocks" in document && Array.isArray(document.blocks)
      ? document.blocks
      : [];
  const ids: string[] = [];
  collectFromNodes(blocks, ids);
  return ids;
}

function collectFromNodes(nodes: readonly unknown[], ids: string[]): void {
  for (const node of nodes) {
    if (typeof node !== "object" || node === null) {
      continue;
    }
    if ("type" in node && node.type === "image" && "data" in node) {
      const data = node.data;
      if (
        typeof data === "object" &&
        data !== null &&
        "assetId" in data &&
        typeof data.assetId === "string"
      ) {
        ids.push(data.assetId);
      }
    }
    if ("children" in node && Array.isArray(node.children)) {
      collectFromNodes(node.children, ids);
    }
    if ("blocks" in node && Array.isArray(node.blocks)) {
      collectFromNodes(node.blocks, ids);
    }
  }
}
