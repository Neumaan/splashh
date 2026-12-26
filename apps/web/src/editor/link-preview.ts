import type { LinkPreviewInput, LinkPreviewOutput } from "@saas/api-contract";

/**
 * Link-preview port (T07.04): the editor route wires the authenticated
 * `links.preview` RPC here. The workspace sends automatic work only after a
 * valid HTTPS destination is committed through blur or Enter, and sends
 * explicit manual Refresh work through the same guarded endpoint. Fetched
 * metadata remains a suggestion until the creator applies it.
 */

export interface LinkPreviewPort {
  preview(input: LinkPreviewInput): Promise<LinkPreviewOutput>;
}
