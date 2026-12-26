import { contract } from "@saas/api-contract";
import { requireRole } from "@saas/auth";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import {
  collectDocumentWebDestinations,
  uniqueDestinations,
} from "../publish/destinations";
import {
  requireActiveSession,
  type AuthenticatedSession,
  type RpcContext,
  type RpcDeps,
} from "./context";
import type { LinkSafetyService } from "../safety/service";

const base = implement(contract).$context<RpcContext>();

function requireSafetyService(deps: RpcDeps): LinkSafetyService {
  if (deps.linkSafety === undefined) {
    throw new AppError("INTERNAL", "Link safety service not configured");
  }
  return deps.linkSafety;
}

function actorOf(ctx: AuthenticatedSession) {
  return {
    id: ctx.state.id,
    role: ctx.state.role,
    twoFactorEnabled: ctx.state.twoFactorEnabled,
  };
}

function buildCheckDestinationsHandler(deps: RpcDeps) {
  return base.safety.checkPageDestinations.handler(
    async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const safety = requireSafetyService(deps);
      const extracted =
        input.document !== undefined
          ? uniqueDestinations(
              collectDocumentWebDestinations(input.document, ctx.now, {
                includeHidden: true,
              }),
            )
          : [];
      const destinations = [
        ...new Set([...(input.destinations ?? []), ...extracted]),
      ];
      const items = await safety.checkPageDestinations({
        userId: ctx.state.id,
        pageId: input.pageId,
        destinations,
        now: ctx.now,
      });
      return { pageId: input.pageId, items: [...items] };
    },
  );
}

function buildGetPageStatusHandler(deps: RpcDeps) {
  return base.safety.getPageStatus.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const safety = requireSafetyService(deps);
    const items = await safety.getPageStatus({
      userId: ctx.state.id,
      pageId: input.pageId,
      now: ctx.now,
    });
    return { pageId: input.pageId, items: [...items] };
  });
}

function buildSubmitAppealHandler(deps: RpcDeps) {
  return base.safety.submitAppeal.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context);
    const safety = requireSafetyService(deps);
    return safety.submitAppeal({
      userId: ctx.state.id,
      pageId: input.pageId,
      blockId: input.blockId,
      destination: input.destination,
      flagId: input.flagId,
      note: input.note,
      now: ctx.now,
    });
  });
}

function buildListAppealsHandler(deps: RpcDeps) {
  return base.safety.listAppeals.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context, {
      requireFresh: true,
    });
    requireRole(actorOf(ctx), "abuseReport", "read");
    return requireSafetyService(deps).listAppeals({
      status: input.status,
      cursor: input.cursor,
    });
  });
}

function buildReviewAppealHandler(deps: RpcDeps) {
  return base.safety.reviewAppeal.handler(async ({ input, context }) => {
    const ctx = await requireActiveSession(deps, context, {
      requireFresh: true,
    });
    requireRole(actorOf(ctx), "abuseReport", "review");
    return requireSafetyService(deps).reviewAppeal({
      reviewerUserId: ctx.state.id,
      appealId: input.appealId,
      flagId: input.flagId,
      destination: input.destination,
      decision: input.decision,
      reason: input.reason,
      now: ctx.now,
    });
  });
}

/**
 * Spec 7 T07.05 RPC handlers: destination checks, status reads, false-positive
 * appeals, and admin + 2FA + fresh-auth moderation queue actions.
 */
export function buildSafetyHandlers(deps: RpcDeps) {
  return {
    checkPageDestinations: buildCheckDestinationsHandler(deps),
    getPageStatus: buildGetPageStatusHandler(deps),
    submitAppeal: buildSubmitAppealHandler(deps),
    listAppeals: buildListAppealsHandler(deps),
    reviewAppeal: buildReviewAppealHandler(deps),
  };
}
