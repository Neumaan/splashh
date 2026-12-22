import { AppError } from "@saas/errors";

import type { AuthenticatedSession, RpcDeps } from "../rpc/context";
import type { DraftBackupStorage } from "../storage/r2-drafts";

/**
 * Draft backup rewrite for explicit media replacement (T06.11, D238): only the
 * selected draft placements change to the new immutable asset; all other
 * blocks and placement fields stay untouched. Conditional writes preserve the
 * backup's etag, and a DB failure can restore the previous bytes.
 */

export interface ReplacementPlacement {
  readonly pageId: string;
  readonly blockId: string;
}

export interface SavedDraftRewrite {
  readonly pageId: string;
  readonly originalBytes: Uint8Array;
  readonly newEtag: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rewriteNode(
  node: unknown,
  blockIds: ReadonlySet<string>,
  fromAssetId: string,
  toAssetId: string,
): number {
  if (!isRecord(node)) {
    return 0;
  }
  let matched = 0;
  if (
    node["type"] === "image" &&
    typeof node["id"] === "string" &&
    blockIds.has(node["id"]) &&
    isRecord(node["data"]) &&
    node["data"]["assetId"] === fromAssetId
  ) {
    node["data"]["assetId"] = toAssetId;
    matched += 1;
  }
  if (Array.isArray(node["blocks"])) {
    for (const child of node["blocks"]) {
      matched += rewriteNode(child, blockIds, fromAssetId, toAssetId);
    }
  }
  if (Array.isArray(node["children"])) {
    for (const child of node["children"]) {
      matched += rewriteNode(child, blockIds, fromAssetId, toAssetId);
    }
  }
  return matched;
}

export function rewriteImageBlocks(
  document: unknown,
  blockIds: ReadonlySet<string>,
  fromAssetId: string,
  toAssetId: string,
): number {
  if (!isRecord(document) || !Array.isArray(document["blocks"])) {
    return 0;
  }
  let matched = 0;
  for (const block of document["blocks"]) {
    matched += rewriteNode(block, blockIds, fromAssetId, toAssetId);
  }
  return matched;
}

function parseDocument(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new AppError("UPSTREAM_UNAVAILABLE", "Draft backup is unreadable");
  }
}

async function rewriteOnePage(
  storage: DraftBackupStorage,
  ownerId: string,
  input: {
    readonly pageId: string;
    readonly blockIds: ReadonlySet<string>;
    readonly fromAssetId: string;
    readonly toAssetId: string;
  },
): Promise<SavedDraftRewrite | undefined> {
  const read = await storage.readDraftBackup({
    ownerId,
    pageId: input.pageId,
  });
  if (read.status === "absent" || read.status === "not-configured") {
    return undefined;
  }
  if (read.status === "read-failed") {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Draft backup could not be read",
    );
  }
  const document = parseDocument(read.bytes);
  const matched = rewriteImageBlocks(
    document,
    input.blockIds,
    input.fromAssetId,
    input.toAssetId,
  );
  if (matched === 0) {
    return undefined;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(document));
  const saved = await storage.saveDraftBackup({
    ownerId,
    pageId: input.pageId,
    body: bytes,
    baseEtag: read.etag,
  });
  if (!saved.ok) {
    throw new AppError(
      saved.reason === "conflict" ? "CONFLICT" : "UPSTREAM_UNAVAILABLE",
      "Draft backup could not be updated for replacement",
    );
  }
  return {
    pageId: input.pageId,
    originalBytes: read.bytes,
    newEtag: saved.etag,
  };
}

export async function rewriteDraftBackupsForReplacement(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  input: {
    readonly fromAssetId: string;
    readonly toAssetId: string;
    readonly placements: readonly ReplacementPlacement[];
  },
): Promise<readonly SavedDraftRewrite[]> {
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return [];
  }
  const byPage = new Map<string, Set<string>>();
  for (const placement of input.placements) {
    const set = byPage.get(placement.pageId) ?? new Set<string>();
    set.add(placement.blockId);
    byPage.set(placement.pageId, set);
  }
  const saved: SavedDraftRewrite[] = [];
  try {
    for (const [pageId, blockIds] of byPage) {
      const result = await rewriteOnePage(storage, ctx.state.id, {
        pageId,
        blockIds,
        fromAssetId: input.fromAssetId,
        toAssetId: input.toAssetId,
      });
      if (result !== undefined) {
        saved.push(result);
      }
    }
  } catch (error) {
    await restoreDraftBackups(deps, ctx, saved);
    throw error;
  }
  return saved;
}

export async function restoreDraftBackups(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  saved: readonly SavedDraftRewrite[],
): Promise<void> {
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return;
  }
  for (const entry of saved) {
    const restored = await storage.saveDraftBackup({
      ownerId: ctx.state.id,
      pageId: entry.pageId,
      body: entry.originalBytes,
      baseEtag: entry.newEtag,
    });
    if (!restored.ok) {
      deps.logger?.warn({
        event: "media.replacement_backup_restore_failed",
        pageId: entry.pageId,
      });
    }
  }
}
