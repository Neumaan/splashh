import {
  blockDraftSchema,
  type BlockDraft,
  type BlockType,
  type BlockVisibility,
  type DocumentItemDraft,
  type PageDocumentV1Draft,
  type SectionDraft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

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

export function findBlock(
  document: PageDocumentV1Draft,
  blockId: string,
): BlockDraft | undefined {
  return findBlockIn(document, blockId);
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

export function sectionItems(
  document: PageDocumentV1Draft,
): readonly SectionDraft[] {
  return (document.blocks ?? []).filter(
    (item): item is SectionDraft => item.type === "section",
  );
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
