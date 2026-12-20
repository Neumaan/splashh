import type { BlockDraft } from "@saas/api-contract";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@saas/ui";
import { CaretDown, CaretUp, DotsThreeVertical, UiIcon } from "@saas/ui/icons";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type RefObject,
} from "react";

import { useWebTranslator } from "../lib/i18n";
import {
  getBlockRegistryEntry,
  isBlockPublishComplete,
} from "./block-registry";

export interface BlockListProps {
  readonly blocks: readonly BlockDraft[];
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly focusBlockId?: string | null | undefined;
  readonly focusToken?: number | undefined;
  readonly onSelect: (blockId: string) => void;
  readonly onMove: (blockId: string, direction: "up" | "down") => void;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
}

const BLOCK_INDEX_ATTRIBUTE = "data-block-index";

function blockSummaryText(block: BlockDraft, fallbackLabel: string): string {
  switch (block.type) {
    case "link":
      return block.data.title ?? block.data.destination ?? fallbackLabel;
    case "header":
      return block.data.text ?? fallbackLabel;
    case "image":
      return block.data.alt ?? fallbackLabel;
    case "video":
    case "music":
      return block.data.url ?? fallbackLabel;
    default:
      return fallbackLabel;
  }
}

function indexFromPoint(clientX: number, clientY: number): number | null {
  const element = document.elementFromPoint(clientX, clientY);
  const row = element?.closest(`[${BLOCK_INDEX_ATTRIBUTE}]`);
  if (row === null || row === undefined) {
    return null;
  }
  const raw = row.getAttribute(BLOCK_INDEX_ATTRIBUTE);
  if (raw === null) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

interface PointerReorderInput {
  readonly readOnly: boolean;
  readonly blocksLength: number;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
}

interface PointerReorderResult {
  readonly dragIndex: number | null;
  readonly dropIndex: number | null;
  readonly startDrag: (index: number, event: ReactPointerEvent) => void;
}

function usePointerReorder(input: PointerReorderInput): PointerReorderResult {
  const { readOnly, blocksLength, onReorder } = input;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const dropRef = useRef<number | null>(null);
  dropRef.current = dropIndex;
  const dragRef = useRef<number | null>(null);
  dragRef.current = dragIndex;

  const startDrag = useCallback(
    (index: number, event: ReactPointerEvent): void => {
      if (readOnly) {
        return;
      }
      event.preventDefault();
      setDragIndex(index);
      setDropIndex(index);
    },
    [readOnly],
  );

  useEffect(() => {
    if (dragIndex === null) {
      return undefined;
    }
    const handleMove = (event: PointerEvent): void => {
      const target = indexFromPoint(event.clientX, event.clientY);
      if (target !== null && target >= 0 && target < blocksLength) {
        setDropIndex(target);
      }
    };
    const finish = (): void => {
      const from = dragRef.current;
      const to = dropRef.current;
      setDragIndex(null);
      setDropIndex(null);
      if (from !== null && to !== null && to !== from) {
        onReorder(from, to);
      }
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [dragIndex, blocksLength, onReorder]);

  return { dragIndex, dropIndex, startDrag };
}

function useFocusRecovery(
  buttonsRef: RefObject<Map<string, HTMLButtonElement> | null>,
  focusBlockId: string | null | undefined,
  focusToken: number | undefined,
  blockCount: number,
): void {
  useEffect(() => {
    if (focusBlockId === null || focusBlockId === undefined) {
      return;
    }
    const target = buttonsRef.current?.get(focusBlockId);
    target?.focus();
  }, [buttonsRef, focusBlockId, focusToken, blockCount]);
}

interface BlockRowBadgesProps {
  readonly block: BlockDraft;
  readonly isComplete: boolean;
}

function BlockRowBadges({
  block,
  isComplete,
}: BlockRowBadgesProps): ReactElement {
  const translator = useWebTranslator();
  const scheduled =
    block.visibility.startsAt !== undefined ||
    block.visibility.endsAt !== undefined;
  return (
    <span className="flex flex-wrap items-center gap-1 pt-0.5">
      {block.visibility.pinned ? (
        <Badge tone="good">
          {translator.format("editor.list.badgePinned")}
        </Badge>
      ) : null}
      {block.visibility.hidden ? (
        <Badge tone="neutral">
          {translator.format("editor.list.badgeHidden")}
        </Badge>
      ) : null}
      {scheduled ? (
        <Badge tone="info">
          {translator.format("editor.list.badgeScheduled")}
        </Badge>
      ) : null}
      {!isComplete ? (
        <Badge tone="warn">
          {translator.format("editor.list.badgeIncomplete")}
        </Badge>
      ) : null}
    </span>
  );
}

interface DragHandleProps {
  readonly label: string;
  readonly disabled: boolean;
  readonly onStartDrag: (event: ReactPointerEvent) => void;
}

function DragHandle({
  label,
  disabled,
  onStartDrag,
}: DragHandleProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={translator.format("editor.list.dragHandle", { label })}
      disabled={disabled}
      onPointerDown={onStartDrag}
      className="inline-flex min-h-target min-w-target shrink-0 touch-none items-center justify-center rounded-md text-muted hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
    >
      <UiIcon icon={DotsThreeVertical} size={18} />
    </button>
  );
}

interface MoveControlsProps {
  readonly summary: string;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly readOnly: boolean;
  readonly onMove: (direction: "up" | "down") => void;
}

function MoveControls({
  summary,
  canMoveUp,
  canMoveDown,
  readOnly,
  onMove,
}: MoveControlsProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly || !canMoveUp}
        aria-label={translator.format("editor.list.moveUp", { label: summary })}
        onClick={() => onMove("up")}
      >
        <UiIcon icon={CaretUp} size={16} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={readOnly || !canMoveDown}
        aria-label={translator.format("editor.list.moveDown", {
          label: summary,
        })}
        onClick={() => onMove("down")}
      >
        <UiIcon icon={CaretDown} size={16} />
      </Button>
    </div>
  );
}

