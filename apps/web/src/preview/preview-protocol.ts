import type { PageDocumentV1Draft } from "@saas/api-contract";
import type { RendererLabels } from "@saas/page-renderer";

/**
 * The preview postMessage protocol (D230, T06.04): the editor host pushes the
 * validated local draft into the sandboxed `preview.html` entry, which renders
 * it with the shared page renderer in inert link mode. Nothing ever flows back
 * out of the frame, and the frame never receives a per-keystroke server write.
 */

/** The iframe entry document the Vite `preview` input serves. */
export const PREVIEW_ENTRY_PATH = "/preview.html";

/** Every preview message carries this exact type tag; all others are ignored. */
export const PREVIEW_MESSAGE_TYPE = "saas.page.preview";

/** The preview device widths the editor host can request (D230). */
export type PreviewWidth = "phone" | "desktop";

/** The one message the host posts into the preview iframe. */
export interface PreviewMessage {
  readonly type: typeof PREVIEW_MESSAGE_TYPE;
  readonly document: PageDocumentV1Draft;
  readonly now: Date | string;
  readonly width: PreviewWidth;
  readonly labels: RendererLabels;
}
