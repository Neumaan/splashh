import type {
  BlockDraft,
  PageDocumentV1Draft,
  SectionDraft,
} from "@saas/api-contract";
import {
  sectionColumnCounts,
  sectionNameMaxChars,
  sectionNavLabelMaxChars,
  sectionLayoutKinds,
  sectionsMax,
  type SectionLayoutKind,
} from "@saas/config/sections";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  Switch,
} from "@saas/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@saas/ui";
import { CaretDown, CaretUp, Trash, UiIcon } from "@saas/ui/icons";
import { useCallback, useState, type ReactElement } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import { getBlockRegistryEntry } from "./block-registry";
import type { CommandContext } from "./workspace-commands";
import {
  addSectionCommand,
  deleteSectionCommand,
  moveBlockIntoSectionCommand,
  moveSectionChildOutCommand,
  moveSectionCommand,
  renameSectionCommand,
  setSectionLayoutCommand,
  setSectionNavigationCommand,
} from "./workspace-commands";

/**
 * The section management surface (T08.06): one card listing the named
 * top-level sections with rename, reorder, navigation opt-in and the
 * Keep-blocks/destructive delete choice, plus the grouping controls —
 * ungrouped blocks move into a section (confirming the pin clear when a
 * pinned block moves in) and section children move back out. Every edit goes
 * through the pure section commands and therefore the bounded undo history.
 */

