import {
  useCallback,
  useEffect,
  useRef,
  type ReactElement,
  type RefObject,
} from "react";

import {
  collectThemeFontSelections,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { Button } from "@saas/ui";
import type { RendererLabels } from "@saas/page-renderer";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import {
  parsePreviewReadyMessage,
  parsePreviewSelectProfileMessage,
} from "../preview/preview-message";
import type { FontSourceResolver } from "./font-assets-port";
import {
  PREVIEW_ENTRY_PATH,
  PREVIEW_MESSAGE_TYPE,
  type PreviewWidth,
} from "../preview/preview-protocol";

/**
 * The sandboxed preview frame (D230, T06.04, T06.13): hosts the `preview.html`
 * entry in an iframe sandboxed to scripts only — never `allow-same-origin`, so
 * the frame cannot navigate, submit, track or load provider content through
 * the host — and pushes the validated draft into it on every change. The only
 * accepted host-bound message is the exact profile selection notification
 * from this frame's own content window. Full-screen Preview keeps the frame,
 * adds a visible Exit control, and Escape plus that control restore focus and
 * selection to the element that entered preview.
 */

interface PreviewFrameProps {
  readonly document: PageDocumentV1Draft;
  readonly now: Date | string;
  readonly width: PreviewWidth;
  readonly labels: RendererLabels;
  readonly fullScreen: boolean;
  readonly onExitFullScreen: () => void;
  readonly onSelectProfile?: (() => void) | undefined;
  readonly resolveFontSources?: FontSourceResolver | undefined;
}

const EXIT_HINT_ID = "preview-exit-hint";
const OVERLAY_CLASSES = "fixed inset-0 z-modal flex flex-col bg-backdrop";
const INLINE_CLASSES = "relative";
const INLINE_FRAME_CLASSES =
  "h-96 w-full rounded-lg border border-line bg-card";
const OVERLAY_FRAME_CLASSES = "min-h-0 flex-1 border-0 bg-card";

function activeElement(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
}

/** Restores focus and, for text fields, the selection the creator left. */
function restoreFocusAndSelection(target: HTMLElement): void {
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    const start = target.selectionStart;
    const end = target.selectionEnd;
    target.focus();
    if (start !== null && end !== null) {
      target.setSelectionRange(start, end);
    }
    return;
  }
  target.focus();
}

/** The visible Exit control and its hint, shown only in full-screen Preview. */
function FullScreenToolbar({
  translator,
  onExitFullScreen,
}: {
  readonly translator: WebTranslator;
  readonly onExitFullScreen: () => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border border-line bg-card px-4 py-3">
      <p className="text-help text-muted" id={EXIT_HINT_ID}>
        {translator.format("editor.preview.exitHint")}
      </p>
      <Button
        variant="secondary"
        onClick={onExitFullScreen}
        aria-describedby={EXIT_HINT_ID}
      >
        {translator.format("editor.preview.exit")}
      </Button>
    </div>
  );
}

/**
 * Entering full-screen Preview remembers the invoking element; leaving it
 * through the exit control or Escape restores that element's focus and
 * selection, and Escape itself is wired while the overlay is open (D230).
 */
function useFullScreenExit(
  fullScreen: boolean,
  onExitFullScreen: () => void,
): void {
  const invokingElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (fullScreen) {
      invokingElementRef.current = activeElement();
      return;
    }
    const invoking = invokingElementRef.current;
    invokingElementRef.current = null;
    if (invoking !== null) {
      restoreFocusAndSelection(invoking);
    }
  }, [fullScreen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (fullScreen && event.key === "Escape") {
        onExitFullScreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullScreen, onExitFullScreen]);
}

/**
 * Posts the current draft into the frame: on every change, on the entry's load
 * event, and whenever the entry announces its listener is ready, so a load
 * event that lands before React installs the listener still gets the draft.
 */
interface PreviewFrameHandle {
  readonly frameRef: RefObject<HTMLIFrameElement | null>;
  readonly onFrameLoad: () => void;
  readonly postPreviewMessage: () => void;
}

/**
 * Resolves the owner-scoped preview URLs for the draft's uploaded fonts and
 * re-posts the draft once they arrive (T08.03). The signed URLs are cached
 * for the frame's lifetime; an unresolvable font keeps its curated fallback.
 */
