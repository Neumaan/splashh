import {
  collectThemeSnapshotAssetIds,
  themesContract,
  themeSnapshotDocumentSchema,
  type ThemeSnapshotView,
  type ThemesSaveInput,
  type ThemesSaveOutput,
} from "@saas/api-contract";
import type { PlatformDb } from "@saas/db";
import {
  createThemeSnapshot,
  deleteThemeSnapshot,
  getThemeSnapshot,
  listThemeSnapshots,
  replaceThemeSnapshot,
  type ThemeSnapshotListItem,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import { requireActiveSession, type RpcContext, type RpcDeps } from "./context";

const base = implement(themesContract).$context<RpcContext>();

function toSnapshotView(item: ThemeSnapshotListItem): ThemeSnapshotView {
  const theme = themeSnapshotDocumentSchema.safeParse(item.snapshot.theme);
  if (!theme.success) {
    throw new AppError("INTERNAL", "Stored theme snapshot is not valid");
  }
  return {
    id: item.snapshot.id,
    name: item.snapshot.name,
    theme: theme.data,
    assets: [...item.assets],
    updatedAt: item.snapshot.updatedAt.toISOString(),
  };
}

/**
 * Theme snapshot RPC handlers (T08.01, CUS-01): owner-scoped private named
 * copies of a page theme's appearance and block-type defaults. Saves under a
 * taken name return the explicit `name_taken` outcome so the client offers
 * Replace or Save as new; asset references are rechecked ready before any
 * snapshot row is written, and deleting releases only the snapshot's own
 * references. No linked updates, no public sharing.
 */
/** One save: create, or the explicit replace of a chosen snapshot (CUS-01). */
async function saveThemeSnapshot(
  db: PlatformDb,
  userId: string,
  input: ThemesSaveInput,
  now: Date,
): Promise<ThemesSaveOutput> {
  const assetIds = collectThemeSnapshotAssetIds(input.theme);
  const outcome =
    input.operation === "create"
      ? await createThemeSnapshot(db, {
          userId,
          name: input.name,
          theme: input.theme,
          assetIds,
          now,
        })
      : await replaceThemeSnapshot(db, {
          userId,
          themeSnapshotId: input.themeId,
          name: input.name,
          theme: input.theme,
          assetIds,
          now,
        });
  if (outcome.ok) {
    const item = await getThemeSnapshot(db, {
      userId,
      themeSnapshotId: outcome.snapshot.id,
    });
    if (item === undefined) {
      throw new AppError("INTERNAL", "Saved theme snapshot vanished");
    }
    return { status: "saved", snapshot: toSnapshotView(item) };
  }
  switch (outcome.reason) {
    case "name_taken":
      return { status: "name_taken", name: input.name };
    case "quota_exceeded":
      return { status: "quota_exceeded" };
    case "not_found":
      throw new AppError("NOT_FOUND", "Theme snapshot not found");
    default:
      // The remaining reasons are the asset refusals.
      return { status: "asset_unavailable", assetId: outcome.assetId };
  }
}

export function buildThemesHandlers(deps: RpcDeps) {
  return {
    list: base.list.handler(async ({ context }) => {
      const ctx = await requireActiveSession(deps, context);
      const items = await listThemeSnapshots(ctx.db, {
        userId: ctx.state.id,
      });
      return { snapshots: items.map(toSnapshotView) };
    }),

    get: base.get.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const item = await getThemeSnapshot(ctx.db, {
        userId: ctx.state.id,
        themeSnapshotId: input.themeId,
      });
      if (item === undefined) {
        throw new AppError("NOT_FOUND", "Theme snapshot not found");
      }
      return toSnapshotView(item);
    }),

    save: base.save.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      return saveThemeSnapshot(
        ctx.db,
        ctx.state.id,
        input,
        new Date(deps.nowMs()),
      );
    }),

    delete: base.delete.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const outcome = await deleteThemeSnapshot(ctx.db, {
        userId: ctx.state.id,
        themeSnapshotId: input.themeId,
      });
      if (!outcome.ok) {
        throw new AppError("NOT_FOUND", "Theme snapshot not found");
      }
      return { deleted: true };
    }),
  };
}
