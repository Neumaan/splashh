import type {
  ThemeSnapshotDocument,
  ThemeSnapshotView,
} from "@saas/api-contract";

import { apiClient } from "../lib/client";

/**
 * The private theme snapshot port (T08.01): the design panel talks to the
 * owner-scoped `themes.*` RPCs through this seam, so tests drive a port
 * double and the app uses the oRPC client. Applying rechecks availability
 * through the snapshot's current asset readiness.
 */

export interface ThemeSnapshotsPort {
  list(): Promise<
    | { readonly ok: true; readonly snapshots: readonly ThemeSnapshotView[] }
    | { readonly ok: false }
  >;
  save(input: {
    readonly operation: "create" | "replace";
    readonly name: string;
    readonly theme: ThemeSnapshotDocument;
    readonly themeId?: string | undefined;
  }): Promise<
    | { readonly ok: true; readonly snapshot: ThemeSnapshotView }
    | {
        readonly ok: false;
        readonly reason:
          "name_taken" | "quota_exceeded" | "asset_unavailable" | "unavailable";
        /** The existing snapshot to Replace, when the reason is name_taken. */
        readonly themeId: string;
      }
  >;
  delete(themeId: string): Promise<boolean>;
}

/** The production port over the oRPC client. */
export const apiThemeSnapshotsPort: ThemeSnapshotsPort = {
  async list() {
    const result = await apiClient.themes.list({});
    return { ok: true, snapshots: result.snapshots };
  },
  async save(input) {
    try {
      const result = await apiClient.themes.save(
        input.operation === "create"
          ? {
              operation: "create",
              name: input.name,
              theme: input.theme,
            }
          : {
              operation: "replace",
              themeId: input.themeId ?? "",
              name: input.name,
              theme: input.theme,
            },
      );
      if (result.status === "saved") {
        return { ok: true, snapshot: result.snapshot };
      }
      if (result.status === "name_taken") {
        const existing = await apiClient.themes.list({});
        const match = existing.snapshots.find(
          (snapshot) => snapshot.name === input.name,
        );
        return {
          ok: false,
          reason: "name_taken",
          themeId: match?.id ?? "",
        };
      }
      return {
        ok: false,
        reason: result.status,
        themeId: "",
      };
    } catch {
      return { ok: false, reason: "unavailable", themeId: "" };
    }
  },
  async delete(themeId) {
    const result = await apiClient.themes.delete({ themeId });
    return result.deleted;
  },
};