function useResolvedFontSources(
  fontAssetIds: readonly string[],
  resolveFontSources: FontSourceResolver | undefined,
  postPreviewMessage: () => void,
  fontCache: RefObject<Map<string, string>>,
): void {
  useEffect(() => {
    const missing = fontAssetIds.filter(
      (assetId) => !fontCache.current.has(assetId),
    );
    if (missing.length === 0 || resolveFontSources === undefined) {
      return undefined;
    }
    let active = true;
    const resolve = async (): Promise<void> => {
      const sources = (await resolveFontSources(missing)) ?? [];
      if (!active) {
        return;
      }
      for (const source of sources) {
        fontCache.current.set(source.assetId, source.src);
      }
      postPreviewMessage();
    };
    void resolve().catch(() => {
      // Unresolvable fonts render their curated fallback stack.
    });
    return () => {
      active = false;
    };
  }, [fontAssetIds, resolveFontSources, postPreviewMessage, fontCache]);
}

function usePreviewMessagePosting(
  pageDocument: PageDocumentV1Draft,
  now: Date | string,
  width: PreviewWidth,
  labels: RendererLabels,
  resolveFontSources: FontSourceResolver | undefined,
): PreviewFrameHandle {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  // Signed preview URLs expire, so they are resolved per session and cached
  // until the frame unmounts; a failed resolution keeps the curated fallback.
  const fontCacheRef = useRef(new Map<string, string>());
  // The same uploaded asset can back several selections (both variants, a
  // type default, an override); the message carries it once.
  const fontAssetIds = [
    ...new Set(
      collectThemeFontSelections(pageDocument)
        .map((selection) => selection.assetId)
        .filter((assetId): assetId is string => assetId !== undefined),
    ),
  ];

  const postPreviewMessage = useCallback(() => {
    // The sandbox grants the entry scripts but not its origin, so the
    // frame's origin is opaque and "*" is the only addressable target; the
    // entry itself validates the sender's origin before rendering anything.
    frameRef.current?.contentWindow?.postMessage(
      {
        type: PREVIEW_MESSAGE_TYPE,
        document: pageDocument,
        now,
        width,
        labels,
        fonts: fontAssetIds.flatMap((assetId) => {
          const src = fontCacheRef.current.get(assetId);
          return src === undefined ? [] : [{ assetId, src }];
        }),
      },
      "*",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fontAssetIds derives from pageDocument
  }, [pageDocument, now, width, labels, fontAssetIds]);

  useResolvedFontSources(
    fontAssetIds,
    resolveFontSources,
    postPreviewMessage,
    fontCacheRef,
  );

  useEffect(() => {
    postPreviewMessage();
  }, [postPreviewMessage]);

  return { frameRef, onFrameLoad: postPreviewMessage, postPreviewMessage };
}

/**
 * The frame's own back-channel: a listener-ready handshake reposts the draft,
 * and a strict profile-selection notification reaches the host (D230, T06.13).
 */
function usePreviewEntryMessages(
  frameRef: RefObject<HTMLIFrameElement | null>,
  postPreviewMessage: () => void,
  onSelectProfile: (() => void) | undefined,
): void {
  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>): void => {
      if (event.source !== frameRef.current?.contentWindow) {
        return;
      }
      if (parsePreviewReadyMessage(event.data) !== undefined) {
        postPreviewMessage();
        return;
      }
      if (parsePreviewSelectProfileMessage(event.data) === undefined) {
        return;
      }
      onSelectProfile?.();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameRef, onSelectProfile, postPreviewMessage]);
}

export function PreviewFrame({
  document: pageDocument,
  now,
  width,
  labels,
  fullScreen,
  onExitFullScreen,
  onSelectProfile,
  resolveFontSources,
}: PreviewFrameProps): ReactElement {
  const translator = useWebTranslator();
  const frameTitle = translator.format("editor.preview.frameTitle");
  const { frameRef, onFrameLoad, postPreviewMessage } =
    usePreviewMessagePosting(
      pageDocument,
      now,
      width,
      labels,
      resolveFontSources,
    );
  useFullScreenExit(fullScreen, onExitFullScreen);
  usePreviewEntryMessages(frameRef, postPreviewMessage, onSelectProfile);

  return (
    <div
      className={fullScreen ? OVERLAY_CLASSES : INLINE_CLASSES}
      role={fullScreen ? "dialog" : undefined}
      aria-modal={fullScreen ? true : undefined}
      aria-label={fullScreen ? frameTitle : undefined}
    >
      {fullScreen ? (
        <FullScreenToolbar
          translator={translator}
          onExitFullScreen={onExitFullScreen}
        />
      ) : null}
      <iframe
        key="preview-frame"
        ref={frameRef}
        className={fullScreen ? OVERLAY_FRAME_CLASSES : INLINE_FRAME_CLASSES}
        src={PREVIEW_ENTRY_PATH}
        title={frameTitle}
        sandbox="allow-scripts"
        tabIndex={onSelectProfile === undefined ? -1 : 0}
        onLoad={onFrameLoad}
      />
    </div>
  );
}
