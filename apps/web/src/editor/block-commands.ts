import {
  blockDraftSchema,
  sectionDraftSchema,
  type BlockDraft,
  type BlockType,
  type BlockVisibility,
  type DocumentItemDraft,
  type PageDocumentV1Draft,
  type SectionDraft,
  type SectionNavigation,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { sectionsMax } from "@saas/config/sections";

import { createBlockDraft } from "./block-registry";

/**
 * Pure, immutable block-management commands over `PageDocumentV1Draft`
 * (D229, D232, D237, T06.03, T08.06). Every limit comes from
 * `@saas/config`. The document's top-level items are blocks and section
 * containers; these commands locate blocks wherever they live, keep section
 * children in their saved order, and count every container and child toward
 * the shared node cap when adding or duplicating.
 */

export type AddBlockResult =
  | {
      readonly ok: true;
      readonly document: PageDocumentV1Draft;
      readonly blockId: string;
    }
  | {
      readonly ok: false;
      readonly document: PageDocumentV1Draft;
      readonly reason: "block-limit";
    };

export type DuplicateBlockResult =
  | {
      readonly ok: true;
      readonly document: PageDocumentV1Draft;
      readonly blockId: string;
    }
  | {
      readonly ok: false;
      readonly document: PageDocumentV1Draft;
      readonly reason: "block-limit" | "not-found";
    };

export type VisibilityUpdateResult =
  | {
      readonly ok: true;
      readonly document: PageDocumentV1Draft;
    }
  | {
      readonly ok: false;
      readonly document: PageDocumentV1Draft;
      readonly reason: "pin-limit" | "not-found" | ScheduleValidationError;
    };

export type ScheduleValidationError =
  "invalid-start" | "invalid-end" | "end-before-start";

/** Every node in the document: containers, children and ungrouped blocks. */
export function countDocumentNodes(document: PageDocumentV1Draft): number {
  return (document.blocks ?? []).reduce(
    (total, item) =>
      item.type === "section"
        ? total + 1 + (item.blocks?.length ?? 0)
        : total + 1,
    0,
  );
}

/** The shared top-level pin budget: pinned sections and ungrouped blocks. */
export function countPinnedItems(document: PageDocumentV1Draft): number {
  return (
    (document.blocks ?? []).filter(
      (item) => item.type !== "section" && item.visibility.pinned,
    ).length +
    (document.blocks ?? []).filter(
      (item) => item.type === "section" && item.visibility.pinned,
    ).length
  );
}

/** Backwards-compatible alias for the top-level pinned count. */
export function countPinnedBlocks(document: PageDocumentV1Draft): number {
  return countPinnedItems(document);
}

export function validateBlockSchedule(
  visibility: BlockVisibility,
): ScheduleValidationError | null {
  const startMs =
    visibility.startsAt !== undefined ? Date.parse(visibility.startsAt) : null;
  const endMs =
    visibility.endsAt !== undefined ? Date.parse(visibility.endsAt) : null;

  if (startMs !== null && Number.isNaN(startMs)) {
    return "invalid-start";
  }
  if (endMs !== null && Number.isNaN(endMs)) {
    return "invalid-end";
  }
  if (startMs !== null && endMs !== null && endMs <= startMs) {
    return "end-before-start";
  }
  return null;
}

export function addBlock(
  document: PageDocumentV1Draft,
  type: BlockType,
  options?: { readonly id?: string },
): AddBlockResult {
  if (countDocumentNodes(document) >= limits.blocksPerPage) {
    return { ok: false, document, reason: "block-limit" };
  }
  const block = createBlockDraft(type, options?.id);
  return {
    ok: true,
    blockId: block.id,
    document: {
      ...document,
      blocks: [...(document.blocks ?? []), block],
    },
  };
}

/** Maps every block in the document — ungrouped and section children. */
function mapBlocks(
  document: PageDocumentV1Draft,
  mapper: (block: BlockDraft) => BlockDraft,
): readonly [PageDocumentV1Draft, boolean] {
  const items = document.blocks ?? [];
  const nextItems: DocumentItemDraft[] = [];
  let changed = false;
  const mapBlock = (block: BlockDraft): BlockDraft => {
    const next = mapper(block);
    if (next !== block) {
      changed = true;
    }
    return next;
  };
  for (const item of items) {
    if (item.type === "section") {
      const section: SectionDraft = {
        ...item,
        blocks: (item.blocks ?? []).map(mapBlock),
      };
      nextItems.push(section);
    } else {
      nextItems.push(mapBlock(item));
    }
  }
  return [{ ...document, blocks: nextItems }, changed];
}

function findBlockIn(
  document: PageDocumentV1Draft,
  blockId: string,
): BlockDraft | undefined {
  for (const item of document.blocks ?? []) {
    if (item.type === "section") {
      const found = (item.blocks ?? []).find((child) => child.id === blockId);
      if (found !== undefined) {
        return found;
      }
    } else if (item.id === blockId) {
      return item;
    }
  }
  return undefined;
}

export function updateBlockData(
  document: PageDocumentV1Draft,
  blockId: string,
  updater: (block: BlockDraft) => BlockDraft["data"],
): PageDocumentV1Draft {
  const [next, changed] = mapBlocks(document, (block) => {
    if (block.id !== blockId) {
      return block;
    }
    const candidate = updater(block);
    const parsed = blockDraftSchema.safeParse({
      ...block,
      data: candidate,
    });
    if (parsed.success) {
      // Keep the raw draft text (including trailing spaces mid-typing);
      // publish validation trims it when the block is published.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the discriminated union cannot correlate `block.type` with the validated data at this assignment
      return { ...block, data: candidate } as BlockDraft;
    }
    return block;
  });
  return changed ? next : document;
}

export function updateBlockVisibility(
  document: PageDocumentV1Draft,
  blockId: string,
  patch: Partial<BlockVisibility>,
): VisibilityUpdateResult {
  const target = findBlockIn(document, blockId);
  if (target === undefined) {
    return { ok: false, document, reason: "not-found" };
  }

  const nextVisibility: BlockVisibility = {
    ...target.visibility,
    ...patch,
  };
  if ("startsAt" in patch && patch.startsAt === undefined) {
    delete nextVisibility.startsAt;
  }
  if ("endsAt" in patch && patch.endsAt === undefined) {
    delete nextVisibility.endsAt;
  }

  if (patch.pinned === true) {
    const promoting = !target.visibility.pinned;
    if (promoting && !isInSection(document, blockId)) {
      if (countPinnedItems(document) >= limits.pinnedBlocks) {
        return { ok: false, document, reason: "pin-limit" };
      }
    }
  }

  const scheduleError = validateBlockSchedule(nextVisibility);
  if (scheduleError !== null) {
    return { ok: false, document, reason: scheduleError };
  }

  const [nextDocument] = mapBlocks(document, (block) =>
    block.id === blockId ? { ...block, visibility: nextVisibility } : block,
  );
  return {
    ok: true,
    document: nextDocument,
  };
}

/** True when the block lives inside a section container (no top-level pin). */
function isInSection(document: PageDocumentV1Draft, blockId: string): boolean {
  for (const item of document.blocks ?? []) {
    if (item.type === "section") {
      if ((item.blocks ?? []).some((child) => child.id === blockId)) {
        return true;
      }
    } else if (item.id === blockId) {
      return false;
    }
  }
  return false;
}

/** Moves a top-level item by id among its top-level siblings. */
function moveItem(
  document: PageDocumentV1Draft,
  itemId: string,
  direction: "up" | "down",
): PageDocumentV1Draft {
  const items = document.blocks ?? [];
  const index = items.findIndex((item) => item.id === itemId);
  if (index === -1) {
    return document;
  }
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= items.length) {
    return document;
  }
  const nextItems = [...items];
  const moved = nextItems[index];
  const swapWith = nextItems[targetIndex];
  if (moved === undefined || swapWith === undefined) {
    return document;
  }
  nextItems[index] = swapWith;
  nextItems[targetIndex] = moved;
  return { ...document, blocks: nextItems };
}

