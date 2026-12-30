import type { PageDocumentV1Draft } from "@saas/api-contract";
import type { RendererLabels } from "@saas/page-renderer";

/**
 * The preview postMessage protocol (D230, T06.04, T06.13): the editor host
 * pushes the validated local draft into the sandboxed `preview.html` entry,
 * which renders it with the shared page renderer in inert link mode. The
 * messages that flow back out are the fixed-shape ready notification, sent
 * once the entry listener is installed, and the fixed-shape profile selection
 * notification, validated by exact source window and payload before it
 * focuses the profile inspector. The frame never receives a per-keystroke
 * server write.
 */

/** The iframe entry document the Vite `preview` input serves. */
export const PREVIEW_ENTRY_PATH = "/preview.html";

/** Every preview message carries this exact type tag; all others are ignored. */
export const PREVIEW_MESSAGE_TYPE = "saas.page.preview";

/** The exact tag of the preview-to-host ready notification. */
export const PREVIEW_READY_MESSAGE_TYPE = "saas.page.preview-ready";

/** The exact tag of the preview-to-host profile selection notification. */
export const PREVIEW_SELECT_PROFILE_MESSAGE_TYPE = "saas.page.select-profile";

/** The preview device widths the editor host can request (D230). */
export type PreviewWidth = "phone" | "desktop";

/**
 * One owner-scoped preview URL for an uploaded font the document references
 * (T08.03): the host resolves them through the media RPC because the
 * sandboxed entry cannot call the API itself.
 */
export interface PreviewFontSource {
  readonly assetId: string;
  readonly src: string;
}

/** The one message the host posts into the preview iframe. */
export interface PreviewMessage {
  readonly type: typeof PREVIEW_MESSAGE_TYPE;
  readonly document: PageDocumentV1Draft;
  readonly now: Date | string;
  readonly width: PreviewWidth;
  readonly labels: RendererLabels;
  readonly fonts: readonly PreviewFontSource[];
}

/** The one message the preview frame posts back: listener ready. */
export interface PreviewReadyMessage {
  readonly type: typeof PREVIEW_READY_MESSAGE_TYPE;
}

/** The other message the preview frame posts back: profile selected. */
export interface PreviewSelectProfileMessage {
  readonly type: typeof PREVIEW_SELECT_PROFILE_MESSAGE_TYPE;
}
