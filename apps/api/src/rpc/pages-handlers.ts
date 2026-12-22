import type { PageDocument, PageSummary } from "@saas/api-contract";
import { contract } from "@saas/api-contract";
import { validateSlug } from "@saas/config/routes";
import {
  createOwnedPage,
  deleteOwnedPagePermanently,
  duplicateOwnedPage,
  findOwnedPageById,
  hasLiveMediaReference,
  listOwnedPages,
  listPageLiveMediaAssetIds,
  releasePageMediaHolds,
  updateOwnedPageTitle,
  upsertDraftMediaPlacement,
  type PageMetadata,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";
import { newUuidv7 } from "@saas/security";

import {
  copyPageDocumentForDuplicate,
  emptyPageDocument,
  serializePageDocument,
} from "../pages/page-document-copy";
import {
  requireActiveSession,
  type AuthenticatedSession,
  type RpcContext,
  type RpcDeps,
} from "./context";

const base = implement(contract).$context<RpcContext>();

type PageClaimFailure = "taken" | "cooldown" | "invalid_title" | "not_found";

function pageClaimError(reason: PageClaimFailure): AppError {
  if (reason === "invalid_title") {
    return new AppError("VALIDATION_FAILED", "Invalid page title");
  }
  if (reason === "not_found") {
    return new AppError("NOT_FOUND", "Page not found");
  }
  return new AppError("CONFLICT", `Slug unavailable: ${reason}`);
}

function toPageSummary(page: PageMetadata): PageSummary {
  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    status: page.status,
    publishedAt: page.publishedAt?.toISOString() ?? null,
    createdAt: page.createdAt.toISOString(),
    updatedAt: page.updatedAt.toISOString(),
  };
}

async function readOwnedPageSummary(
  ctx: AuthenticatedSession,
  pageId: string,
): Promise<PageSummary> {
  const page = await findOwnedPageById(ctx.db, {
    pageId,
    userId: ctx.state.id,
  });
  if (page === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  return toPageSummary(page);
}

function normalizeSlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  const local = validateSlug(normalized);
  if (!local.valid) {
    throw new AppError("VALIDATION_FAILED", `Invalid slug: ${local.reason}`);
  }
  return normalized;
}

/**
 * Reads the source page's copyable document (D234: the current working draft
 * where available). No published snapshot store exists yet in this codebase,
 * so absent, unreadable and unconfigured sources fall back to an empty strict
 * v1 document — the documented stand-in until Spec 7 owns published content.
 */
async function readCopyableDocument(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
): Promise<unknown> {
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return emptyPageDocument();
  }
  const read = await storage.readDraftBackup({
    ownerId: ctx.state.id,
    pageId,
  });
  if (read.status !== "present") {
    if (read.status === "read-failed") {
      deps.logger?.warn({
        event: "pages.duplicate_source_read_failed",
        pageId,
      });
    }
    return emptyPageDocument();
  }
  try {
    return JSON.parse(new TextDecoder().decode(read.bytes));
  } catch {
    deps.logger?.warn({
      event: "pages.duplicate_source_unreadable",
      pageId,
    });
    return emptyPageDocument();
  }
}

/**
 * Stores the copied document as the new page's first draft backup, writing it
 * before the row claims the slug so a definitive backup failure leaves no
 * half-created page behind. Unconfigured R2 skips the backup: the new page
 * simply starts from an empty local working draft (D231 local-first editing).
 */
async function saveDuplicateDraftBackup(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
  document: unknown,
): Promise<PageDocument> {
  const copy = copyPageDocumentForDuplicate(document) ?? emptyPageDocument();
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return copy;
  }
  const saved = await storage.saveDraftBackup({
    ownerId: ctx.state.id,
    pageId,
    body: serializePageDocument(copy),
  });
  if (!saved.ok) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Duplicate draft could not be backed up",
    );
  }
  return copy;
}

interface ImagePlacementInput {
  readonly blockId: string;
  readonly assetId: string;
}

