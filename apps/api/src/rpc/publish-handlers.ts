import type { PagePublicationView } from "@saas/api-contract";
import { contract } from "@saas/api-contract";
import type { PagePublicationSnapshot } from "@saas/db";
import { AppError } from "@saas/errors";
import { implement } from "@orpc/server";

import {
  publishPage,
  readOwnedPublication,
  retryPublication,
  unpublishPage,
  type PublicationOutcomeResult,
  type PublicationServiceDeps,
} from "../publish/service";
import {
  requireActiveSession,
  type AuthenticatedSession,
  type RpcContext,
  type RpcDeps,
} from "./context";

const base = implement(contract).$context<RpcContext>();

function publicationResult(result: PublicationOutcomeResult) {
  return {
    outcome: result.outcome,
    issues: [...result.issues],
    publication: toPublicationView(result.publication),
  };
}

function serviceDeps(
  ctx: AuthenticatedSession,
  deps: RpcDeps,
): PublicationServiceDeps {
  return {
    db: ctx.db,
    analytics: deps.analytics,
    cachePurger: deps.cachePurger,
    assetReadiness: deps.assetReadiness,
    publicationEntitlement: deps.publicationEntitlement,
    destinationSafety: deps.destinationSafety,
    shortLinks: deps.shortLinks,
    publicationQueue: deps.publicationQueue,
    publicationScheduler: deps.publicationScheduler,
    alert: deps.publicationAlert,
    logger: deps.logger,
  };
}

function toPublicationView(
  snapshot: PagePublicationSnapshot | undefined,
): PagePublicationView | null {
  if (snapshot === undefined) {
    return null;
  }
  return {
    id: snapshot.publication.id,
    pageId: snapshot.publication.pageId,
    revisionId: snapshot.publication.revisionId,
    revisionNumber: snapshot.publication.revisionNumber,
    status: snapshot.publication.status,
    attemptStartedAt:
      snapshot.publication.attemptStartedAt?.toISOString() ?? null,
    attemptDeadlineAt:
      snapshot.publication.attemptDeadlineAt?.toISOString() ?? null,
    lastAttemptAt: snapshot.publication.lastAttemptAt?.toISOString() ?? null,
    completedAt: snapshot.publication.completedAt?.toISOString() ?? null,
    failureReason: snapshot.publication.failureReason,
    steps: snapshot.steps.map((step) => ({
      kind: step.kind,
      required: step.required,
      status: step.status,
      attempts: step.attempts,
      lastError: step.lastError,
      startedAt: step.startedAt?.toISOString() ?? null,
      completedAt: step.completedAt?.toISOString() ?? null,
    })),
    createdAt: snapshot.publication.createdAt.toISOString(),
    updatedAt: snapshot.publication.updatedAt.toISOString(),
  };
}

export function buildPublishHandlers(deps: RpcDeps) {
  return {
    publish: base.pages.publish.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const result = await publishPage(serviceDeps(ctx, deps), {
        userId: ctx.state.id,
        pageId: input.pageId,
        document: input.document,
        now: ctx.now,
      });
      return publicationResult(result);
    }),

    publication: base.pages.publication.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const view = await readOwnedPublication(serviceDeps(ctx, deps), {
        userId: ctx.state.id,
        pageId: input.pageId,
        now: ctx.now,
      });
      return {
        pageId: input.pageId,
        pageStatus: view.page.status,
        publishedVersionId: view.page.publishedVersionId,
        publishedAt: view.page.publishedAt?.toISOString() ?? null,
        publication: toPublicationView(view.publication),
      };
    }),

    retryPublish: base.pages.retryPublish.handler(
      async ({ input, context }) => {
        const ctx = await requireActiveSession(deps, context);
        const result = await retryPublication(serviceDeps(ctx, deps), {
          userId: ctx.state.id,
          pageId: input.pageId,
          publicationId: input.publicationId,
          now: ctx.now,
        });
        return publicationResult(result);
      },
    ),

    unpublish: base.pages.unpublish.handler(async ({ input, context }) => {
      const ctx = await requireActiveSession(deps, context);
      const result = await unpublishPage(serviceDeps(ctx, deps), {
        userId: ctx.state.id,
        pageId: input.pageId,
        now: ctx.now,
      });
      if (!result.ok) {
        throw new AppError("NOT_FOUND", "Page not found");
      }
      return {
        pageId: input.pageId,
        status: "unpublished" as const,
        purged: result.purged,
      };
    }),
  };
}
