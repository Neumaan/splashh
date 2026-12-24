import { contract } from "@saas/api-contract";
import { implement } from "@orpc/server";

import { collectDocumentReadinessIssues } from "../pages/publish-readiness";
import { requireOwnedDraftTarget } from "./owned-page";
import type { RpcContext, RpcDeps } from "./context";

const base = implement(contract).$context<RpcContext>();

/**
 * `pages.reviewPublish` (T06.12, D231-D233, D237-D238, D241): the strict
 * server-side validation creators run before handing content to the real
 * Publish workflow. It validates the submitted current working state - the
 * valid last local edit before its next backup - never the last backup, so
 * publishing full state needs no prior sync (D231). It performs no writes: a
 * refused review leaves the draft, the working copy and the backup intact,
 * and emits no events (D240). Public link safety stays with Spec 7 and the
 * entitlement gate with T13.01's evaluator, consumed by T08.09's flow.
 */
export function buildReviewPublishHandler(deps: RpcDeps) {
  return base.pages.reviewPublish.handler(async ({ input, context }) => {
    const { ctx } = await requireOwnedDraftTarget(deps, context, input.pageId);
    const issues = await collectDocumentReadinessIssues(
      deps,
      ctx.state.id,
      input.document,
    );
    return {
      status: issues.length === 0 ? ("ready" as const) : ("blocked" as const),
      issues: [...issues],
    };
  });
}
