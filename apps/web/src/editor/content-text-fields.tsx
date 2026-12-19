import {
  countTextNodes,
  countVisibleTextCharacters,
  linkDestinationSchema,
  TEXT_LIST_MAX_DEPTH,
  textNodesSchema,
  type InlineRunNode,
  type TextLinkRunNode,
  type TextListItemNode,
  type TextListNode,
  type TextNode,
  type TextRunNode,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { Button, ChoicePills } from "@saas/ui";
import { useState, type ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import type { TextBlockDraft } from "./content-blocks";
import {
  AddActionButton,
  ContentInput,
  RemoveIconButton,
  SectionLabel,
  firstError,
  hasPending,
  pendingValue,
  validateMaxLength,
  type BlockFieldsProps,
  type ContentFieldHandlers,
} from "./content-fields-common";

/**
 * Structured Text inspector fields (T06.06, D233): paragraphs, bold/italic
 * runs, inline links and ordered/unordered lists nested at most three levels,
 * all inside the shared visible-character and recursive-node budgets. Every
 * unfinished or invalid input is staged as pending, restored after reload and
 * cleared only after its valid replacement persists (D232).
 */

export interface TextFieldsProps extends BlockFieldsProps<TextBlockDraft> {}

type AddMode = "none" | "text" | "link";

/** A list is one node and a new empty item is one more. */
const EMPTY_LIST_NODE_COST = 2;

function runVisibleChars(run: InlineRunNode): number {
  return run.type === "text" ? run.value.length : run.label.length;
}

function tooLongError(total: number, translator: WebTranslator): string | null {
  return total > limits.content.textBlock
    ? translator.format("editor.content.text.tooLong", {
        max: limits.content.textBlock,
      })
    : null;
}

function validateRunText(
  raw: string,
  otherChars: number,
  translator: WebTranslator,
): string | null {
  return firstError(
    raw.length === 0
      ? translator.format("editor.content.text.runRequired")
      : null,
    validateMaxLength(raw, limits.content.textBlock, translator),
    tooLongError(otherChars + raw.length, translator),
  );
}

function validateLinkLabel(
  raw: string,
  otherChars: number,
  translator: WebTranslator,
): string | null {
  return firstError(
    raw.length === 0
      ? translator.format("editor.content.text.runRequired")
      : null,
    validateMaxLength(raw, limits.text.linkTitle, translator),
    tooLongError(otherChars + raw.length, translator),
  );
}

function validateLinkDestination(
  raw: string,
  translator: WebTranslator,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return translator.format("editor.content.common.fieldRequired");
  }
  return linkDestinationSchema.safeParse(trimmed).success
    ? null
    : translator.format("editor.content.text.invalidDestination");
}

function replaceAt<T>(values: readonly T[], index: number, next: T): T[] {
  return values.map((value, current) => (current === index ? next : value));
}

function toggleMark(run: TextRunNode, mark: "bold" | "italic"): TextRunNode {
  const next = { ...run };
  if (run[mark] === true) {
    delete next[mark];
  } else {
    next[mark] = true;
  }
  return next;
}

function updateListItemAtPath(
  list: TextListNode,
  path: readonly number[],
  updater: (item: TextListItemNode) => TextListItemNode,
): TextListNode {
  const [index, ...rest] = path;
  if (index === undefined) {
    return list;
  }
  return {
    ...list,
    items: list.items.map((item, current) => {
      if (current !== index) {
        return item;
      }
      if (rest.length === 0) {
        return updater(item);
      }
      if (item.sublist === undefined) {
        return item;
      }
      return {
        ...item,
        sublist: updateListItemAtPath(item.sublist, rest, updater),
      };
    }),
  };
}

interface TextEditorContext {
  readonly blockId: string;
  readonly handlers: ContentFieldHandlers;
  readonly totalChars: number;
  readonly nodeCount: number;
}

interface MarkButtonProps {
  readonly label: string;
  readonly active: boolean;
  readonly readOnly: boolean;
  readonly onClick: () => void;
}

function MarkButton({
  label,
  active,
  readOnly,
  onClick,
}: MarkButtonProps): ReactElement {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "primary" : "secondary"}
      aria-pressed={active}
      disabled={readOnly}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

interface RunRowProps {
  readonly context: TextEditorContext;
  readonly fieldPrefix: string;
  readonly runs: readonly InlineRunNode[];
  readonly runIndex: number;
  readonly onReplaceRuns: (nextRuns: InlineRunNode[]) => void;
}

function RunMarkActions({
  run,
  runIndex,
  readOnly,
  onReplace,
  onRemove,
}: {
  readonly run: TextRunNode;
  readonly runIndex: number;
  readonly readOnly: boolean;
  readonly onReplace: (next: TextRunNode) => void;
  readonly onRemove: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MarkButton
        label={translator.format("editor.content.text.boldLabel")}
        active={run.bold === true}
        readOnly={readOnly}
        onClick={() => {
          onReplace(toggleMark(run, "bold"));
        }}
      />
      <MarkButton
        label={translator.format("editor.content.text.italicLabel")}
        active={run.italic === true}
        readOnly={readOnly}
        onClick={() => {
          onReplace(toggleMark(run, "italic"));
        }}
      />
      <RemoveIconButton
        label={translator.format("editor.content.text.removeRunLabel", {
          position: runIndex + 1,
        })}
        disabled={readOnly}
        onClick={onRemove}
      />
    </div>
  );
}

function TextRunRow({
  context,
  fieldPrefix,
  runs,
  runIndex,
  run,
  onReplaceRuns,
}: RunRowProps & { readonly run: TextRunNode }): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers, totalChars } = context;
  const field = `${fieldPrefix}.${runIndex}.value`;
  const otherChars = totalChars - run.value.length;
  const raw = pendingValue(handlers.pending, blockId, field) ?? run.value;
  const pending = hasPending(handlers.pending, blockId, field);
  const error = pending ? validateRunText(raw, otherChars, translator) : null;
  const replace = (next: TextRunNode): void => {
    onReplaceRuns(replaceAt(runs, runIndex, next));
  };
  return (
    <div className="space-y-2 rounded-md border border-line p-2">
      <ContentInput
        label={translator.format("editor.content.text.runTextLabel")}
        value={raw}
        error={error}
        placeholder={translator.format(
          "editor.content.text.runTextPlaceholder",
        )}
        readOnly={handlers.readOnly}
        maxLength={limits.content.textBlock}
        onChange={(next) => {
          if (validateRunText(next, otherChars, translator) !== null) {
            handlers.onStagePending({ blockId, field, value: next });
            return;
          }
          replace({ ...run, value: next });
          handlers.onClearPending(blockId, field);
        }}
      />
      <RunMarkActions
        run={run}
        runIndex={runIndex}
        readOnly={handlers.readOnly}
        onReplace={replace}
        onRemove={() => {
          handlers.onClearPending(blockId);
          onReplaceRuns(runs.filter((_, index) => index !== runIndex));
        }}
      />
    </div>
  );
}

