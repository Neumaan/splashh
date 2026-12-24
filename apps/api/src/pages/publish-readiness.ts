import {
  collectAssetReferences,
  collectPublishReviewIssues,
  type PublishAssetReference,
  type PublishReviewIssue,
} from "@saas/api-contract";

import type {
  AssetReadinessResolver,
  ReferencedAssetReadiness,
} from "./asset-readiness";

/**
 * Shared publish readiness collection (T06.12, T07.02): the review procedure
 * and the binding Publish pipeline use the same document and asset checks so
 * the editor's early feedback and server-side publication can never drift.
 */
export interface PublishReadinessDeps {
  readonly assetReadiness?: AssetReadinessResolver | undefined;
}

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

export async function collectDocumentReadinessIssues(
  deps: PublishReadinessDeps,
  ownerId: string,
  document: unknown,
): Promise<readonly PublishReviewIssue[]> {
  const issues: PublishReviewIssue[] = [
    ...collectPublishReviewIssues(document),
  ];
  const references = collectAssetReferences(document);
  const resolver: AssetReadinessResolver | undefined = deps.assetReadiness;
  if (references.length > 0 && resolver !== undefined) {
    const assetIds = [...new Set(references.map((ref) => ref.assetId))];
    const statuses = await resolver.resolveReferencedAssets(ownerId, assetIds);
    issues.push(...assetIssues(references, statuses));
  } else if (references.length > 0) {
    // No asset authority exists yet: every reference fails closed (D238).
    issues.push(...assetIssues(references, new Map()));
  }
  return issues;
}