interface BlockRowMainProps {
  readonly block: BlockDraft;
  readonly summary: string;
  readonly typeLabel: string;
  readonly isSelected: boolean;
  readonly isComplete: boolean;
  readonly buttonRef: (node: HTMLButtonElement | null) => void;
  readonly onSelect: () => void;
}

function BlockRowMain(props: BlockRowMainProps): ReactElement {
  const translator = useWebTranslator();
  const entry = getBlockRegistryEntry(props.block.type);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <button
        ref={props.buttonRef}
        type="button"
        onClick={props.onSelect}
        aria-pressed={props.isSelected}
        aria-label={translator.format("editor.list.selectBlock", {
          label: props.summary,
        })}
        className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <UiIcon icon={entry.icon} size={18} />
        <span className="min-w-0 flex-1 truncate text-body font-medium">
          {props.summary}
        </span>
      </button>
      <div className="flex flex-wrap items-center gap-1 px-2 pl-8">
        <span className="text-help text-muted">{props.typeLabel}</span>
        <BlockRowBadges block={props.block} isComplete={props.isComplete} />
      </div>
    </div>
  );
}

interface BlockRowProps {
  readonly block: BlockDraft;
  readonly index: number;
  readonly total: number;
  readonly isSelected: boolean;
  readonly isDragging: boolean;
  readonly isDropTarget: boolean;
  readonly readOnly: boolean;
  readonly buttonRef: (node: HTMLButtonElement | null) => void;
  readonly onSelect: () => void;
  readonly onMove: (direction: "up" | "down") => void;
  readonly onStartDrag: (event: ReactPointerEvent) => void;
}