function LinkRunLabelInput({
  context,
  fieldPrefix,
  runs,
  runIndex,
  run,
  onReplaceRuns,
}: RunRowProps & { readonly run: TextLinkRunNode }): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers, totalChars } = context;
  const field = `${fieldPrefix}.${runIndex}.label`;
  const otherChars = totalChars - runVisibleChars(run);
  const value = pendingValue(handlers.pending, blockId, field) ?? run.label;
  const error = hasPending(handlers.pending, blockId, field)
    ? validateLinkLabel(value, otherChars, translator)
    : null;
  const replace = (label: string): void => {
    onReplaceRuns(replaceAt(runs, runIndex, { ...run, label }));
  };
  return (
    <ContentInput
      label={translator.format("editor.content.text.runLinkLabel")}
      value={value}
      error={error}
      placeholder={translator.format(
        "editor.content.text.runLinkLabelPlaceholder",
      )}
      required
      readOnly={handlers.readOnly}
      maxLength={limits.text.linkTitle}
      onChange={(next) => {
        if (validateLinkLabel(next, otherChars, translator) !== null) {
          handlers.onStagePending({ blockId, field, value: next });
          return;
        }
        replace(next);
        handlers.onClearPending(blockId, field);
      }}
    />
  );
}

function LinkRunDestinationInput({
  context,
  fieldPrefix,
  runs,
  runIndex,
  run,
  onReplaceRuns,
}: RunRowProps & { readonly run: TextLinkRunNode }): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers } = context;
  const field = `${fieldPrefix}.${runIndex}.destination`;
  const value =
    pendingValue(handlers.pending, blockId, field) ?? run.destination;
  const error = hasPending(handlers.pending, blockId, field)
    ? validateLinkDestination(value, translator)
    : null;
  const replace = (destination: string): void => {
    onReplaceRuns(
      replaceAt(runs, runIndex, { ...run, destination: destination.trim() }),
    );
  };
  return (
    <ContentInput
      label={translator.format("editor.content.text.runDestinationLabel")}
      value={value}
      error={error}
      placeholder={translator.format(
        "editor.content.text.runDestinationPlaceholder",
      )}
      required
      readOnly={handlers.readOnly}
      maxLength={limits.content.destinationChars}
      onChange={(next) => {
        if (validateLinkDestination(next, translator) !== null) {
          handlers.onStagePending({ blockId, field, value: next });
          return;
        }
        replace(next);
        handlers.onClearPending(blockId, field);
      }}
    />
  );
}

