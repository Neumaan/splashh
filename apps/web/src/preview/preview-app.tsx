import { useEffect, useState, type ReactElement } from "react";

import { PageRenderer } from "@saas/page-renderer";
import { scenePhaseForHour } from "@saas/config/themes";

import { parsePreviewMessage } from "./preview-message";
import {
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_SELECT_PROFILE_MESSAGE_TYPE,
  type PreviewMessage,
  type PreviewReadyMessage,
  type PreviewSelectProfileMessage,
} from "./preview-protocol";

/**
 * The preview entry surface (D230, T06.04, T06.13): renders nothing until the
 * hosting editor's validated draft arrives, then renders it with the shared
 * page renderer in inert link mode — no navigation, no provider activation, no
 * tracking, because the frame only ever receives inert markup to display.
 * Selecting the fixed profile region posts back one exact, validated
 * notification so the host can focus its profile fields; nothing else flows
 * out of the frame.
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

function postProfileSelection(): void {
  const message: PreviewSelectProfileMessage = {
    type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE,
  };
  window.parent.postMessage(message, SELF_ORIGIN);
}

function announceReady(): void {
  const message: PreviewReadyMessage = { type: PREVIEW_READY_MESSAGE_TYPE };
  window.parent.postMessage(message, SELF_ORIGIN);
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
    // The listener is installed before this notification, so the host reposts
    // the current draft even when its earlier load post beat this entry.
    announceReady();
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (message === null) {
    return null;
  }

  // The preview runs on the creator's machine, so its clock is the
  // visitor-local clock: a visitor-local scene renders the phase of the
  // preview instant (T08.02). Locked phases arrive through the renderer.
  const scenePhase =
    message.document.scene?.timing === "visitor-local"
      ? scenePhaseForHour(new Date(message.now).getHours())
      : undefined;

  return (
    <PageRenderer
      document={message.document}
      now={message.now}
      width={message.width}
      links="inert"
      labels={message.labels}
      media={{
        imageSource: () => undefined,
        // The entry cannot call the API, so the host passes the owner-scoped
        // preview URLs for the document's uploaded fonts with the draft.
        fontSource: (assetId: string) =>
          message.fonts.find((font) => font.assetId === assetId),
      }}
      profileSelection={{
        label: message.labels.selectProfile,
        onSelect: postProfileSelection,
      }}
      {...(scenePhase === undefined ? {} : { scenePhase })}
    />
  );
}
