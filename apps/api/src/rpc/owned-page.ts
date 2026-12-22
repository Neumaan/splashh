import { findOwnedPageById, type PageMetadata } from "@saas/db";
import { AppError } from "@saas/errors";

import {
  requireActiveSession,
  type AuthenticatedSession,
  type RpcContext,
  type RpcDeps,
} from "./context";

/**
 * The shared owner-scoped page lookup the draft and publish-review procedures
 * open with (D231, T06.03, T06.12): the active session plus the page row the
 * caller owns, or `NOT_FOUND` for anyone else's page.
 */
export async function requireOwnedDraftTarget(
  deps: RpcDeps,
  context: RpcContext,
  pageId: string,
): Promise<{ ctx: AuthenticatedSession; page: PageMetadata }> {
  const ctx = await requireActiveSession(deps, context);
  const page = await findOwnedPageById(ctx.db, {
    pageId,
    userId: ctx.state.id,
  });
  if (page === undefined) {
    throw new AppError("NOT_FOUND", "Page not found");
  }
  return { ctx, page };
}
