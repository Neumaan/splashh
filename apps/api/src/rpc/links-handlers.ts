import { linksContract } from "@saas/api-contract";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import {
  createLinkPreviewService,
  type LinkPreviewGuardOptions,
  type LinkPreviewService,
} from "../links/service";
import type { LinkPreviewStore } from "../links/store";
import { requireActiveSession, type RpcContext, type RpcDeps } from "./context";

const base = implement(linksContract).$context<RpcContext>();

export interface LinkPreviewRpcDeps {
  readonly store: LinkPreviewStore | undefined;
  readonly guard: LinkPreviewGuardOptions | undefined;
}

function buildService(
  deps: RpcDeps,
  linkPreview: LinkPreviewRpcDeps,
): LinkPreviewService | undefined {
  if (linkPreview.store === undefined || deps.db === undefined) {
    return undefined;
  }
  return createLinkPreviewService({
    store: linkPreview.store,
    db: deps.db,
    storage: deps.mediaStorage,
    nowMs: deps.nowMs,
    logger: deps.logger,
    guard: linkPreview.guard,
  });
}

/** Link preview RPC handler (T07.04). */
export function buildLinksHandlers(deps: RpcDeps) {
  const service = buildService(deps, {
    store: deps.linkPreviewStore,
    guard: deps.linkPreviewGuard,
  });
  return {
    preview: base.preview.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      if (service === undefined) {
        throw new AppError(
          "UPSTREAM_UNAVAILABLE",
          "Link previews are unconfigured",
        );
      }
      return service.preview({
        ownerId: ctx.state.id,
        url: input.url,
        mode: input.mode,
      });
    }),
  };
}
