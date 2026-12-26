import type { ReactElement } from "react";

import type { BlockInspectorFieldsProps } from "./block-registration";
import { LinkFields } from "./link-fields";

/**
 * Custom inspector for the Link block (T06.05, T07.04): mounts the complete
 * Link fields plus the optional guarded metadata preview port while keeping
 * the established workspace labels and validation copy.
 */
export function LinkBlockInspector(
  props: BlockInspectorFieldsProps,
): ReactElement {
  if (props.block.type !== "link") {
    throw new TypeError("link inspector requires a link block");
  }
  return (
    <LinkFields
      block={props.block}
      pending={props.pending}
      readOnly={props.readOnly}
      onUpdateData={props.onUpdateData}
      onStagePending={props.onStagePending}
      onClearPending={props.onClearPending}
      previewPort={props.linkPreviewPort}
      destinationLabelKey="editor.inspector.workspaceLinkDestinationLabel"
      destinationPlaceholderKey="editor.inspector.workspaceLinkDestinationPlaceholder"
      invalidDestinationKey="editor.inspector.workspaceInvalidUrl"
    />
  );
}
