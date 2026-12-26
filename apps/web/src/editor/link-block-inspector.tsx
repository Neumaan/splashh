import { linkDestinationKind, type BlockDraft } from "@saas/api-contract";
import type { ReactElement } from "react";

import { useWebTranslator } from "../lib/i18n";
import type { BlockInspectorFieldsProps } from "./block-registration";
import { LinkFields } from "./link-fields";
import { QrDownloadControl } from "./qr-download";

/**
 * Custom inspector for Link blocks (D235, T06.05, T07.04, T07.07): mounts the
 * standalone Link fields with the optional guarded metadata preview port and
 * adds the link QR download only for web links, whose tracked publication owns
 * a stable short-link code. Email and phone links stay direct and never offer
 * a link QR. The server remains the owner of short-link availability and
 * returns `NOT_FOUND` until publish sync creates the active link row.
 */
export function LinkBlockInspector(
  props: BlockInspectorFieldsProps,
): ReactElement {
  if (props.block.type !== "link") {
    throw new TypeError("LinkBlockInspector requires a link block");
  }
  return <LinkBlockInspectorBody {...props} block={props.block} />;
}

function LinkBlockInspectorBody(
  props: BlockInspectorFieldsProps & {
    readonly block: Extract<BlockDraft, { type: "link" }>;
  },
): ReactElement {
  const translator = useWebTranslator();
  const destination = props.block.data.destination;
  const destinationKind =
    destination === undefined ? null : linkDestinationKind(destination);
  return (
    <div className="space-y-4">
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
      <section
        className="space-y-2 border-t border-line pt-4"
        aria-label={translator.format("editor.qr.linkSectionTitle")}
      >
        <h3 className="text-body font-medium">
          {translator.format("editor.qr.linkSectionTitle")}
        </h3>
        {destinationKind === "web" ? (
          <>
            <p className="text-help text-muted">
              {translator.format("editor.qr.linkHelp")}
            </p>
            {props.pageId !== undefined && props.qrPort !== undefined ? (
              <QrDownloadControl
                key={`${props.pageId}:${props.block.id}`}
                pageId={props.pageId}
                target={{ kind: "link", blockId: props.block.id }}
                port={props.qrPort}
              />
            ) : null}
          </>
        ) : (
          <p className="text-help text-muted">
            {translator.format("editor.qr.linkWebOnly")}
          </p>
        )}
      </section>
    </div>
  );
}
