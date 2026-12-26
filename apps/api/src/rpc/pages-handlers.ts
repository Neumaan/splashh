import {
  pageDocumentV1DraftSchema,
  type PageDocument,
  type PageSummary,
} from "@saas/api-contract";
import { contract } from "@saas/api-contract";
import { validateSlug } from "@saas/config/routes";
import {
  createOwnedPage,
  deleteOwnedPagePermanently,
  duplicateOwnedPage,
  findOwnedPageById,
  findOwnedPagePublishedDocument,
  listOwnedPages,
  listPageLiveMediaAssetIds,
  updateOwnedPageTitle,
  upsertDraftMediaPlacement,
  type PageMetadata,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";
import { newUuidv7 } from "@saas/security";

import { scheduleDraftCacheRefresh } from "../cache/drafts";
import {
  purgeLostLiveMediaReferences,
  warnIncompletePurge,
} from "../media/access";
import { collectImagePlacements } from "../media/placements";
import {
  copyPageDocumentForDuplicate,
  emptyPageDocument,
  serializePageDocument,
} from "../pages/page-document-copy";
import {
  collectDocumentWebDestinations,
  uniqueDestinations,
} from "../publish/destinations";
import { requireOwnedDraftTarget } from "./owned-page";
import { buildPublishHandlers } from "./publish-handlers";
import { buildReviewPublishHandler } from "./publish-review-handlers";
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
 * where available, otherwise the immutable published revision). Absent,
 * unreadable and unconfigured draft sources fall back to the live snapshot,
 * then to the strict empty v1 document.
 */