export interface SectionPanelProps {
  readonly document: PageDocumentV1Draft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function blockSummary(block: BlockDraft, translator: WebTranslator): string {
  switch (block.type) {
    case "link":
      return (
        block.data.title ??
        block.data.destination ??
        translator.format(getBlockRegistryEntry("link").labelKey)
      );
    case "header":
      return (
        block.data.text ??
        translator.format(getBlockRegistryEntry("header").labelKey)
      );
    default:
      return translator.format(getBlockRegistryEntry(block.type).labelKey);
  }
}

interface SectionNameControlProps {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function SectionNameControl({
  section,
  context,
  readOnly,
}: SectionNameControlProps): ReactElement {
  const translator = useWebTranslator();
  const [nameValue, setNameValue] = useState(section.name ?? "");
  const rename = useCallback(
    (next: string) => {
      setNameValue(next);
      renameSectionCommand(context, section.id, next);
    },
    [context, section.id],
  );
  return (
    <div className="min-w-0 flex-1">
      <FormField
        label={translator.format("editor.sections.nameLabel")}
        error={
          nameValue.trim().length === 0
            ? translator.format("editor.sections.nameRequired")
            : undefined
        }
      >
        <Input
          value={nameValue}
          disabled={readOnly}
          maxLength={sectionNameMaxChars}
          placeholder={translator.format("editor.sections.namePlaceholder")}
          onChange={(event) => rename(event.target.value)}
        />
      </FormField>
    </div>
  );
}

interface SectionNavControlsProps {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function SectionNavControls({
  section,
  context,
  readOnly,
}: SectionNavControlsProps): ReactElement {
  const translator = useWebTranslator();
  const [navLabel, setNavLabel] = useState(section.navigation?.label ?? "");
  const enabled = section.navigation !== undefined;
  const toggle = useCallback(
    (checked: boolean) => {
      setSectionNavigationCommand(context, section.id, checked, navLabel);
    },
    [context, navLabel, section.id],
  );
  const toggleRow = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-body font-medium">
          {translator.format("editor.sections.navigationLabel")}
        </p>
        <p className="text-help text-muted">
          {translator.format("editor.sections.navigationHelp")}
        </p>
      </div>
      <Switch
        checked={enabled}
        disabled={readOnly}
        aria-label={translator.format("editor.sections.navigationLabel")}
        onCheckedChange={toggle}
      />
    </div>
  );
  const labelControl = enabled
    ? navLabelControl(
        section,
        navLabel,
        setNavLabel,
        context,
        readOnly,
        translator,
      )
    : null;
  return (
    <div className="space-y-2">
      {toggleRow}
      {labelControl}
    </div>
  );
}

function navLabelControl(
  section: SectionDraft,
  navLabel: string,
  setNavLabel: (next: string) => void,
  context: CommandContext,
  readOnly: boolean,
  translator: WebTranslator,
): ReactElement {
  return (
    <FormField
      label={translator.format("editor.sections.navigationTextLabel")}
      error={
        navLabel.trim().length === 0
          ? translator.format("editor.sections.navigationTextRequired")
          : undefined
      }
    >
      <Input
        value={navLabel}
        disabled={readOnly}
        maxLength={sectionNavLabelMaxChars}
        placeholder={translator.format(
          "editor.sections.navigationTextPlaceholder",
        )}
        onChange={(event) => {
          setNavLabel(event.target.value);
          setSectionNavigationCommand(
            context,
            section.id,
            true,
            event.target.value,
          );
        }}
      />
    </FormField>
  );
}

/** The T08.04 per-section layout picker: one undoable page-state edit per
 * change, an inline refusal message for an incompatible switch (never a
 * content loss), and a column-count picker for grid and cards. */
function SectionLayoutControls({
  section,
  context,
  readOnly,
}: {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}): ReactElement {
  const translator = useWebTranslator();
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const layout = section.layout ?? "list";
  const changeLayout = (next: string): void => {
    const chosen = parseSectionLayout(next);
    const error = setSectionLayoutCommand(context, section.id, chosen);
    setLayoutError(
      error === "incompatible"
        ? translator.format("editor.sections.layoutIncompatibleInline")
        : null,
    );
  };
  return (
    <div className="space-y-2">
      <LayoutKindSelect
        layout={layout}
        readOnly={readOnly}
        onChange={changeLayout}
      />
      <LayoutColumnsSelect
        section={section}
        context={context}
        readOnly={readOnly}
      />
      {layoutError !== null ? (
        <p className="text-help text-warn-fg" role="alert">
          {layoutError}
        </p>
      ) : null}
    </div>
  );
}

/** Type guard: the picker's value names one of the configured layout kinds. */
function isSectionLayoutKind(
  value: string,
): value is SectionLayoutKind {
  return (sectionLayoutKinds as readonly string[]).includes(value);
}

/** Parses the picker's value back into the layout kind or its default. */
function parseSectionLayout(
  next: string,
): SectionLayoutKind | undefined {
  return isSectionLayoutKind(next) && next !== "list" ? next : undefined;
}

/** The layout-kind picker itself. */
function LayoutKindSelect({
  layout,
  readOnly,
  onChange,
}: {
  readonly layout: SectionLayoutKind;
  readonly readOnly: boolean;
  readonly onChange: (next: string) => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format("editor.sections.layoutLabel")}
      <select
        aria-label={translator.format("editor.sections.layoutLabel")}
        disabled={readOnly}
        value={layout}
        onChange={(event) => onChange(event.target.value)}
      >
        {sectionLayoutKinds.map((kind) => (
          <option key={kind} value={kind}>
            {translator.format(SECTION_LAYOUT_LABEL_KEYS[kind])}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The grid/cards column-count picker, absent for the other kinds. */
function LayoutColumnsSelect({
  section,
  context,
  readOnly,
}: {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}): ReactElement | null {
  const translator = useWebTranslator();
  const layout = section.layout;
  if (layout !== "grid" && layout !== "cards") {
    return null;
  }
  const counts = sectionColumnCounts[layout];
  const columns = section.columns ?? counts.default;
  const changeColumns = (next: string): void => {
    const value = Number.parseInt(next, 10);
    if (!Number.isInteger(value)) return;
    setSectionLayoutCommand(context, section.id, layout, value);
  };
  return (
    <label className="flex flex-col gap-1 text-control">
      {translator.format("editor.sections.layoutColumnsLabel")}
      <select
        aria-label={translator.format("editor.sections.layoutColumnsLabel")}
        disabled={readOnly}
        value={String(columns)}
        onChange={(event) => changeColumns(event.target.value)}
      >
        {Array.from(
          { length: counts.max - counts.default + 1 },
          (_, index) => counts.default + index,
        ).map((count) => (
          <option key={count} value={String(count)}>
            {translator.format("editor.sections.layoutColumnCount", {
              count,
            })}
          </option>
        ))}
      </select>
    </label>
  );
}

const SECTION_LAYOUT_LABEL_KEYS = {
  list: "editor.sections.layoutValueList",
  grid: "editor.sections.layoutValueGrid",
  cards: "editor.sections.layoutValueCards",
  carousel: "editor.sections.layoutValueCarousel",
  banner: "editor.sections.layoutValueBanner",
} as const satisfies Record<SectionLayoutKind, string>;

interface SectionChildrenListProps {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function SectionChildrenList({
  section,
  context,
  readOnly,
}: SectionChildrenListProps): ReactElement {
  const translator = useWebTranslator();
  const children = section.blocks ?? [];
  return (
    <div className="space-y-1">
      <p className="text-help text-muted">
        {translator.format("editor.sections.badgeChildren", {
          count: children.length,
        })}
      </p>
      {children.map((child) => (
        <div
          key={child.id}
          className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1"
        >
          <span className="min-w-0 flex-1 truncate text-body">
            {blockSummary(child, translator)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={readOnly}
            aria-label={translator.format("editor.sections.moveOutLong", {
              label: blockSummary(child, translator),
            })}
            onClick={() => moveSectionChildOutCommand(context, child.id)}
          >
            <span>{translator.format("editor.sections.moveOutShort")}</span>
          </Button>
        </div>
      ))}
    </div>
  );
}

function deleteDialogHeading(
  section: SectionDraft,
  childCount: number,
  translator: WebTranslator,
): ReactElement {
  return (
    <>
      <AlertDialogTitle>
        {translator.format("editor.sections.deleteTitle", {
          label: section.name ?? "",
        })}
      </AlertDialogTitle>
      <AlertDialogDescription>
        {translator.format("editor.sections.deleteDescription", {
          count: childCount,
        })}
      </AlertDialogDescription>
    </>
  );
}

function deleteNameField(
  typedName: string,
  setTypedName: (next: string) => void,
  nameMatches: boolean,
  translator: WebTranslator,
): ReactElement {
  return (
    <FormField
      label={translator.format("editor.sections.deleteConfirmName")}
      error={
        nameMatches
          ? undefined
          : translator.format("editor.sections.deleteInvalidName")
      }
    >
      <Input
        value={typedName}
        maxLength={sectionNameMaxChars}
        onChange={(event) => setTypedName(event.target.value)}
      />
    </FormField>
  );
}

function deleteFooterActions(
  childCount: number,
  nameMatches: boolean,
  remove: (mode: "keep-blocks" | "delete-with-blocks") => void,
  translator: WebTranslator,
): ReactElement {
  return (
    <>
      <AlertDialogCancel>
        {translator.format("editor.sections.cancel")}
      </AlertDialogCancel>
      <AlertDialogAction
        disabled={childCount === 0 ? false : !nameMatches}
        onClick={() => remove("keep-blocks")}
      >
        {translator.format("editor.sections.deleteKeepBlocks")}
      </AlertDialogAction>
      <AlertDialogAction
        disabled={childCount === 0 || !nameMatches}
        onClick={() => remove("delete-with-blocks")}
      >
        {translator.format("editor.sections.deleteWithBlocks")}
      </AlertDialogAction>
    </>
  );
}

interface SectionDeleteDialogProps {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function SectionDeleteDialog({
  section,
  context,
  readOnly,
}: SectionDeleteDialogProps): ReactElement {
  const translator = useWebTranslator();
  const [open, setOpen] = useState(false);
  const [typedName, setTypedName] = useState("");
  const childCount = (section.blocks ?? []).length;
  const nameMatches = typedName === section.name;
  const remove = (mode: "keep-blocks" | "delete-with-blocks"): void => {
    deleteSectionCommand(context, section.id, mode);
    setOpen(false);
    setTypedName("");
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        onClick={() => setOpen(true)}
      >
        <UiIcon icon={Trash} size={16} />
        <span>{translator.format("editor.sections.deleteButton")}</span>
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            {deleteDialogHeading(section, childCount, translator)}
          </AlertDialogHeader>
          {childCount > 0
            ? deleteNameField(typedName, setTypedName, nameMatches, translator)
            : null}
          <AlertDialogFooter>
            {deleteFooterActions(childCount, nameMatches, remove, translator)}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface SectionRowProps {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}

function SectionRow({
  section,
  context,
  readOnly,
}: SectionRowProps): ReactElement {
  return (
    <li className="space-y-2 rounded-lg border border-line bg-card p-3">
      <div className="flex items-center gap-2">
        <SectionNameControl
          section={section}
          context={context}
          readOnly={readOnly}
        />
        <SectionRowActions
          section={section}
          context={context}
          readOnly={readOnly}
        />
      </div>
      <SectionLayoutControls
        section={section}
        context={context}
        readOnly={readOnly}
      />
      <SectionNavControls
        section={section}
        context={context}
        readOnly={readOnly}
      />
      <SectionChildrenList
        section={section}
        context={context}
        readOnly={readOnly}
      />
    </li>
  );
}

/** The move-up/move-down/delete controls of one section row. */
function SectionRowActions({
  section,
  context,
  readOnly,
}: {
  readonly section: SectionDraft;
  readonly context: CommandContext;
  readonly readOnly: boolean;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.sections.moveUp", {
          label: section.name ?? "",
        })}
        onClick={() => moveSectionCommand(context, section.id, "up")}
      >
        <UiIcon icon={CaretUp} size={16} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly}
        aria-label={translator.format("editor.sections.moveDown", {
          label: section.name ?? "",
        })}
        onClick={() => moveSectionCommand(context, section.id, "down")}
      >
        <UiIcon icon={CaretDown} size={16} />
      </Button>
      <SectionDeleteDialog
        section={section}
        context={context}
        readOnly={readOnly}
      />
    </div>
  );
}

interface PinClearDialogProps {
  readonly pinClear: { block: BlockDraft; sectionId: string } | null;
  readonly sections: readonly SectionDraft[];
  readonly context: CommandContext;
  readonly onClose: () => void;
}

function PinClearDialog({
  pinClear,
  sections,
  context,
  onClose,
}: PinClearDialogProps): ReactElement {
  const translator = useWebTranslator();
  if (pinClear === null) {
    return <Dialog open={false} onOpenChange={() => undefined} />;
  }
  const target = sections.find((section) => section.id === pinClear.sectionId);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent closeLabel={translator.format("common.close")}>
        <DialogHeader>
          <DialogTitle>
            {translator.format("editor.sections.pinClearTitle")}
          </DialogTitle>
          <DialogDescription>
            {translator.format("editor.sections.pinClearDescription", {
              label: blockSummary(pinClear.block, translator),
              section: target?.name ?? "",
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            <span>{translator.format("editor.sections.cancel")}</span>
          </Button>
          <Button
            type="button"
            onClick={() => {
              moveBlockIntoSectionCommand(
                context,
                pinClear.block.id,
                pinClear.sectionId,
                true,
              );
              onClose();
            }}
          >
            <span>{translator.format("editor.sections.pinClearConfirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function sectionSelect(
  sections: readonly SectionDraft[],
  target: string,
  readOnly: boolean,
  movable: boolean,
  summary: string,
  setTarget: (next: string) => void,
  translator: WebTranslator,
): ReactElement {
  return (
    <select
      className="rounded-md border border-control-border bg-card px-2 py-1 text-control"
      aria-label={translator.format("editor.sections.moveIntoLabel", {
        label: summary,
      })}
      disabled={readOnly || !movable}
      value={target}
      onChange={(event) => setTarget(event.target.value)}
    >
      <option value="">
        {translator.format("editor.sections.moveIntoPlaceholder")}
      </option>
      {sections.map((section) => (
        <option key={section.id} value={section.id}>
          {section.name}
        </option>
      ))}
    </select>
  );
}

interface UngroupedRowProps {
  readonly block: BlockDraft;
  readonly sections: readonly SectionDraft[];
  readonly context: CommandContext;
  readonly readOnly: boolean;
  readonly onPinClear: (block: BlockDraft, sectionId: string) => void;
}

function UngroupedRow({
  block,
  sections,
  context,
  readOnly,
  onPinClear,
}: UngroupedRowProps): ReactElement {
  const translator = useWebTranslator();
  const [target, setTarget] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);
  const summary = blockSummary(block, translator);
  const movable = sections.length > 0;
  const move = (): void => {
    if (target === "") return;
    const error = moveBlockIntoSectionCommand(context, block.id, target, false);
    if (error === "pin-clear-required") {
      onPinClear(block, target);
      return;
    }
    if (error === "incompatible-child") {
      setMoveError(
        translator.format("editor.sections.moveInIncompatibleInline"),
      );
      return;
    }
    setMoveError(null);
    setTarget("");
  };
  return (
    <li className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1">
      <span className="min-w-0 flex-1 truncate text-body">{summary}</span>
      {block.visibility.pinned ? (
        <span className="text-help text-muted">
          {translator.format("editor.list.badgePinned")}
        </span>
      ) : null}
      {sectionSelect(
        sections,
        target,
        readOnly,
        movable,
        summary,
        setTarget,
        translator,
      )}
      <MoveIntoButton
        summary={summary}
        disabled={readOnly || !movable || target === ""}
        onMove={move}
      />
      {moveError !== null ? (
        <p className="text-help text-warn-fg" role="alert">
          {moveError}
        </p>
      ) : null}
    </li>
  );
}

/** The visible Move-into-section button of one ungrouped row. */
function MoveIntoButton({
  summary,
  disabled,
  onMove,
}: {
  readonly summary: string;
  readonly disabled: boolean;
  readonly onMove: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      aria-label={translator.format("editor.sections.moveIntoButtonLong", {
        label: summary,
      })}
      onClick={onMove}
    >
      <span>{translator.format("editor.sections.moveIntoButton")}</span>
    </Button>
  );
}

interface AddSectionFormProps {
  readonly context: CommandContext;
  readonly readOnly: boolean;
  readonly limitReached: boolean;
}

function AddSectionForm({
  context,
  readOnly,
  limitReached,
}: AddSectionFormProps): ReactElement {
  const translator = useWebTranslator();
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const add = (): void => {
    const error = addSectionCommand(context, newName);
    if (error === "invalid-name") {
      setAddError(
        newName.trim().length === 0
          ? translator.format("editor.sections.nameRequired")
          : translator.format("editor.sections.nameTooLong", {
              max: sectionNameMaxChars,
            }),
      );
      return;
    }
    setAddError(null);
    setNewName("");
  };
  return (
    <FormField
      label={translator.format("editor.sections.addTitle")}
      error={addError ?? undefined}
    >
      <div className="flex items-center gap-2">
        <Input
          value={newName}
          disabled={readOnly || limitReached}
          maxLength={sectionNameMaxChars}
          placeholder={translator.format("editor.sections.namePlaceholder")}
          onChange={(event) => setNewName(event.target.value)}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={readOnly || limitReached}
          onClick={add}
        >
          <span>{translator.format("editor.sections.addButton")}</span>
        </Button>
      </div>
    </FormField>
  );
}

interface UngroupedBlocksProps {
  readonly ungrouped: readonly BlockDraft[];
  readonly sections: readonly SectionDraft[];
  readonly context: CommandContext;
  readonly readOnly: boolean;
  readonly onPinClear: (block: BlockDraft, sectionId: string) => void;
}

function UngroupedBlocks({
  ungrouped,
  sections,
  context,
  readOnly,
  onPinClear,
}: UngroupedBlocksProps): ReactElement {
  const translator = useWebTranslator();
  if (ungrouped.length === 0) {
    return (
      <p className="text-help text-muted">
        {translator.format("editor.sections.ungroupedEmpty")}
      </p>
    );
  }
  return (
    <section
      className="space-y-2"
      aria-label={translator.format("editor.sections.ungroupedTitle")}
    >
      <h3 className="text-body font-medium">
        {translator.format("editor.sections.ungroupedTitle")}
      </h3>
      <p className="text-help text-muted">
        {translator.format("editor.sections.ungroupedDescription")}
      </p>
      <ul className="space-y-1">
        {ungrouped.map((block) => (
          <UngroupedRow
            key={block.id}
            block={block}
            sections={sections}
            context={context}
            readOnly={readOnly}
            onPinClear={onPinClear}
          />
        ))}
      </ul>
    </section>
  );
}

function documentSections(pageDocument: PageDocumentV1Draft): SectionDraft[] {
  return (pageDocument.blocks ?? []).filter(
    (item): item is SectionDraft => item.type === "section",
  );
}

function documentUngrouped(pageDocument: PageDocumentV1Draft): BlockDraft[] {
  return (pageDocument.blocks ?? []).filter(
    (item): item is BlockDraft => item.type !== "section",
  );
}

interface PanelContentInput {
  readonly context: CommandContext;
  readonly readOnly: boolean;
  readonly limitReached: boolean;
  readonly sections: readonly SectionDraft[];
  readonly ungrouped: readonly BlockDraft[];
  readonly sectionRows: ReactElement;
  readonly pinClear: { block: BlockDraft; sectionId: string } | null;
  readonly setPinClear: (
    next: { block: BlockDraft; sectionId: string } | null,
  ) => void;
}

function panelContent(input: PanelContentInput): ReactElement {
  return (
    <>
      <AddSectionForm
        context={input.context}
        readOnly={input.readOnly}
        limitReached={input.limitReached}
      />
      {input.sectionRows}
      <UngroupedBlocks
        ungrouped={input.ungrouped}
        sections={input.sections}
        context={input.context}
        readOnly={input.readOnly}
        onPinClear={(block, sectionId) =>
          input.setPinClear({ block, sectionId })
        }
      />
      <PinClearDialog
        pinClear={input.pinClear}
        sections={input.sections}
        context={input.context}
        onClose={() => input.setPinClear(null)}
      />
    </>
  );
}

function panelDescription(
  limitReached: boolean,
  translator: WebTranslator,
): string {
  return limitReached
    ? translator.format("editor.sections.limitReached", { max: sectionsMax })
    : translator.format("editor.sections.description");
}

export function SectionPanel({
  document: pageDocument,
  context,
  readOnly,
}: SectionPanelProps): ReactElement {
  const translator = useWebTranslator();
  const [pinClear, setPinClear] = useState<{
    block: BlockDraft;
    sectionId: string;
  } | null>(null);
  const sections = documentSections(pageDocument);
  const ungrouped = documentUngrouped(pageDocument);
  const limitReached = sections.length >= sectionsMax;
  const sectionRows =
    sections.length === 0 ? (
      <EmptyState
        title={translator.format("editor.sections.emptyTitle")}
        description={translator.format("editor.sections.emptyDescription")}
      />
    ) : (
      <ol
        className="space-y-2"
        aria-label={translator.format("editor.sections.title")}
      >
        {sections.map((section) => (
          <SectionRow
            key={section.id}
            section={section}
            context={context}
            readOnly={readOnly}
          />
        ))}
      </ol>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("editor.sections.title")}</CardTitle>
        <CardDescription>
          {panelDescription(limitReached, translator)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {panelContent({
          context,
          readOnly,
          limitReached,
          sections,
          ungrouped,
          sectionRows,
          pinClear,
          setPinClear,
        })}
      </CardContent>
    </Card>
  );
}