function imagePlacementOf(node: object): ImagePlacementInput | undefined {
  if (
    !("type" in node) ||
    node.type !== "image" ||
    !("id" in node) ||
    typeof node.id !== "string" ||
    !("data" in node) ||
    typeof node.data !== "object" ||
    node.data === null ||
    !("assetId" in node.data) ||
    typeof node.data.assetId !== "string"
  ) {
    return undefined;
  }
  return { blockId: node.id, assetId: node.data.assetId };
}

function collectImagePlacementNodes(
  nodes: unknown,
  placements: ImagePlacementInput[],
): void {
  if (!Array.isArray(nodes)) {
    return;
  }
  for (const node of nodes) {
    if (typeof node !== "object" || node === null) {
      continue;
    }
    const placement = imagePlacementOf(node);
    if (placement !== undefined) {
      placements.push(placement);
    }
    if ("blocks" in node) {
      collectImagePlacementNodes(node.blocks, placements);
    }
    if ("children" in node) {
      collectImagePlacementNodes(node.children, placements);
    }
  }
}

function collectImagePlacements(
  document: unknown,
): readonly ImagePlacementInput[] {
  const placements: ImagePlacementInput[] = [];
  if (
    typeof document === "object" &&
    document !== null &&
    "blocks" in document
  ) {
    collectImagePlacementNodes(document.blocks, placements);
  }
  return placements;
}

async function registerDuplicateDraftPlacements(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
  document: unknown,
): Promise<void> {
  for (const placement of collectImagePlacements(document)) {
    const outcome = await upsertDraftMediaPlacement(ctx.db, {
      userId: ctx.state.id,
      assetId: placement.assetId,
      pageId,
      blockId: placement.blockId,
      now: ctx.now,
    });
    if (!outcome.ok) {
      deps.logger?.warn({
        event: "pages.duplicate_media_placement_skipped",
        pageId,
        reason: outcome.reason,
      });
    }
  }
}

/** Best-effort removal of a draft backup: the row is already gone when called. */
async function removeDraftBackup(
  deps: RpcDeps,
  ownerId: string,
  pageId: string,
): Promise<void> {
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return;
  }
  const removed = await storage.deleteDraftBackup({ ownerId, pageId });
  if (removed.status === "failed") {
    deps.logger?.warn({
      event: "pages.draft_backup_removal_failed",
      pageId,
    });
  }
}

function buildListHandler(deps: RpcDeps) {
  return base.pages.list.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const result = await listOwnedPages(ctx.db, {
      userId: ctx.state.id,
      search: input.search,
      cursor: input.cursor,
    });
    if (!result.ok) {
      throw new AppError("VALIDATION_FAILED", "Invalid pages cursor");
    }
    return {
      pages: result.pages.map(toPageSummary),
      nextCursor: result.nextCursor,
    };
  });
}

function buildCreateHandler(deps: RpcDeps) {
  return base.pages.create.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const slug = normalizeSlug(input.slug);
    const created = await createOwnedPage(ctx.db, {
      userId: ctx.state.id,
      title: input.title,
      slug,
      now: ctx.now,
    });
    if (!created.ok) {
      throw pageClaimError(created.reason);
    }
    deps.analytics?.trackPageCreated(ctx.state.id, created.pageId);
    return readOwnedPageSummary(ctx, created.pageId);
  });
}

function buildRenameTitleHandler(deps: RpcDeps) {
  return base.pages.renameTitle.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const renamed = await updateOwnedPageTitle(ctx.db, {
      pageId: input.pageId,
      userId: ctx.state.id,
      title: input.title,
      now: ctx.now,
    });
    if (!renamed.ok) {
      throw pageClaimError(renamed.reason);
    }
    deps.analytics?.trackPageRenamed(ctx.state.id, input.pageId);
    return readOwnedPageSummary(ctx, input.pageId);
  });
}