function LinkRunRow(
  props: RunRowProps & { readonly run: TextLinkRunNode },
): ReactElement {
  const translator = useWebTranslator();
  const { context, runs, runIndex, onReplaceRuns } = props;
  const { blockId, handlers } = context;
  return (
    <div className="space-y-2 rounded-md border border-line p-2">
      <LinkRunLabelInput {...props} run={props.run} />
      <LinkRunDestinationInput {...props} run={props.run} />
      <div className="flex flex-wrap items-center gap-2">
        <RemoveIconButton
          label={translator.format("editor.content.text.removeRunLabel", {
            position: runIndex + 1,
          })}
          disabled={handlers.readOnly}
          onClick={() => {
            handlers.onClearPending(blockId);
            onReplaceRuns(runs.filter((_, index) => index !== runIndex));
          }}
        />
      </div>
    </div>
  );
}

function RunRow(
  props: RunRowProps & { readonly run: InlineRunNode },
): ReactElement {
  return props.run.type === "text" ? (
    <TextRunRow {...props} run={props.run} />
  ) : (
    <LinkRunRow {...props} run={props.run} />
  );
}

interface AddFormProps {
  readonly context: TextEditorContext;
  readonly fieldPrefix: string;
  readonly onAddRun: (run: InlineRunNode) => void;
  readonly close: () => void;
}

function AddFormButtons({
  addLabel,
  readOnly,
  disabled,
  onAdd,
  onCancel,
}: {
  readonly addLabel: string;
  readonly readOnly: boolean;
  readonly disabled: boolean;
  readonly onAdd: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AddActionButton
        label={addLabel}
        disabled={readOnly || disabled}
        onClick={onAdd}
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={readOnly}
        onClick={onCancel}
      >
        {translator.format("editor.content.common.cancel")}
      </Button>
    </div>
  );
}

function AddTextForm({
  context,
  fieldPrefix,
  onAddRun,
  close,
}: AddFormProps): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers, totalChars, nodeCount } = context;
  const field = `${fieldPrefix}.addText.value`;
  const [value, setValue] = useState(
    () => pendingValue(handlers.pending, blockId, field) ?? "",
  );
  const error = validateRunText(value, totalChars, translator);
  const cancel = (): void => {
    handlers.onClearPending(blockId, field);
    close();
  };
  return (
    <div className="space-y-2 rounded-md border border-line p-2">
      <ContentInput
        label={translator.format("editor.content.text.runTextLabel")}
        value={value}
        error={hasPending(handlers.pending, blockId, field) ? error : null}
        placeholder={translator.format(
          "editor.content.text.runTextPlaceholder",
        )}
        readOnly={handlers.readOnly}
        maxLength={limits.content.textBlock}
        onChange={(next) => {
          setValue(next);
          handlers.onStagePending({ blockId, field, value: next });
        }}
      />
      <AddFormButtons
        addLabel={translator.format("editor.content.text.addTextRun")}
        readOnly={handlers.readOnly}
        disabled={error !== null || nodeCount >= limits.content.nodesPerBlock}
        onAdd={() => {
          onAddRun({ type: "text", value });
          handlers.onClearPending(blockId, field);
          close();
        }}
        onCancel={cancel}
      />
    </div>
  );
}

