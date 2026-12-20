import type { PageDocumentV1Draft } from "@saas/api-contract";

/**
 * The editor's remote-draft port (D231, D232, T06.03). The route wires the
 * authenticated API calls here; the workspace owns conflict resolution,
 * reconnect re-verification and backup scheduling against this small seam.
 */

export type RemoteLoadOutcome =
  | {
      readonly status: "present";
      readonly document: PageDocumentV1Draft;
      readonly etag: string;
    }
  | { readonly status: "absent" }
  | {
      readonly status: "unavailable";
      readonly reason: "not-configured" | "read-failed" | "unreadable";
    };

export type RemoteSaveOutcome =
  | {
      readonly status: "saved";
      readonly etag: string;
      readonly verified: boolean;
    }
  | { readonly status: "conflict" }
  | {
      readonly status: "unavailable";
      readonly reason: "not-configured" | "ambiguous" | "request-failed";
    };

export interface SaveDraftInput {
  readonly document: PageDocumentV1Draft;
  readonly baseEtag?: string | undefined;
}

export interface RemoteDraftPort {
  load(): Promise<RemoteLoadOutcome>;
  save(input: SaveDraftInput): Promise<RemoteSaveOutcome>;
  /** Re-verifies the authenticated session on reconnect (D232). */
  recheckSession(): Promise<boolean>;
}

/** The reviewed remote revision offered in the conflict choice (D231). */
export interface ConflictReview {
  readonly etag: string;
  readonly document: PageDocumentV1Draft;
}

export function mapGetDraftOutcome(
  output:
    | {
        readonly status: "present";
        readonly document: PageDocumentV1Draft;
        readonly etag: string;
      }
    | { readonly status: "absent" }
    | {
        readonly status: "unavailable";
        readonly reason: "not-configured" | "read-failed" | "unreadable";
      },
): RemoteLoadOutcome {
  if (output.status === "present") {
    return { status: "present", document: output.document, etag: output.etag };
  }
  if (output.status === "absent") {
    return { status: "absent" };
  }
  return { status: "unavailable", reason: output.reason };
}

export function mapSaveDraftOutcome(
  output:
    | {
        readonly status: "saved";
        readonly etag: string;
        readonly verified: boolean;
      }
    | { readonly status: "conflict" }
    | {
        readonly status: "unavailable";
        readonly reason: "not-configured" | "ambiguous";
      },
): RemoteSaveOutcome {
  if (output.status === "saved") {
    return { status: "saved", etag: output.etag, verified: output.verified };
  }
  if (output.status === "conflict") {
    return { status: "conflict" };
  }
  return { status: "unavailable", reason: output.reason };
}