function buildDuplicateHandler(deps: RpcDeps) {
  return base.pages.duplicate.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const slug = normalizeSlug(input.slug);
    const source = await findOwnedPageById(ctx.db, {
      pageId: input.sourcePageId,
      userId: ctx.state.id,
    });
    if (source === undefined) {
      throw new AppError("NOT_FOUND", "Source page not found");
    }

    const sourceDocument = await readCopyableDocument(deps, ctx, source.id);
    const newPageId = newUuidv7();
    const duplicateDocument = await saveDuplicateDraftBackup(
      deps,
      ctx,
      newPageId,
      sourceDocument,
    );

    const duplicated = await duplicateOwnedPage(ctx.db, {
      sourcePageId: source.id,
      userId: ctx.state.id,
      title: input.title,
      slug,
      pageId: newPageId,
      now: ctx.now,
    });
    if (!duplicated.ok) {
      await removeDraftBackup(deps, ctx.state.id, newPageId);
      throw pageClaimError(duplicated.reason);
    }
    await registerDuplicateDraftPlacements(
      deps,
      ctx,
      duplicated.pageId,
      duplicateDocument,
    );
    deps.analytics?.trackPageDuplicated(
      ctx.state.id,
      duplicated.pageId,
      source.id,
    );
    return readOwnedPageSummary(ctx, duplicated.pageId);
  });
}

async function purgeDeletedPageCaches(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  slug: string,
  liveAssetIds: readonly string[],
): Promise<void> {
  const lostAssetIds: string[] = [];
  for (const assetId of liveAssetIds) {
    const stillReferenced = await hasLiveMediaReference(ctx.db, {
      userId: ctx.state.id,
      assetId,
    });
    if (!stillReferenced) {
      lostAssetIds.push(assetId);
    }
  }
  if (
    lostAssetIds.length > 0 &&
    deps.cachePurger?.purgeMediaAssets !== undefined
  ) {
    await deps.cachePurger.purgeMediaAssets(lostAssetIds, [slug]);
    return;
  }
  await deps.cachePurger?.purgeSlug(slug);
}

function buildDeleteHandler(deps: RpcDeps) {
  return base.pages.delete.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const page = await findOwnedPageById(ctx.db, {
      pageId: input.pageId,
      userId: ctx.state.id,
    });
    if (page === undefined) {
      throw new AppError("NOT_FOUND", "Page not found");
    }
    if (input.confirmSlug !== page.slug) {
      throw new AppError(
        "CONFLICT",
        "Typed confirmation does not match the page address",
      );
    }
    const liveAssetIds = await listPageLiveMediaAssetIds(ctx.db, {
      userId: ctx.state.id,
      pageId: page.id,
    });
    const released = await deleteOwnedPagePermanently(ctx.db, {
      pageId: page.id,
      userId: ctx.state.id,
      now: ctx.now,
    });
    if (released === undefined) {
      throw new AppError("NOT_FOUND", "Page not found");
    }
    await releasePageMediaHolds(ctx.db, {
      userId: ctx.state.id,
      pageId: page.id,
      now: ctx.now,
    });
    await removeDraftBackup(deps, ctx.state.id, page.id);
    await purgeDeletedPageCaches(deps, ctx, released, liveAssetIds);
    deps.analytics?.trackPageDeleted(ctx.state.id, page.id);
    return { deleted: true };
  });
}

/**
 * Pages management RPC (T06.02, D234): owner-scoped list, create and duplicate
 * with atomic title+slug claims, dashboard-only title rename, and permanent
 * deletion behind the typed current-slug confirmation (D212). Pages are
 * unlimited (D76): no quota check and no plan-metering anywhere in the flow.
 */
export function buildPagesHandlers(deps: RpcDeps) {
  return {
    list: buildListHandler(deps),
    create: buildCreateHandler(deps),
    renameTitle: buildRenameTitleHandler(deps),
    duplicate: buildDuplicateHandler(deps),
    delete: buildDeleteHandler(deps),
  };
}