async function readCopyableDocument(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
): Promise<unknown> {
  const publishedFallback = async (): Promise<unknown> =>
    (await findOwnedPagePublishedDocument(ctx.db, {
      userId: ctx.state.id,
      pageId,
    })) ?? emptyPageDocument();
  const storage = deps.draftBackupStorage;
  if (storage === undefined) {
    return publishedFallback();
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
    return publishedFallback();
  }
  try {
    return JSON.parse(new TextDecoder().decode(read.bytes));
  } catch {
    deps.logger?.warn({
      event: "pages.duplicate_source_unreadable",
      pageId,
    });
    return publishedFallback();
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

async function registerDuplicateDraftPlacements(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
  document: unknown,
): Promise<void> {
  for (const placement of collectImagePlacements(document)) {
    if (placement.blockId === undefined) {
      continue;
    }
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
    await removeDraftBackup(deps, ctx.state.id, page.id);
    const releasedPurge = await purgeLostLiveMediaReferences(ctx.db, {
      userId: ctx.state.id,
      assetIds: liveAssetIds,
      pageSlugs: [released],
      cachePurger: deps.cachePurger,
    });
    warnIncompletePurge(deps.logger, {
      event: "pages.delete_purge_incomplete",
      pageId: page.id,
      purge: releasedPurge.purge,
    });
    deps.analytics?.trackPageDeleted(ctx.state.id, page.id);
    return { deleted: true };
  });
}

function parseStoredDraft(
  bytes: Uint8Array,
): ReturnType<typeof pageDocumentV1DraftSchema.safeParse> {
  try {
    const decoded: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return pageDocumentV1DraftSchema.safeParse(decoded);
  } catch {
    return pageDocumentV1DraftSchema.safeParse(undefined);
  }
}

function buildGetDraftHandler(deps: RpcDeps) {
  return base.pages.getDraft.handler(async ({ input, context }) => {
    const { ctx, page } = await requireOwnedDraftTarget(
      deps,
      context,
      input.pageId,
    );
    const storage = deps.draftBackupStorage;
    if (storage === undefined) {
      return { status: "unavailable", reason: "not-configured" } as const;
    }
    const read = await storage.readDraftBackup({
      ownerId: ctx.state.id,
      pageId: page.id,
    });
    if (read.status === "absent") {
      return { status: "absent" } as const;
    }
    if (read.status !== "present") {
      if (read.status === "read-failed") {
        deps.logger?.warn({
          event: "pages.draft_read_failed",
          pageId: page.id,
        });
        return { status: "unavailable", reason: "read-failed" } as const;
      }
      return { status: "unavailable", reason: "not-configured" } as const;
    }
    const parsed = parseStoredDraft(read.bytes);
    if (!parsed.success) {
      deps.logger?.warn({ event: "pages.draft_unreadable", pageId: page.id });
      return { status: "unavailable", reason: "unreadable" } as const;
    }
    return {
      status: "present",
      document: parsed.data,
      etag: read.etag,
    } as const;
  });
}

async function syncSavedDraftSafety(
  deps: RpcDeps,
  ctx: AuthenticatedSession,
  pageId: string,
  document: PageDocument,
): Promise<void> {
  if (deps.linkSafety === undefined) {
    return;
  }
  const destinations = uniqueDestinations(
    collectDocumentWebDestinations(document, ctx.now, {
      includeHidden: true,
    }),
  );
  try {
    await deps.linkSafety.syncDraftDestinations({
      userId: ctx.state.id,
      pageId,
      destinations,
      now: ctx.now,
    });
  } catch (error) {
    deps.logger?.warn({
      event: "pages.draft_safety_sync_failed",
      pageId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function buildSaveDraftHandler(deps: RpcDeps) {
  return base.pages.saveDraft.handler(async ({ input, context }) => {
    const { ctx, page } = await requireOwnedDraftTarget(
      deps,
      context,
      input.pageId,
    );
    const storage = deps.draftBackupStorage;
    if (storage === undefined) {
      return { status: "unavailable", reason: "not-configured" } as const;
    }
    const validated = pageDocumentV1DraftSchema.safeParse(input.document);
    if (!validated.success) {
      throw new AppError("VALIDATION_FAILED", "Invalid draft document");
    }
    const saved = await storage.saveDraftBackup({
      ownerId: ctx.state.id,
      pageId: page.id,
      body: serializePageDocument(validated.data),
      baseEtag: input.baseEtag,
    });
    if (!saved.ok) {
      if (saved.reason === "conflict") {
        return { status: "conflict" } as const;
      }
      if (saved.reason === "ambiguous") {
        deps.logger?.warn({
          event: "pages.draft_save_ambiguous",
          pageId: page.id,
        });
        return { status: "unavailable", reason: "ambiguous" } as const;
      }
      return { status: "unavailable", reason: "not-configured" } as const;
    }
    deps.analytics?.trackPageDraftSaved(ctx.state.id, page.id);
    await syncSavedDraftSafety(deps, ctx, page.id, validated.data);
    scheduleDraftCacheRefresh(
      deps.draftCache,
      {
        ownerId: ctx.state.id,
        pageId: page.id,
        etag: saved.etag,
        document: validated.data,
      },
      deps.logger,
    );
    return {
      status: "saved",
      etag: saved.etag,
      verified: saved.verified,
    } as const;
  });
}

/**
 * Pages management RPC (T06.02, D234) and draft backup RPC (T06.03, D231):
 * owner-scoped list, create and duplicate with atomic title+slug claims,
 * dashboard-only title rename, permanent deletion behind the typed
 * current-slug confirmation (D212), conditional private-R2 draft backup
 * reads/writes carrying validated draft JSON only (D232), and the strict
 * server-side publish review of the current working state (T06.12). Pages
 * are unlimited (D76): no quota check and no plan-metering anywhere in the
 * flow.
 */
export function buildPagesHandlers(deps: RpcDeps) {
  const publish = buildPublishHandlers(deps);
  return {
    list: buildListHandler(deps),
    create: buildCreateHandler(deps),
    renameTitle: buildRenameTitleHandler(deps),
    duplicate: buildDuplicateHandler(deps),
    delete: buildDeleteHandler(deps),
    getDraft: buildGetDraftHandler(deps),
    saveDraft: buildSaveDraftHandler(deps),
    reviewPublish: buildReviewPublishHandler(deps),
    ...publish,
  };
}
