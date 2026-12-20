import type { ReactElement } from "react";

/**
 * The media-picker seam (T06.03): image blocks expose where T06.11's Media
 * Library selection attaches. T06.03 renders the seam only when supplied and
 * never ships a dead upload control before T06.11 owns the picker.
 */

export interface MediaAssetSelection {
  readonly assetId: string;
  readonly alt?: string | undefined;
}

export interface MediaPickerProps {
  readonly blockId: string;
  readonly onSelect: (asset: MediaAssetSelection) => void;
}

export type MediaPickerRenderer = (props: MediaPickerProps) => ReactElement;