function AddLinkInputs({
  context,
  label,
  destination,
  labelError,
  destinationError,
  labelField,
  destinationField,
  onChange,
}: {
  readonly context: TextEditorContext;
  readonly label: string;
  readonly destination: string;
  readonly labelError: string | null;
  readonly destinationError: string | null;
  readonly labelField: string;
  readonly destinationField: string;
  readonly onChange: (nextLabel: string, nextDestination: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers } = context;
  return (
    <>
      <ContentInput
        label={translator.format("editor.content.text.runLinkLabel")}
        value={label}
        error={
          hasPending(handlers.pending, blockId, labelField) ? labelError : null
        }
        placeholder={translator.format(
          "editor.content.text.runLinkLabelPlaceholder",
        )}
        required
        readOnly={handlers.readOnly}
        maxLength={limits.text.linkTitle}
        onChange={(next) => {
          onChange(next, destination);
        }}
      />
      <ContentInput
        label={translator.format("editor.content.text.runDestinationLabel")}
        value={destination}
        error={
          hasPending(handlers.pending, blockId, destinationField)
            ? destinationError
            : null
        }
        placeholder={translator.format(
          "editor.content.text.runDestinationPlaceholder",
        )}
        required
        readOnly={handlers.readOnly}
        maxLength={limits.content.destinationChars}
        onChange={(next) => {
          onChange(label, next);
        }}
      />
    </>
  );
}

function useAddLinkForm(context: TextEditorContext, fieldPrefix: string) {
  const translator = useWebTranslator();
  const { blockId, handlers, totalChars } = context;
  const labelField = `${fieldPrefix}.addLink.label`;
  const destinationField = `${fieldPrefix}.addLink.destination`;
  const [label, setLabel] = useState(
    () => pendingValue(handlers.pending, blockId, labelField) ?? "",
  );
  const [destination, setDestination] = useState(
    () => pendingValue(handlers.pending, blockId, destinationField) ?? "",
  );
  const stagePair = (nextLabel: string, nextDestination: string): void => {
    setLabel(nextLabel);
    setDestination(nextDestination);
    handlers.onStagePending({ blockId, field: labelField, value: nextLabel });
    handlers.onStagePending({
      blockId,
      field: destinationField,
      value: nextDestination,
    });
  };
  const clearPending = (): void => {
    handlers.onClearPending(blockId, labelField);
    handlers.onClearPending(blockId, destinationField);
  };
  return {
    label,
    destination,
    labelField,
    destinationField,
    labelError: validateLinkLabel(label, totalChars, translator),
    destinationError: validateLinkDestination(destination, translator),
    stagePair,
    clearPending,
  };
}

function AddLinkForm({
  context,
  fieldPrefix,
  onAddRun,
  close,
}: AddFormProps): ReactElement {
  const translator = useWebTranslator();
  const { handlers, nodeCount } = context;
  const form = useAddLinkForm(context, fieldPrefix);
  const clearAndClose = (): void => {
    form.clearPending();
    close();
  };
  return (
    <div className="space-y-2 rounded-md border border-line p-2">
      <AddLinkInputs
        context={context}
        label={form.label}
        destination={form.destination}
        labelError={form.labelError}
        destinationError={form.destinationError}
        labelField={form.labelField}
        destinationField={form.destinationField}
        onChange={form.stagePair}
      />
      <AddFormButtons
        addLabel={translator.format("editor.content.text.addLinkRun")}
        readOnly={handlers.readOnly}
        disabled={
          form.labelError !== null ||
          form.destinationError !== null ||
          nodeCount >= limits.content.nodesPerBlock
        }
        onAdd={() => {
          onAddRun({
            type: "link",
            label: form.label,
            destination: form.destination.trim(),
          });
          clearAndClose();
        }}
        onCancel={clearAndClose}
      />
    </div>
  );
}

function initialAddMode(
  pending: ContentFieldHandlers["pending"],
  blockId: string,
  fieldPrefix: string,
): AddMode {
  if (
    pending.some(
      (entry) =>
        entry.blockId === blockId &&
        entry.field.startsWith(`${fieldPrefix}.addLink.`),
    )
  ) {
    return "link";
  }
  if (
    pending.some(
      (entry) =>
        entry.blockId === blockId &&
        entry.field.startsWith(`${fieldPrefix}.addText.`),
    )
  ) {
    return "text";
  }
  return "none";
}

function AddRunSection({
  context,
  fieldPrefix,
  onAddRun,
}: {
  readonly context: TextEditorContext;
  readonly fieldPrefix: string;
  readonly onAddRun: (run: InlineRunNode) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers, nodeCount } = context;
  const [mode, setMode] = useState<AddMode>(() =>
    initialAddMode(handlers.pending, blockId, fieldPrefix),
  );
  const close = (): void => {
    setMode("none");
  };
  if (mode === "text") {
    return (
      <AddTextForm
        context={context}
        fieldPrefix={fieldPrefix}
        onAddRun={onAddRun}
        close={close}
      />
    );
  }
  if (mode === "link") {
    return (
      <AddLinkForm
        context={context}
        fieldPrefix={fieldPrefix}
        onAddRun={onAddRun}
        close={close}
      />
    );
  }
  const atMax = nodeCount >= limits.content.nodesPerBlock;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AddActionButton
        label={translator.format("editor.content.text.addTextRun")}
        disabled={handlers.readOnly || atMax}
        onClick={() => {
          setMode("text");
        }}
      />
      <AddActionButton
        label={translator.format("editor.content.text.addLinkRun")}
        disabled={handlers.readOnly || atMax}
        onClick={() => {
          setMode("link");
        }}
      />
    </div>
  );
}

