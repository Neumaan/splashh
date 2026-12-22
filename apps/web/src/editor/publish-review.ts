import type {
  PageDocumentV1Draft,
  PublishReviewIssue,
} from "@saas/api-contract";

/**
 * The editor's publish-review seam (T06.12, D231–D233): the route wires the
 * authenticated `pages.reviewPublish` RPC here, the workspace owns the
 * validate-and-review behavior against this small port. The server validates
 * the submitted current working state — the valid last local edit before its
 * next backup — and revalidates referenced assets, so a review needs
 * connectivity just like publishing (D232).
 */

export type PublishReviewOutcome =
  | { readonly status: "ready" }
  | {
      readonly status: "blocked";
      readonly issues: readonly PublishReviewIssue[];
    }
  | { readonly status: "unavailable" };

export interface PublishReviewPort {
  reviewPublish(document: PageDocumentV1Draft): Promise<PublishReviewOutcome>;
}

export function reviewIssueKey(issue: PublishReviewIssue): string {
  return `${issue.blockId ?? "page"}:${issue.field}:${issue.kind}`;
}

/**
 * Merges the server's verdict with the local readiness list (T06.12): server
 * issues lead because they are authoritative (they include asset
 * readiness/ownership the client cannot know), local issues that the server
 * did not report follow, and pending invalid input — which never leaves the
 * browser (D232) — always stays visible and blocks.
 */
export function mergeReviewIssues(
  serverIssues: readonly PublishReviewIssue[],
  localIssues: readonly PublishReviewIssue[],
): readonly PublishReviewIssue[] {
  const seen = new Set<string>();
  const merged: PublishReviewIssue[] = [];
  for (const issue of [...serverIssues, ...localIssues]) {
    const key = reviewIssueKey(issue);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(issue);
  }
  return merged;
}