function BlockRow(props: BlockRowProps): ReactElement {
  const translator = useWebTranslator();
  const { block, index, readOnly } = props;
  const entry = getBlockRegistryEntry(block.type);
  const typeLabel = translator.format(entry.labelKey);
  const summary = blockSummaryText(block, typeLabel);
  return (
    <li
      data-block-index={index}
      className={`flex items-center gap-2 rounded-lg border p-2 transition-colors ${
        props.isSelected ? "border-accent bg-panel" : "border-line bg-card"
      } ${props.isDropTarget ? "ring-2 ring-accent" : ""} ${
        props.isDragging ? "opacity-60" : ""
      }`}
    >
      <DragHandle
        label={summary}
        disabled={readOnly}
        onStartDrag={props.onStartDrag}
      />
      <BlockRowMain
        block={block}
        summary={summary}
        typeLabel={typeLabel}
        isSelected={props.isSelected}
        isComplete={isBlockPublishComplete(block)}
        buttonRef={props.buttonRef}
        onSelect={props.onSelect}
      />
      <MoveControls
        summary={summary}
        canMoveUp={index > 0}
        canMoveDown={index < props.total - 1}
        readOnly={readOnly}
        onMove={props.onMove}
      />
    </li>
  );
}

interface BlockItemsProps {
  readonly blocks: readonly BlockDraft[];
  readonly selectedBlockId: string | null;
  readonly readOnly: boolean;
  readonly drag: PointerReorderResult;
  readonly registerButton: (
    blockId: string,
    node: HTMLButtonElement | null,
  ) => void;
  readonly onSelect: (blockId: string) => void;
  readonly onMove: (blockId: string, direction: "up" | "down") => void;
  readonly onStartDrag: (index: number, event: ReactPointerEvent) => void;
}

function BlockItems(props: BlockItemsProps): ReactElement {
  const translator = useWebTranslator();
  return (
    <ol
      className="space-y-2"
      aria-label={translator.format("editor.list.title")}
    >
      {props.blocks.map((block, index) => (
        <BlockRow
          key={block.id}
          block={block}
          index={index}
          total={props.blocks.length}
          isSelected={block.id === props.selectedBlockId}
          isDragging={props.drag.dragIndex === index}
          isDropTarget={
            props.drag.dropIndex === index && props.drag.dragIndex !== index
          }
          readOnly={props.readOnly}
          buttonRef={(node) => props.registerButton(block.id, node)}
          onSelect={() => props.onSelect(block.id)}
          onMove={(direction) => props.onMove(block.id, direction)}
          onStartDrag={(event) => props.onStartDrag(index, event)}
        />
      ))}
    </ol>
  );
}

/**
 * Ordered block list supporting selection, pointer drag-and-drop reordering,
 * labeled keyboard Move up / Move down controls, focus recovery and
 * announceable reorder commands (D229, T06.03).
 */
export function BlockList({
  blocks,
  selectedBlockId,
  readOnly,
  focusBlockId,
  focusToken,
  onSelect,
  onMove,
  onReorder,
}: BlockListProps): ReactElement {
  const translator = useWebTranslator();
  const buttonsRef = useRef(new Map<string, HTMLButtonElement>());
  const drag = usePointerReorder({
    readOnly,
    blocksLength: blocks.length,
    onReorder,
  });

  useFocusRecovery(buttonsRef, focusBlockId, focusToken, blocks.length);

  const registerButton = useCallback(
    (blockId: string, node: HTMLButtonElement | null): void => {
      if (node === null) {
        buttonsRef.current.delete(blockId);
      } else {
        buttonsRef.current.set(blockId, node);
      }
    },
    [],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("editor.list.title")}</CardTitle>
        <CardDescription>
          {translator.format("editor.list.dragHint")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {blocks.length === 0 ? (
          <EmptyState
            title={translator.format("editor.list.emptyTitle")}
            description={translator.format("editor.list.emptyDescription")}
          />
        ) : (
          <BlockItems
            blocks={blocks}
            selectedBlockId={selectedBlockId}
            readOnly={readOnly}
            drag={drag}
            registerButton={registerButton}
            onSelect={onSelect}
            onMove={onMove}
            onStartDrag={drag.startDrag}
          />
        )}
      </CardContent>
    </Card>
  );
}
