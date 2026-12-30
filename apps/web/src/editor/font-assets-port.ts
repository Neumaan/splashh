import type { MediaAsset } from "@saas/api-contract";

import { apiClient } from "../lib/client";
import type { PreviewFontSource } from "../preview/preview-protocol";

/**
 * The editor's uploaded-font port (T08.03): the design panel offers the
 * owner's ready sanitized font assets alongside the curated families. The
 * production port lists them through the media RPC; tests inject a double.
 */
export interface FontAssetOption {
  readonly assetId: string;
  readonly filename: string;
}

export interface FontAssetsPort {
  list(): Promise<readonly FontAssetOption[]>;
}

export const apiFontAssetsPort: FontAssetsPort = {
  async list(): Promise<readonly FontAssetOption[]> {
    const listed = await apiClient.media.list({ filter: "fonts" });
    return listed.assets
      .filter((asset: MediaAsset) => asset.status === "ready")
      .map((asset: MediaAsset) => ({
        assetId: asset.id,
        filename: asset.filename,
      }));
  },
};

/** Resolves owner-scoped preview URLs for uploaded fonts (T08.03). */
export type FontSourceResolver = (
  assetIds: readonly string[],
) => Promise<readonly PreviewFontSource[]> | undefined;

export const apiFontSourceResolver: FontSourceResolver = (assetIds) =>
  Promise.all(
    assetIds.map(async (assetId) => {
      try {
        const access = await apiClient.media.previewAccess({ assetId });
        return { assetId, src: access.url };
      } catch {
        // An unresolvable font keeps its curated fallback stack.
        return undefined;
      }
    }),
  ).then((sources) =>
    sources.filter(
      (source): source is PreviewFontSource => source !== undefined,
    ),
  );
