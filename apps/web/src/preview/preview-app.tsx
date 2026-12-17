import { useEffect, useState, type ReactElement } from "react";

import { PageRenderer } from "@saas/page-renderer";

import { parsePreviewMessage } from "./preview-message";
import type { PreviewMessage } from "./preview-protocol";

/**
 * The preview entry surface (D230, T06.04): renders nothing until the hosting
 * editor's validated draft arrives, then renders it with the shared page
 * renderer in inert link mode — no navigation, no provider activation, no
 * tracking, because the frame only ever receives inert markup to display.
 */

// The sandbox strips this document of its origin, so `window.location.origin`
// is opaque here while the document URL still names the host the entry was
// served from — the only origin whose messages are accepted.
const SELF_ORIGIN = new URL(document.baseURI).origin;

/**
 * Accepts one incoming message: same-origin, from the parent window, and a
 * complete schema-valid preview payload. Everything else is ignored.
 */
function acceptPreviewEvent(
  event: MessageEvent<unknown>,
): PreviewMessage | undefined {
  if (event.origin !== SELF_ORIGIN || event.source !== window.parent) {
    return undefined;
  }
  return parsePreviewMessage(event.data);
}

export function PreviewApp(): ReactElement | null {
  const [message, setMessage] = useState<PreviewMessage | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>): void => {
      const accepted = acceptPreviewEvent(event);
      if (accepted !== undefined) {
        setMessage(accepted);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (message === null) {
    return null;
  }

  return (
    <PageRenderer
      document={message.document}
      now={message.now}
      width={message.width}
      links="inert"
      labels={message.labels}
    />
  );
}
