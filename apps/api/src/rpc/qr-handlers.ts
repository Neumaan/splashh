import { qrContract } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { qr, type QrFormat } from "@saas/config/qr";
import { findOwnedShortLinkForBlock } from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import {
  createQrService,
  profileQrPayload,
  qrFilename,
  shortLinkQrPayload,
  type QrService,
} from "../qr/service";
import type { RpcContext, RpcDeps } from "./context";
import { requireOwnedDraftTarget } from "./owned-page";

const base = implement(qrContract).$context<RpcContext>();

function boundedFilename(baseName: string, format: QrFormat): string {
  const suffix = `.${format}`;
  const maxBase = limits.qr.filenameMaxChars - suffix.length;
  if (maxBase < 1) {
    throw new AppError("INTERNAL", "QR filename limit is too small");
  }
  return qrFilename(baseName.slice(0, maxBase), format);
}

function resolveQrService(deps: RpcDeps): QrService {
  return deps.qr ?? createQrService({ nowMs: deps.nowMs });
}

/**
 * QR export RPC handlers (T07.07): owner-authenticated profile and stable
 * short-link QR generation. Missing links stay unpublished/direct and return
 * `NOT_FOUND` rather than fabricating a code.
 */
export function buildQrHandlers(deps: RpcDeps) {
  const service = resolveQrService(deps);

  return {
    profile: base.profile.handler(async ({ input, context }) => {
      const { page } = await requireOwnedDraftTarget(
        deps,
        context,
        input.pageId,
      );
      const format = input.format ?? qr.defaultFormat;
      return service.render({
        payload: profileQrPayload(page.slug),
        filename: boundedFilename(`page-${page.slug}-qr`, format),
        format: input.format,
        sizePx: input.sizePx,
      });
    }),
    link: base.link.handler(async ({ input, context }) => {
      const { ctx } = await requireOwnedDraftTarget(
        deps,
        context,
        input.pageId,
      );
      const link = await findOwnedShortLinkForBlock(ctx.db, {
        userId: ctx.state.id,
        pageId: input.pageId,
        blockId: input.blockId,
      });
      if (link === undefined) {
        throw new AppError(
          "NOT_FOUND",
          "Short link is unavailable until the page is published",
        );
      }
      const format = input.format ?? qr.defaultFormat;
      return service.render({
        payload: shortLinkQrPayload(link.code),
        filename: boundedFilename(`link-${link.code}-qr`, format),
        format: input.format,
        sizePx: input.sizePx,
      });
    }),
  };
}