function RunsEditor({
  context,
  fieldPrefix,
  runs,
  onReplaceRuns,
}: {
  readonly context: TextEditorContext;
  readonly fieldPrefix: string;
  readonly runs: readonly InlineRunNode[];
  readonly onReplaceRuns: (nextRuns: InlineRunNode[]) => void;
}): ReactElement {
  return (
    <div className="space-y-2">
      {runs.map((run, runIndex) => (
        <RunRow
          key={runIndex}
          context={context}
          fieldPrefix={fieldPrefix}
          runs={runs}
          runIndex={runIndex}
          run={run}
          onReplaceRuns={onReplaceRuns}
        />
      ))}
      <AddRunSection
        context={context}
        fieldPrefix={fieldPrefix}
        onAddRun={(run) => {
          onReplaceRuns([...runs, run]);
        }}
      />
    </div>
  );
}

function ParagraphEditor({
  context,
  fieldPrefix,
  runs,
  position,
  onReplaceRuns,
  onRemove,
}: {
  readonly context: TextEditorContext;
  readonly fieldPrefix: string;
  readonly runs: readonly InlineRunNode[];
  readonly position: number;
  readonly onReplaceRuns: (nextRuns: InlineRunNode[]) => void;
  readonly onRemove: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div
      role="group"
      aria-label={translator.format("editor.content.text.paragraphLabel", {
        position,
      })}
      className="space-y-2 rounded-md border border-line p-3"
    >
      <SectionLabel
        action={
          <RemoveIconButton
            label={translator.format("editor.content.text.removeParagraph", {
              position,
            })}
            disabled={context.handlers.readOnly}
            onClick={onRemove}
          />
        }
      >
        {translator.format("editor.content.text.paragraphLabel", { position })}
      </SectionLabel>
      <RunsEditor
        context={context}
        fieldPrefix={fieldPrefix}
        runs={runs}
        onReplaceRuns={onReplaceRuns}
      />
    </div>
  );
}

function ListOrderPicker({
  ordered,
  readOnly,
  onChange,
}: {
  readonly ordered: boolean;
  readonly readOnly: boolean;
  readonly onChange: (ordered: boolean) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <ChoicePills<"ordered" | "unordered">
      label={translator.format("editor.content.text.listOrderLabel")}
      value={ordered ? "ordered" : "unordered"}
      onValueChange={(value) => {
        onChange(value === "ordered");
      }}
      options={[
        {
          value: "unordered",
          label: translator.format("editor.content.text.listUnordered"),
          disabled: readOnly,
        },
        {
          value: "ordered",
          label: translator.format("editor.content.text.listOrdered"),
          disabled: readOnly,
        },
      ]}
      variant="segment"
    />
  );
}

interface ListEditorProps {
  readonly context: TextEditorContext;
  readonly list: TextListNode;
  readonly nodeIndex: number;
  /** Item indices from the top-level list to this nested list's parent. */
  readonly itemPath: readonly number[];
  readonly depth: number;
  readonly onReplaceList: (nextList: TextListNode) => void;
  readonly onRemoveList?: (() => void) | undefined;
}

function ItemToolbar({
  readOnly,
  hasSublist,
  canAddNested,
  removeLabel,
  onAddNested,
  onRemoveNested,
  onRemoveItem,
}: {
  readonly readOnly: boolean;
  readonly hasSublist: boolean;
  readonly canAddNested: boolean;
  readonly removeLabel: string;
  readonly onAddNested: () => void;
  readonly onRemoveNested: () => void;
  readonly onRemoveItem: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasSublist ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={readOnly}
          onClick={onRemoveNested}
        >
          {translator.format("editor.content.text.removeNestedList")}
        </Button>
      ) : (
        <AddActionButton
          label={translator.format("editor.content.text.addNestedList")}
          disabled={readOnly || !canAddNested}
          onClick={onAddNested}
        />
      )}
      <RemoveIconButton
        label={removeLabel}
        disabled={readOnly}
        onClick={onRemoveItem}
      />
    </div>
  );
}

