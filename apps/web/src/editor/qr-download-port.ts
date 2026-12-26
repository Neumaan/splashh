import { apiClient } from "../lib/client";
import type { QrDownloadPort } from "./qr-download";

/**
 * Route-level QR port (T07.07): backs the editor's QR download controls with
 * the owner-authenticated `qr.profile` and `qr.link` RPC procedures.
 */
export const apiQrDownloadPort: QrDownloadPort = {
  downloadProfileQr: (input) =>
    apiClient.qr.profile({
      pageId: input.pageId,
      format: input.format,
      ...(input.sizePx === undefined ? {} : { sizePx: input.sizePx }),
    }),
  downloadLinkQr: (input) =>
    apiClient.qr.link({
      pageId: input.pageId,
      blockId: input.blockId,
      format: input.format,
      ...(input.sizePx === undefined ? {} : { sizePx: input.sizePx }),
    }),
};