export function reorderBlock(
  document: PageDocumentV1Draft,
  fromIndex: number,
  toIndex: number,
): PageDocumentV1Draft {
  const items = document.blocks ?? [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return document;
  }
  const nextItems = [...items];
  const [moved] = nextItems.splice(fromIndex, 1);
  if (moved === undefined) {
    return document;
  }
  nextItems.splice(toIndex, 0, moved);
  return { ...document, blocks: nextItems };
}

export function moveBlock(
  document: PageDocumentV1Draft,
  blockId: string,
  direction: "up" | "down",
): PageDocumentV1Draft {
  return moveItem(document, blockId, direction);
}

export function duplicateBlock(
  document: PageDocumentV1Draft,
  blockId: string,
  newId: string = globalThis.crypto.randomUUID(),
): DuplicateBlockResult {
  if (countDocumentNodes(document) >= limits.blocksPerPage) {
    return { ok: false, document, reason: "block-limit" };
  }
  const source = findBlockIn(document, blockId);
  if (source === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  const copy: BlockDraft = structuredClone(source);
  copy.id = newId;
  copy.visibility = { ...copy.visibility, pinned: false };
  const items = document.blocks ?? [];
  const nextItems: DocumentItemDraft[] = [];
  let inserted = false;
  for (const item of items) {
    if (item.type === "section") {
      const children = item.blocks ?? [];
      const childIndex = children.findIndex((child) => child.id === blockId);
      if (childIndex === -1) {
        nextItems.push(item);
        continue;
      }
      const section: SectionDraft = {
        ...item,
        blocks: [
          ...children.slice(0, childIndex + 1),
          copy,
          ...children.slice(childIndex + 1),
        ],
      };
      nextItems.push(section);
      inserted = true;
      continue;
    }
    nextItems.push(item);
    if (item.id === blockId) {
      nextItems.push(copy);
      inserted = true;
    }
  }
  if (!inserted) {
    return { ok: false, document, reason: "not-found" };
  }
  return {
    ok: true,
    blockId: copy.id,
    document: { ...document, blocks: nextItems },
  };
}

export function removeBlock(
  document: PageDocumentV1Draft,
  blockId: string,
): PageDocumentV1Draft {
  let removed = false;
  const items = document.blocks ?? [];
  const nextItems: DocumentItemDraft[] = [];
  for (const item of items) {
    if (item.type === "section") {
      const children = item.blocks ?? [];
      const nextChildren = children.filter((child) => child.id !== blockId);
      if (nextChildren.length !== children.length) {
        removed = true;
      }
      const section: SectionDraft = { ...item, blocks: nextChildren };
      nextItems.push(section);
      continue;
    }
    if (item.id === blockId) {
      removed = true;
      continue;
    }
    nextItems.push(item);
  }
  return removed ? { ...document, blocks: nextItems } : document;
}

// --- section container commands (T08.06) -------------------------------------

export type SectionResult =
  | {
      readonly ok: true;
      readonly document: PageDocumentV1Draft;
      readonly sectionId: string;
    }
  | {
      readonly ok: false;
      readonly document: PageDocumentV1Draft;
      readonly reason:
        | "section-limit"
        | "block-limit"
        | "not-found"
        | "pin-clear-required"
        | "incompatible-child";
    };

/** The section cap comes from config; the node cap counts the container too. */
export function canAddSection(
  document: PageDocumentV1Draft,
): "section-limit" | "block-limit" | null {
  if (countSections(document) >= sectionsMax) {
    return "section-limit";
  }
  if (countDocumentNodes(document) >= limits.blocksPerPage) {
    return "block-limit";
  }
  return null;
}

export function countSections(document: PageDocumentV1Draft): number {
  return (document.blocks ?? []).filter((item) => item.type === "section")
    .length;
}

/** Creates an empty named section at the end of the document (T08.06). */
export function addSection(
  document: PageDocumentV1Draft,
  name: string,
  options?: { readonly id?: string },
): SectionResult {
  const refusal = canAddSection(document);
  if (refusal !== null) {
    return { ok: false, document, reason: refusal };
  }
  const section: SectionDraft = {
    id: options?.id ?? globalThis.crypto.randomUUID(),
    type: "section",
    name,
    visibility: { hidden: false, pinned: false },
    blocks: [],
  };
  const parsed = sectionDraftSchema.safeParse(section);
  if (!parsed.success) {
    return { ok: false, document, reason: "not-found" };
  }
  return {
    ok: true,
    sectionId: section.id,
    document: { ...document, blocks: [...(document.blocks ?? []), section] },
  };
}

function findSectionIndex(
  document: PageDocumentV1Draft,
  sectionId: string,
): number {
  return (document.blocks ?? []).findIndex(
    (item) => item.type === "section" && item.id === sectionId,
  );
}

/** Locates a section and returns a document with it replaced by `next`,
 * validating the result through the section draft schema (T08.06). */
function replaceSection(
  document: PageDocumentV1Draft,
  sectionId: string,
  next: SectionDraft,
): SectionResult {
  const index = findSectionIndex(document, sectionId);
  if (index === -1) {
    return { ok: false, document, reason: "not-found" };
  }
  const items = document.blocks ?? [];
  const section = items[index];
  if (section?.type !== "section") {
    return { ok: false, document, reason: "not-found" };
  }
  const parsed = sectionDraftSchema.safeParse(next);
  if (!parsed.success) {
    return { ok: false, document, reason: "not-found" };
  }
  const nextItems = [...items];
  nextItems[index] = next;
  return { ok: true, sectionId, document: { ...document, blocks: nextItems } };
}

function findSection(
  document: PageDocumentV1Draft,
  sectionId: string,
): SectionDraft | undefined {
  const item = (document.blocks ?? []).find(
    (entry) => entry.type === "section" && entry.id === sectionId,
  );
  return item !== undefined && item.type === "section" ? item : undefined;
}

/** Renames a section; the trimmed name is bounded by config (T08.06). */
export function renameSection(
  document: PageDocumentV1Draft,
  sectionId: string,
  name: string,
): SectionResult {
  const section = findSection(document, sectionId);
  if (section === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  return replaceSection(document, sectionId, { ...section, name });
}

/** Sets or clears the in-flow navigation opt-in and its label (T08.06). */
export function setSectionNavigation(
  document: PageDocumentV1Draft,
  sectionId: string,
  navigation: SectionNavigation | undefined,
): SectionResult {
  const section = findSection(document, sectionId);
  if (section === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  const next: SectionDraft = { ...section };
  if (navigation === undefined) {
    delete next.navigation;
  } else {
    next.navigation = navigation;
  }
  return replaceSection(document, sectionId, next);
}

// --- section layout commands (T08.04, CUS-04) -------------------------------

import {
  bannerBlockKinds,
  sectionColumnCounts,
  sectionLayoutBlockKinds,
  type SectionLayoutKind,
} from "@saas/config/sections";

export type SectionLayoutResult =
  | {
      readonly ok: true;
      readonly document: PageDocumentV1Draft;
      readonly sectionId: string;
    }
  | {
      readonly ok: false;
      readonly document: PageDocumentV1Draft;
      readonly reason: "not-found" | "incompatible-children" | "columns";
    };

/**
 * True when every present child is one of the layout's accepted kinds, and a
 * banner holds exactly one accepted child (T08.04). Rejection keeps content:
 * the caller never writes the refused document.
 */
export function areChildrenCompatible(
  section: SectionDraft,
  layout: SectionLayoutKind | undefined,
): boolean {
  if (layout === undefined) {
    return true;
  }
  const allowed = sectionLayoutBlockKinds[layout];
  const children = section.blocks ?? [];
  for (const child of children) {
    if (!(allowed as readonly string[]).includes(child.type)) {
      return false;
    }
  }
  if (layout === "banner") {
    return (
      children.length === 1 &&
      (bannerBlockKinds as readonly string[]).includes(children[0]?.type ?? "")
    );
  }
  return true;
}

/** True when one moving child of `blockType` fits the section's layout (T08.04). */
export function isChildCompatible(
  section: SectionDraft,
  blockType: string,
): boolean {
  const layout = section.layout;
  if (layout === undefined) {
    return true;
  }
  const allowed = sectionLayoutBlockKinds[layout] as readonly string[];
  if (!allowed.includes(blockType)) {
    return false;
  }
  if (layout === "banner") {
    return (
      (section.blocks ?? []).length === 0 &&
      (bannerBlockKinds as readonly string[]).includes(blockType)
    );
  }
  return true;
}

/**
 * Sets or clears a section's layout kind and its grid/cards column count
 * (T08.04). An incompatible switch is refused with the document unchanged —
 * rejection, never content loss — and the column slot rides only on grid and
 * cards within the configured bounds.
 */
export function setSectionLayout(
  document: PageDocumentV1Draft,
  sectionId: string,
  layout: SectionLayoutKind | undefined,
  options?: { readonly columns?: number },
): SectionLayoutResult {
  const section = findSection(document, sectionId);
  if (section === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  if (!areChildrenCompatible(section, layout)) {
    return { ok: false, document, reason: "incompatible-children" };
  }
  const next: SectionDraft = { ...section };
  delete next.layout;
  delete next.columns;
  if (layout === undefined) {
    const cleared = replaceSection(document, sectionId, next);
    if (!cleared.ok) {
      return { ok: false, document, reason: "not-found" };
    }
    return cleared;
  }
  next.layout = layout;
  if (layout === "grid" || layout === "cards") {
    const bounds = sectionColumnCounts[layout];
    const columns = options?.columns ?? bounds.default;
    if (
      !Number.isInteger(columns) ||
      columns < bounds.default ||
      columns > bounds.max
    ) {
      return { ok: false, document, reason: "columns" };
    }
    next.columns = columns;
  }
  const replaced = replaceSection(document, sectionId, next);
  if (!replaced.ok) {
    return { ok: false, document, reason: "not-found" };
  }
  return replaced;
}

/**
 * Moves a top-level block into a section. A pinned block must be unpinned
 * first — the contract refuses pinned children, so the caller confirms the
 * pin clear and passes `confirmPinClear` after it (T08.06).
 */
interface MoveValidation {
  readonly moving: BlockDraft | undefined;
  readonly reason: "not-found" | "pin-clear-required" | null;
}

/** Validates the move: the block must exist ungrouped, and a pinned block
 * moves only after the confirmed pin clear (the contract refuses pinned
 * children, T08.06). */
function validateMoveIntoSection(
  document: PageDocumentV1Draft,
  blockId: string,
  confirmPinClear: boolean | undefined,
): MoveValidation {
  const ungrouped = (document.blocks ?? []).filter(
    (item): item is BlockDraft => item.type !== "section",
  );
  const block = ungrouped.find((item) => item.id === blockId);
  if (block === undefined) {
    return { moving: undefined, reason: "not-found" };
  }
  if (block.visibility.pinned && confirmPinClear !== true) {
    return { moving: undefined, reason: "pin-clear-required" };
  }
  const moving: BlockDraft =
    block.visibility.pinned && confirmPinClear === true
      ? { ...block, visibility: { ...block.visibility, pinned: false } }
      : block;
  return { moving, reason: null };
}

export function moveBlockIntoSection(
  document: PageDocumentV1Draft,
  blockId: string,
  sectionId: string,
  options?: { readonly confirmPinClear?: boolean },
): SectionResult {
  const validation = validateMoveIntoSection(
    document,
    blockId,
    options?.confirmPinClear,
  );
  if (validation.reason !== null || validation.moving === undefined) {
    return {
      ok: false,
      document,
      reason: validation.reason ?? "not-found",
    };
  }
  const target = findSection(document, sectionId);
  if (target === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  // T08.04: a non-list section refuses an incompatible child — rejection,
  // never content loss, and the block stays where the creator left it.
  if (!isChildCompatible(target, validation.moving.type)) {
    return { ok: false, document, reason: "incompatible-child" };
  }
  const nextItems = placeBlockInSection(
    document.blocks ?? [],
    blockId,
    sectionId,
    validation.moving,
  );
  return { ok: true, sectionId, document: { ...document, blocks: nextItems } };
}

/** Drops the moving block wherever it sits and appends it into the target
 * section in one pass, whatever their relative order (T08.06). */
function placeBlockInSection(
  items: readonly DocumentItemDraft[],
  blockId: string,
  sectionId: string,
  moving: BlockDraft,
): DocumentItemDraft[] {
  const nextItems: DocumentItemDraft[] = [];
  for (const item of items) {
    if (item.type !== "section" && item.id === blockId) {
      continue;
    }
    if (item.type === "section" && item.id === sectionId) {
      nextItems.push({ ...item, blocks: [...(item.blocks ?? []), moving] });
      continue;
    }
    nextItems.push(item);
  }
  return nextItems;
}

/** Moves a section child back to the top level, after its section (T08.06). */
export function moveSectionChildOut(
  document: PageDocumentV1Draft,
  blockId: string,
): SectionResult {
  const items = [...(document.blocks ?? [])];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (item?.type !== "section") {
      continue;
    }
    const childIndex = (item.blocks ?? []).findIndex(
      (child) => child.id === blockId,
    );
    if (childIndex === -1) {
      continue;
    }
    const child = (item.blocks ?? [])[childIndex];
    if (child === undefined) {
      return { ok: false, document, reason: "not-found" };
    }
    const sectionBlocks = (item.blocks ?? []).filter(
      (_, current) => current !== childIndex,
    );
    items[index] = { ...item, blocks: sectionBlocks };
    items.splice(index + 1, 0, child);
    return {
      ok: true,
      sectionId: item.id,
      document: { ...document, blocks: items },
    };
  }
  return { ok: false, document, reason: "not-found" };
}

/** Moves a section among its top-level siblings (undoable like all edits). */
export function moveSection(
  document: PageDocumentV1Draft,
  sectionId: string,
  direction: "up" | "down",
): SectionResult {
  const index = findSectionIndex(document, sectionId);
  if (index === -1) {
    return { ok: false, document, reason: "not-found" };
  }
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  const items = document.blocks ?? [];
  if (targetIndex < 0 || targetIndex >= items.length) {
    return { ok: false, document, reason: "not-found" };
  }
  const next = reorderBlock(document, index, targetIndex);
  return { ok: true, sectionId, document: next };
}

export type DeleteSectionMode = "keep-blocks" | "delete-with-blocks";

/**
 * Deletes a section. `keep-blocks` lifts the children to the top level at the
 * section's position; `delete-with-blocks` is the separately confirmed
 * destructive delete that removes the children too (T08.06).
 */
export function deleteSection(
  document: PageDocumentV1Draft,
  sectionId: string,
  mode: DeleteSectionMode,
): SectionResult {
  const index = findSectionIndex(document, sectionId);
  if (index === -1) {
    return { ok: false, document, reason: "not-found" };
  }
  const items = [...(document.blocks ?? [])];
  const section = items[index];
  if (section?.type !== "section") {
    return { ok: false, document, reason: "not-found" };
  }
  items.splice(index, 1);
  if (mode === "keep-blocks") {
    items.splice(index, 0, ...(section.blocks ?? []));
  }
  return {
    ok: true,
    sectionId,
    document: { ...document, blocks: items },
  };
}

/** Updates a section's D237 visibility through the shared validators. */
export function updateSectionVisibility(
  document: PageDocumentV1Draft,
  sectionId: string,
  patch: Partial<BlockVisibility>,
): VisibilityUpdateResult {
  const section = findSection(document, sectionId);
  if (section === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  const nextVisibility: BlockVisibility = {
    ...section.visibility,
    ...patch,
  };
  if ("startsAt" in patch && patch.startsAt === undefined) {
    delete nextVisibility.startsAt;
  }
  if ("endsAt" in patch && patch.endsAt === undefined) {
    delete nextVisibility.endsAt;
  }
  if (patch.pinned === true && !section.visibility.pinned) {
    if (countPinnedItems(document) >= limits.pinnedBlocks) {
      return { ok: false, document, reason: "pin-limit" };
    }
  }
  const scheduleError = validateBlockSchedule(nextVisibility);
  if (scheduleError !== null) {
    return { ok: false, document, reason: scheduleError };
  }
  const replaced = replaceSection(document, sectionId, {
    ...section,
    visibility: nextVisibility,
  });
  if (!replaced.ok) {
    return { ok: false, document, reason: "not-found" };
  }
  return { ok: true, document: replaced.document };
}

type ProfileDraft = NonNullable<PageDocumentV1Draft["profile"]>;
type ProfileLinksDraft = NonNullable<ProfileDraft["links"]>;

export function updateProfile(
  document: PageDocumentV1Draft,
  patch: {
    readonly displayName?: string | undefined;
    readonly bio?: string | undefined;
    readonly avatarAssetId?: string | undefined;
    readonly links?: ProfileLinksDraft | undefined;
  },
): PageDocumentV1Draft {
  const nextProfile: ProfileDraft = {
    ...document.profile,
    ...patch,
  };
  if ("bio" in patch && (patch.bio === undefined || patch.bio === "")) {
    delete nextProfile.bio;
  }
  if (
    "displayName" in patch &&
    (patch.displayName === undefined || patch.displayName === "")
  ) {
    delete nextProfile.displayName;
  }
  if (
    "avatarAssetId" in patch &&
    (patch.avatarAssetId === undefined || patch.avatarAssetId === "")
  ) {
    delete nextProfile.avatarAssetId;
  }
  if (
    "links" in patch &&
    (patch.links === undefined || patch.links.length === 0)
  ) {
    delete nextProfile.links;
  }
  return {
    ...document,
    profile: nextProfile,
  };
}