function createListItemActions(
  context: TextEditorContext,
  list: TextListNode,
  itemIndex: number,
  updateItem: (
    updater: (current: TextListItemNode) => TextListItemNode,
  ) => void,
  onReplaceList: (nextList: TextListNode) => void,
) {
  const resetPending = (): void => {
    context.handlers.onClearPending(context.blockId);
  };
  return {
    onAddNested: () => {
      resetPending();
      updateItem((current) => ({
        ...current,
        sublist: { type: "list", ordered: false, items: [{ children: [] }] },
      }));
    },
    onRemoveNested: () => {
      resetPending();
      updateItem((current) => {
        const next = { ...current };
        delete next.sublist;
        return next;
      });
    },
    onRemoveItem: () => {
      resetPending();
      onReplaceList({
        ...list,
        items: list.items.filter((_, index) => index !== itemIndex),
      });
    },
  };
}

function ListItemToolbar({
  context,
  list,
  itemIndex,
  item,
  position,
  depth,
  updateItem,
  onReplaceList,
}: {
  readonly context: TextEditorContext;
  readonly list: TextListNode;
  readonly itemIndex: number;
  readonly item: TextListItemNode;
  readonly position: string;
  readonly depth: number;
  readonly updateItem: (
    updater: (current: TextListItemNode) => TextListItemNode,
  ) => void;
  readonly onReplaceList: (nextList: TextListNode) => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { handlers, nodeCount } = context;
  const canAddNested =
    depth < TEXT_LIST_MAX_DEPTH &&
    nodeCount + EMPTY_LIST_NODE_COST <= limits.content.nodesPerBlock;
  const actions = createListItemActions(
    context,
    list,
    itemIndex,
    updateItem,
    onReplaceList,
  );
  return (
    <ItemToolbar
      readOnly={handlers.readOnly}
      hasSublist={item.sublist !== undefined}
      canAddNested={canAddNested}
      removeLabel={translator.format("editor.content.text.removeItem", {
        position,
      })}
      onAddNested={actions.onAddNested}
      onRemoveNested={actions.onRemoveNested}
      onRemoveItem={actions.onRemoveItem}
    />
  );
}

function ListItemRow({
  context,
  list,
  nodeIndex,
  itemPath,
  itemIndex,
  depth,
  onReplaceList,
}: ListEditorProps & { readonly itemIndex: number }): ReactElement {
  const item = list.items[itemIndex];
  if (item === undefined) {
    return <></>;
  }
  const currentPath = [...itemPath, itemIndex];
  const position = currentPath.map((part) => part + 1).join(".");
  const runsPrefix = `nodes.${nodeIndex}.items.${currentPath.join(".")}.runs`;
  const updateItem = (
    updater: (current: TextListItemNode) => TextListItemNode,
  ): void => {
    onReplaceList(updateListItemAtPath(list, [itemIndex], updater));
  };
  return (
    <li className="space-y-3 rounded-md border border-line p-2">
      <RunsEditor
        context={context}
        fieldPrefix={runsPrefix}
        runs={item.children}
        onReplaceRuns={(nextRuns) => {
          updateItem((current) => ({ ...current, children: nextRuns }));
        }}
      />
      <ListItemToolbar
        context={context}
        list={list}
        itemIndex={itemIndex}
        item={item}
        position={position}
        depth={depth}
        updateItem={updateItem}
        onReplaceList={onReplaceList}
      />
      {item.sublist === undefined ? null : (
        <ListEditor
          context={context}
          list={item.sublist}
          nodeIndex={nodeIndex}
          itemPath={currentPath}
          depth={depth + 1}
          onReplaceList={(nextSublist) => {
            updateItem((current) => ({ ...current, sublist: nextSublist }));
          }}
        />
      )}
    </li>
  );
}

function ListHeader({
  context,
  list,
  nodeIndex,
  onReplaceList,
  onRemoveList,
}: ListEditorProps): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers } = context;
  return (
    <>
      <SectionLabel
        action={
          onRemoveList === undefined ? undefined : (
            <RemoveIconButton
              label={translator.format("editor.content.text.removeList", {
                position: nodeIndex + 1,
              })}
              disabled={handlers.readOnly}
              onClick={() => {
                handlers.onClearPending(blockId);
                onRemoveList();
              }}
            />
          )
        }
      >
        {list.ordered
          ? translator.format("editor.content.text.orderedTag")
          : translator.format("editor.content.text.unorderedTag")}
      </SectionLabel>
      <ListOrderPicker
        ordered={list.ordered}
        readOnly={handlers.readOnly}
        onChange={(ordered) => {
          handlers.onClearPending(blockId);
          onReplaceList({ ...list, ordered });
        }}
      />
    </>
  );
}

