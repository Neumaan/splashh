/**
 * The referenced-asset readiness seam (T06.11, T06.12, D228, D238): the
 * publishing workflow revalidates that every asset a document references is
 * ready and owned before content can publish. T06.11's media pipeline owns the
 * real resolver; until it exists there is no implementation and the review
 * fails closed for every referenced asset, which is exactly D238's rule —
 * authorization of the bytes cannot be established, so Publish is blocked.
 */

/** The server-side readiness verdict for one referenced asset. */
export type ReferencedAssetReadiness = "ready" | "unready" | "unowned";

/**
 * The owner-scoped asset-readiness port. An id absent from the returned map is
 * unknown and treated as unready (fail closed); only `"ready"` entitles the
 * document to publish.
 */
export interface AssetReadinessResolver {
  resolveReferencedAssets(
    ownerId: string,
    assetIds: readonly string[],
  ): Promise<ReadonlyMap<string, ReferencedAssetReadiness>>;
}
