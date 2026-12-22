import {
  collectAssetReferences,
  contract,
  collectPublishReviewIssues,
  pageDocumentV1DraftSchema,
  type PublishAssetReference,
  type PublishReviewIssue,
} from "@saas/api-contract";
import { implement } from "@orpc/server";

import type {
  AssetReadinessResolver,
  ReferencedAssetReadiness,
} from "../pages/asset-readiness";
import { requireOwnedDraftTarget } from "./owned-page";
import type { RpcContext, RpcDeps } from "./context";

const base = implement(contract).$context<RpcContext>();

/**
 * Turns the resolver's verdicts into field-linked asset issues (T06.12,
 * D228, D238): only `"ready"` entitles a reference to publish; an absent,
 * unready or unowned verdict blocks it while the draft stays untouched. With
 * no asset authority configured yet every reference fails closed, which is
 * D238's rule — entitlement to the bytes cannot be established.
 */
function assetIssues(
  references: readonly PublishAssetReference[],
  statuses: ReadonlyMap<string, ReferencedAssetReadiness>,
): readonly PublishReviewIssue[] {
  const issues: PublishReviewIssue[] = [];
  for (const reference of references) {
    if (statuses.get(reference.assetId) !== "ready") {
      issues.push({
        kind: "asset",
        blockId: reference.blockId,
        field: reference.field,
      });
    }
  }
  return issues;
}

/**
 * `pages.reviewPublish` (T06.12, D231–D233, D237–D238, D241): the strict
 * server-side validation creators run before handing content to the real
 * Publish workflow. It validates the submitted current working state — the
 * valid last local edit before its next backup — never the last backup, so
 * publishing full state needs no prior sync (D231). It performs no writes: a
 * refused review leaves the draft, the working copy and the backup intact,
 * and emits no events (D240). Public link safety stays with Spec 7 and the
 * entitlement gate with T13.01's evaluator, consumed by T08.09's flow.
 */
export function buildReviewPublishHandler(deps: RpcDeps) {
  return base.pages.reviewPublish.handler(async ({ input, context }) => {
    const { ctx } = await requireOwnedDraftTarget(deps, context, input.pageId);
    const issues: PublishReviewIssue[] = [
      ...collectPublishReviewIssues(input.document),
    ];
    const draft = pageDocumentV1DraftSchema.safeParse(input.document);
    if (draft.success) {
      const references = collectAssetReferences(draft.data);
      const resolver: AssetReadinessResolver | undefined = deps.assetReadiness;
      if (references.length > 0 && resolver !== undefined) {
        const assetIds = [...new Set(references.map((ref) => ref.assetId))];
        const statuses = await resolver.resolveReferencedAssets(
          ctx.state.id,
          assetIds,
        );
        issues.push(...assetIssues(references, statuses));
      } else if (references.length > 0) {
        // No asset authority exists yet: every reference fails closed (D238).
        issues.push(...assetIssues(references, new Map()));
      }
    }
    return {
      status: issues.length === 0 ? ("ready" as const) : ("blocked" as const),
      issues,
    };
  });
}