function ListItems({
  context,
  list,
  nodeIndex,
  itemPath,
  depth,
  onReplaceList,
}: ListEditorProps): ReactElement {
  const ListTag = list.ordered ? "ol" : "ul";
  return (
    <ListTag className="space-y-2">
      {list.items.map((_item, itemIndex) => (
        <ListItemRow
          key={itemIndex}
          context={context}
          list={list}
          nodeIndex={nodeIndex}
          itemPath={itemPath}
          itemIndex={itemIndex}
          depth={depth}
          onReplaceList={onReplaceList}
        />
      ))}
    </ListTag>
  );
}

function ListDepthNote(): ReactElement {
  const translator = useWebTranslator();
  return (
    <p className="text-help text-muted">
      {translator.format("editor.content.text.listTooDeep", {
        max: TEXT_LIST_MAX_DEPTH,
      })}
    </p>
  );
}

function ListEditor({
  context,
  list,
  nodeIndex,
  itemPath,
  depth,
  onReplaceList,
  onRemoveList,
}: ListEditorProps): ReactElement {
  const translator = useWebTranslator();
  const { blockId, handlers, nodeCount } = context;
  const canAddItem = nodeCount < limits.content.nodesPerBlock;
  const addItem = (): void => {
    handlers.onClearPending(blockId);
    onReplaceList({ ...list, items: [...list.items, { children: [] }] });
  };
  return (
    <div
      role={depth === 1 ? "group" : undefined}
      aria-label={
        depth === 1
          ? translator.format("editor.content.text.listLabel", {
              position: nodeIndex + 1,
            })
          : undefined
      }
      className="space-y-3 rounded-md border border-line p-3"
    >
      {depth === 1 ? (
        <ListHeader
          context={context}
          list={list}
          nodeIndex={nodeIndex}
          itemPath={itemPath}
          depth={depth}
          onReplaceList={onReplaceList}
          onRemoveList={onRemoveList}
        />
      ) : null}
      {depth >= TEXT_LIST_MAX_DEPTH ? <ListDepthNote /> : null}
      <ListItems
        context={context}
        list={list}
        nodeIndex={nodeIndex}
        itemPath={itemPath}
        depth={depth}
        onReplaceList={onReplaceList}
      />
      <AddActionButton
        label={translator.format("editor.content.text.addItem")}
        disabled={handlers.readOnly || !canAddItem}
        onClick={addItem}
      />
    </div>
  );
}

function TextCounts({
  visibleChars,
  nodeCount,
}: {
  readonly visibleChars: number;
  readonly nodeCount: number;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-help text-muted">
      <span role="status">
        {translator.format("editor.content.text.visibleCount", {
          used: visibleChars,
          max: limits.content.textBlock,
        })}
      </span>
      <span>
        {translator.format("editor.content.text.nodeCount", {
          used: nodeCount,
          max: limits.content.nodesPerBlock,
        })}
      </span>
    </div>
  );
}

function AddNodeActions({
  readOnly,
  canAddNode,
  canAddList,
  onAddParagraph,
  onAddOrdered,
  onAddUnordered,
}: {
  readonly readOnly: boolean;
  readonly canAddNode: boolean;
  readonly canAddList: boolean;
  readonly onAddParagraph: () => void;
  readonly onAddOrdered: () => void;
  readonly onAddUnordered: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AddActionButton
        label={translator.format("editor.content.text.addParagraph")}
        disabled={readOnly || !canAddNode}
        onClick={onAddParagraph}
      />
      <AddActionButton
        label={translator.format("editor.content.text.addOrderedList")}
        disabled={readOnly || !canAddList}
        onClick={onAddOrdered}
      />
      <AddActionButton
        label={translator.format("editor.content.text.addUnorderedList")}
        disabled={readOnly || !canAddList}
        onClick={onAddUnordered}
      />
    </div>
  );
}

interface TextNodeActions {
  readonly replaceNode: (index: number, nextNode: TextNode) => void;
  readonly removeNode: (index: number) => void;
  readonly appendNode: (node: TextNode) => void;
}

