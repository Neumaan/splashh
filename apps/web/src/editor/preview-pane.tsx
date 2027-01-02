import type { RendererLabels } from "@saas/page-renderer";
import type { PageDocumentV1Draft } from "@saas/api-contract";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@saas/ui";
import { Desktop, Eye, UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import type { PreviewWidth } from "../preview/preview-protocol";
import type { FontSourceResolver } from "./font-assets-port";
import { PreviewFrame } from "./preview-frame";

/**
 * Live preview pane (D230, T06.03): phone/desktop width toggle and
 * full-screen preview, rendering through the sandboxed PreviewFrame.
 */

const PREVIEW_ICON_SIZE = 14;

export interface PreviewPaneProps {
  readonly document: PageDocumentV1Draft;
  readonly now: Date | string;
  readonly width: PreviewWidth;
  readonly fullScreen: boolean;
  readonly labels: RendererLabels;
  readonly onWidthChange: (width: PreviewWidth) => void;
  readonly onFullScreenChange: (fullScreen: boolean) => void;
  readonly onSelectProfile?: (() => void) | undefined;
  readonly resolveFontSources?: FontSourceResolver | undefined;
}

interface WidthToggleProps {
  readonly width: PreviewWidth;
  readonly onWidthChange: (width: PreviewWidth) => void;
}

function WidthToggle({ width, onWidthChange }: WidthToggleProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <Button
        type="button"
        variant={width === "phone" ? "primary" : "ghost"}
        size="sm"
        aria-pressed={width === "phone"}
        onClick={() => onWidthChange("phone")}
      >
        {translator.format("editor.previewPhone")}
      </Button>
      <Button
        type="button"
        variant={width === "desktop" ? "primary" : "ghost"}
        size="sm"
        aria-pressed={width === "desktop"}
        onClick={() => onWidthChange("desktop")}
      >
        <UiIcon icon={Desktop} size={PREVIEW_ICON_SIZE} />
        <span>{translator.format("editor.previewDesktop")}</span>
      </Button>
    </>
  );
}

function PreviewToolbar(props: {
  readonly width: PreviewWidth;
  readonly onWidthChange: (width: PreviewWidth) => void;
  readonly onFullScreen: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle>{translator.format("editor.previewPaneTitle")}</CardTitle>
      <div className="flex flex-wrap items-center gap-1">
        <WidthToggle width={props.width} onWidthChange={props.onWidthChange} />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={props.onFullScreen}
        >
          <UiIcon icon={Eye} size={PREVIEW_ICON_SIZE} />
          <span>{translator.format("editor.previewFullScreen")}</span>
        </Button>
      </div>
    </div>
  );
}

export function PreviewPane({
  document,
  now,
  width,
  fullScreen,
  labels,
  onWidthChange,
  onFullScreenChange,
  onSelectProfile,
  resolveFontSources,
}: PreviewPaneProps): ReactElement {
  return (
    <Card>
      <CardHeader>
        <PreviewToolbar
          width={width}
          onWidthChange={onWidthChange}
          onFullScreen={() => onFullScreenChange(true)}
        />
      </CardHeader>
      <CardContent>
        <PreviewFrame
          document={document}
          now={now}
          width={width}
          labels={labels}
          fullScreen={fullScreen}
          onExitFullScreen={() => onFullScreenChange(false)}
          onSelectProfile={onSelectProfile}
          resolveFontSources={resolveFontSources}
        />
      </CardContent>
    </Card>
  );
}
