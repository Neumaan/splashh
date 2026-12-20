import {
  linkDestinationSchema,
  socialNetworkSchema,
  type BlockDraft,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { Button, FormField, Input } from "@saas/ui";
import { Plus, Trash, UiIcon } from "@saas/ui/icons";
import type { ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { BlockInspectorFieldsProps } from "./block-registration";
import { pendingEntry } from "./validation";
import type { PendingInputEntry } from "./working-copy";

/**
 * Custom inspector for Social icons (D229, T06.09): the registry points here
 * through the custom-inspector requirement, keeping ordered placements,
 * network selection, pending input and destination validation together.
 */

function validateSocialUrl(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.inspector.fieldRequired");
  }
  return linkDestinationSchema.safeParse(trimmed).success
    ? null
    : translator.format("editor.inspector.workspaceInvalidUrl");
}

function networkValue(value: string | undefined): SocialNetwork {
  const parsed = socialNetworkSchema.safeParse(value);
  return parsed.success ? parsed.data : "website";
}

interface SocialNetworkSelectProps {
  readonly value: SocialNetwork;
  readonly disabled: boolean;
  readonly onChange: (network: SocialNetwork) => void;
}

function SocialNetworkSelect({
  value,
  disabled,
  onChange,
}: SocialNetworkSelectProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField label={translator.format("editor.inspector.socialNetworkLabel")}>
      {(fieldCtx) => (
        <select
          id={fieldCtx.id}
          value={value}
          disabled={disabled}
          aria-describedby={fieldCtx.describedBy}
          aria-invalid={fieldCtx.invalid || undefined}
          className="h-9 w-full rounded-md border border-line bg-card px-2 text-body"
          onChange={(event) => onChange(networkValue(event.target.value))}
        >
          {socialNetworkSchema.options.map((net) => (
            <option key={net} value={net}>
              {translator.format(`editor.social.${net}`)}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}

interface SocialEditorCommonProps {
  readonly block: Extract<BlockDraft, { type: "social-icons" }>;
  readonly pending: readonly PendingInputEntry[];
  readonly readOnly: boolean;
  readonly onUpdateData: BlockInspectorFieldsProps["onUpdateData"];
  readonly onStagePending: BlockInspectorFieldsProps["onStagePending"];
  readonly onClearPending: BlockInspectorFieldsProps["onClearPending"];
}

function useSocialCommit(props: SocialEditorCommonProps) {
  const { block, pending, onUpdateData, onStagePending, onClearPending } =
    props;
  const translator = useWebTranslator();
  const newNetwork = pendingEntry(pending, block.id, "social-new-network");
  const newUrl = pendingEntry(pending, block.id, "social-new-url");
  const items = block.data.items ?? [];
  const stageNewUrl = (raw: string): void => {
    const network = networkValue(newNetwork?.value);
    const error = validateSocialUrl(raw, translator);
    onStagePending({
      blockId: block.id,
      field: "social-new-network",
      value: network,
    });
    onStagePending({
      blockId: block.id,
      field: "social-new-url",
      value: raw,
      ...(error === null ? {} : { error }),
    });
  };
  const commitNewUrl = (raw: string): void => {
    const network = networkValue(newNetwork?.value);
    const error = validateSocialUrl(raw, translator);
    if (error !== null) {
      onStagePending({
        blockId: block.id,
        field: "social-new-url",
        value: raw,
        error,
      });
      return;
    }
    onUpdateData(block.id, `${block.id}:social`, {
      items: [...items, { network, url: raw.trim() }],
    });
    onClearPending(block.id, "social-new-url");
    onClearPending(block.id, "social-new-network");
  };
  return { newNetwork, newUrl, items, stageNewUrl, commitNewUrl };
}

function clearSocialPending(
  blockId: string,
  pending: readonly PendingInputEntry[],
  onClearPending: BlockInspectorFieldsProps["onClearPending"],
): void {
  for (const entry of pending) {
    if (entry.blockId === blockId && entry.field.startsWith("social")) {
      onClearPending(blockId, entry.field);
    }
  }
}

type DraftSocialItem = {
  readonly network?: SocialNetwork | undefined;
  readonly url?: string | undefined;
};

interface SocialItemRowProps extends SocialEditorCommonProps {
  readonly item: DraftSocialItem;
  readonly index: number;
}

/** Appends either a staged new row or a valid new item to the document. */

function commitSocialItemUrl(
  input: SocialItemRowProps,
  field: string,
  raw: string,
  translator: WebTranslator,
): void {
  const error = validateSocialUrl(raw, translator);
  if (error !== null) {
    input.onStagePending({
      blockId: input.block.id,
      field,
      value: raw,
      error,
    });
    return;
  }
  const items = input.block.data.items ?? [];
  input.onUpdateData(input.block.id, `${input.block.id}:social`, {
    items: items.map((other, i) =>
      i === input.index ? { ...other, url: raw.trim() } : other,
    ),
  });
  input.onClearPending(input.block.id, field);
}

function SocialItemUrlField(props: {
  readonly blockId: string;
  readonly field: string;
  readonly error: string | undefined;
  readonly url: string;
  readonly readOnly: boolean;
  readonly onChange: (raw: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="min-w-0 flex-1">
      <FormField
        label={translator.format("editor.inspector.socialUrlLabel")}
        error={props.error}
      >
        <Input
          value={props.url}
          disabled={props.readOnly}
          maxLength={limits.content.destinationChars}
          placeholder={translator.format(
            "editor.inspector.socialUrlPlaceholder",
          )}
          onChange={(event) => props.onChange(event.target.value)}
        />
      </FormField>
    </div>
  );
}

function SocialItemRow(props: SocialItemRowProps): ReactElement {
  const translator = useWebTranslator();
  const {
    block,
    item,
    index,
    pending,
    readOnly,
    onUpdateData,
    onClearPending,
  } = props;
  const items = block.data.items ?? [];
  const field = `social.${String(index)}.url`;
  const entry = pendingEntry(pending, block.id, field);
  const applyItems = (next: DraftSocialItem[]): void =>
    onUpdateData(block.id, `${block.id}:social`, { items: next });
  return (
    <li className="flex flex-wrap items-end gap-2 rounded-md border border-line p-2">
      <div className="w-32">
        <SocialNetworkSelect
          value={networkValue(item.network)}
          disabled={readOnly}
          onChange={(network) =>
            applyItems(
              items.map((other, i) =>
                i === index ? { ...other, network } : other,
              ),
            )
          }
        />
      </div>
      <SocialItemUrlField
        blockId={block.id}
        field={field}
        error={entry?.error}
        url={entry?.value ?? item.url ?? ""}
        readOnly={readOnly}
        onChange={(raw) => commitSocialItemUrl(props, field, raw, translator)}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.inspector.socialRemove")}
        onClick={() => {
          clearSocialPending(block.id, pending, onClearPending);
          applyItems(items.filter((_, i) => i !== index));
        }}
      >
        <UiIcon icon={Trash} size={16} />
      </Button>
    </li>
  );
}

function SocialNewRowField(props: {
  readonly error: string | undefined;
  readonly value: string;
  readonly readOnly: boolean;
  readonly onStageUrl: (raw: string) => void;
  readonly onCommitUrl: (raw: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <FormField
      label={translator.format("editor.inspector.socialUrlLabel")}
      error={props.error}
    >
      <Input
        value={props.value}
        disabled={props.readOnly}
        maxLength={limits.content.destinationChars}
        placeholder={translator.format("editor.inspector.socialUrlPlaceholder")}
        onChange={(event) => props.onStageUrl(event.target.value)}
        onBlur={(event) => {
          if (event.target.value.trim().length > 0) {
            props.onCommitUrl(event.target.value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            props.onCommitUrl(event.currentTarget.value);
          }
        }}
      />
    </FormField>
  );
}

function SocialNewRow(
  props: SocialEditorCommonProps & {
    readonly newNetwork: PendingInputEntry;
    readonly newUrl: PendingInputEntry | undefined;
    readonly onStageUrl: (raw: string) => void;
    readonly onCommitUrl: (raw: string) => void;
  },
): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  return (
    <li className="flex flex-wrap items-end gap-2 rounded-md border border-line p-2">
      <div className="w-32">
        <SocialNetworkSelect
          value={networkValue(props.newNetwork.value)}
          disabled={readOnly}
          onChange={(network) =>
            props.onStagePending({
              blockId: block.id,
              field: "social-new-network",
              value: network,
            })
          }
        />
      </div>
      <div className="min-w-0 flex-1">
        <SocialNewRowField
          error={props.newUrl?.error}
          value={props.newUrl?.value ?? ""}
          readOnly={readOnly}
          onStageUrl={props.onStageUrl}
          onCommitUrl={props.onCommitUrl}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.inspector.socialRemove")}
        onClick={() =>
          clearSocialPending(block.id, pending, props.onClearPending)
        }
      >
        <UiIcon icon={Trash} size={16} />
      </Button>
    </li>
  );
}

function SocialAddButton(props: {
  readonly disabled: boolean;
  readonly onAdd: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={props.disabled}
      onClick={props.onAdd}
    >
      <UiIcon icon={Plus} size={14} />
      <span>{translator.format("editor.inspector.socialAdd")}</span>
    </Button>
  );
}

function SocialIconsEditor(props: SocialEditorCommonProps): ReactElement {
  const translator = useWebTranslator();
  const { block, pending, readOnly } = props;
  const { newNetwork, newUrl, items, stageNewUrl, commitNewUrl } =
    useSocialCommit(props);
  const showNew =
    pending.some(
      (entry) =>
        entry.blockId === block.id && entry.field.startsWith("social-new"),
    ) && newNetwork !== undefined;
  const atLimit = items.length >= limits.content.linksPerPlacement;
  return (
    <div className="space-y-3">
      <p className="text-body font-medium">
        {translator.format("editor.inspector.socialFieldLabel")}
      </p>
      {items.length === 0 && !showNew ? (
        <p className="text-help text-muted">
          {translator.format("editor.inspector.socialEmpty")}
        </p>
      ) : null}
      <ul className="space-y-2">
        {items.map((item, index) => (
          <SocialItemRow
            key={`${item.network}-${String(index)}`}
            {...props}
            item={item}
            index={index}
          />
        ))}
        {showNew ? (
          <SocialNewRow
            {...props}
            newNetwork={newNetwork}
            newUrl={newUrl}
            onStageUrl={stageNewUrl}
            onCommitUrl={commitNewUrl}
          />
        ) : null}
      </ul>
      <SocialAddButton
        disabled={readOnly || atLimit || showNew}
        onAdd={() => {
          props.onStagePending({
            blockId: block.id,
            field: "social-new-network",
            value: "website",
          });
          props.onStagePending({
            blockId: block.id,
            field: "social-new-url",
            value: "",
            error: translator.format("editor.inspector.fieldRequired"),
          });
        }}
      />
    </div>
  );
}

export function SocialIconsInspector(
  props: BlockInspectorFieldsProps,
): ReactElement {
  if (props.block.type !== "social-icons") {
    throw new TypeError("SocialIconsInspector requires a social-icons block");
  }
  return <SocialIconsEditor {...props} block={props.block} />;
}