function createTextNodeActions(
  block: TextBlockDraft,
  nodes: readonly TextNode[],
  handlers: ContentFieldHandlers,
): TextNodeActions {
  const commitNodes = (nextNodes: TextNode[], target: string): boolean => {
    if (!textNodesSchema.safeParse(nextNodes).success) {
      return false;
    }
    handlers.onUpdateData(block.id, `${block.id}:${target}`, {
      ...block.data,
      nodes: nextNodes,
    });
    return true;
  };
  const commitStructure = (nextNodes: TextNode[], target: string): void => {
    if (commitNodes(nextNodes, target)) {
      handlers.onClearPending(block.id);
    }
  };
  return {
    replaceNode: (index, nextNode) => {
      commitNodes(
        nodes.map((node, current) => (current === index ? nextNode : node)),
        `nodes.${index}`,
      );
    },
    removeNode: (index) => {
      commitStructure(
        nodes.filter((_, current) => current !== index),
        "nodes",
      );
    },
    appendNode: (node) => {
      commitStructure([...nodes, node], "nodes");
    },
  };
}

function TextNodeRow({
  context,
  node,
  nodeIndex,
  actions,
}: {
  readonly context: TextEditorContext;
  readonly node: TextNode;
  readonly nodeIndex: number;
  readonly actions: TextNodeActions;
}): ReactElement {
  if (node.type === "paragraph") {
    return (
      <ParagraphEditor
        context={context}
        fieldPrefix={`nodes.${nodeIndex}.runs`}
        runs={node.children}
        position={nodeIndex + 1}
        onReplaceRuns={(nextRuns) => {
          actions.replaceNode(nodeIndex, {
            type: "paragraph",
            children: nextRuns,
          });
        }}
        onRemove={() => {
          actions.removeNode(nodeIndex);
        }}
      />
    );
  }
  return (
    <ListEditor
      context={context}
      list={node}
      nodeIndex={nodeIndex}
      itemPath={[]}
      depth={1}
      onReplaceList={(nextList) => {
        actions.replaceNode(nodeIndex, nextList);
      }}
      onRemoveList={() => {
        actions.removeNode(nodeIndex);
      }}
    />
  );
}

function TextHeader({
  visibleChars,
  nodeCount,
  isEmpty,
}: {
  readonly visibleChars: number;
  readonly nodeCount: number;
  readonly isEmpty: boolean;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <>
      <div className="space-y-1">
        <p className="text-control font-semibold text-ink">
          {translator.format("editor.content.text.bodyLabel")}
        </p>
        <TextCounts visibleChars={visibleChars} nodeCount={nodeCount} />
      </div>
      {isEmpty ? (
        <p className="text-help text-muted">
          {translator.format("editor.content.text.empty")}
        </p>
      ) : null}
    </>
  );
}

function TextAddActions({
  readOnly,
  nodeCount,
  actions,
}: {
  readonly readOnly: boolean;
  readonly nodeCount: number;
  readonly actions: TextNodeActions;
}): ReactElement {
  return (
    <AddNodeActions
      readOnly={readOnly}
      canAddNode={nodeCount + 1 <= limits.content.nodesPerBlock}
      canAddList={
        nodeCount + EMPTY_LIST_NODE_COST <= limits.content.nodesPerBlock
      }
      onAddParagraph={() => {
        actions.appendNode({ type: "paragraph", children: [] });
      }}
      onAddOrdered={() => {
        actions.appendNode({
          type: "list",
          ordered: true,
          items: [{ children: [] }],
        });
      }}
      onAddUnordered={() => {
        actions.appendNode({
          type: "list",
          ordered: false,
          items: [{ children: [] }],
        });
      }}
    />
  );
}

export function TextFields({
  block,
  pending,
  readOnly,
  onUpdateData,
  onStagePending,
  onClearPending,
}: TextFieldsProps): ReactElement {
  const nodes = block.data.nodes ?? [];
  const visibleChars = countVisibleTextCharacters(nodes);
  const nodeCount = countTextNodes(nodes);
  const handlers: ContentFieldHandlers = {
    pending,
    readOnly,
    onUpdateData,
    onStagePending,
    onClearPending,
  };
  const context: TextEditorContext = {
    blockId: block.id,
    handlers,
    totalChars: visibleChars,
    nodeCount,
  };
  const actions = createTextNodeActions(block, nodes, handlers);
  return (
    <div className="space-y-4">
      <TextHeader
        visibleChars={visibleChars}
        nodeCount={nodeCount}
        isEmpty={nodes.length === 0}
      />
      {nodes.map((node, nodeIndex) => (
        <TextNodeRow
          key={nodeIndex}
          context={context}
          node={node}
          nodeIndex={nodeIndex}
          actions={actions}
        />
      ))}
      <TextAddActions
        readOnly={readOnly}
        nodeCount={nodeCount}
        actions={actions}
      />
    </div>
  );
}
