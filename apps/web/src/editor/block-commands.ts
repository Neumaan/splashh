import {
  blockDraftSchema,
  type BlockDraft,
  type BlockType,
  type BlockVisibility,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

import { createBlockDraft } from "./block-registry";

/**
 * Pure, immutable block-management commands over `PageDocumentV1Draft`
 * (D229, D232, D237, T06.03). Every limit comes from `@saas/config`.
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

export function countPinnedBlocks(document: PageDocumentV1Draft): number {
  return (document.blocks ?? []).filter((block) => block.visibility.pinned)
    .length;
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
  const blocks = document.blocks ?? [];
  if (blocks.length >= limits.blocksPerPage) {
    return { ok: false, document, reason: "block-limit" };
  }
  const block = createBlockDraft(type, options?.id);
  return {
    ok: true,
    blockId: block.id,
    document: {
      ...document,
      blocks: [...blocks, block],
    },
  };
}

export function updateBlockData(
  document: PageDocumentV1Draft,
  blockId: string,
  updater: (block: BlockDraft) => BlockDraft["data"],
): PageDocumentV1Draft {
  const blocks = document.blocks ?? [];
  let changed = false;
  const nextBlocks: BlockDraft[] = [];
  for (const block of blocks) {
    if (block.id !== blockId) {
      nextBlocks.push(block);
      continue;
    }
    const candidate = updater(block);
    const parsed = blockDraftSchema.safeParse({
      ...block,
      data: candidate,
    });
    if (parsed.success) {
      changed = true;
      // Keep the raw draft text (including trailing spaces mid-typing);
      // publish validation trims it when the block is published.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the discriminated union cannot correlate `block.type` with the validated data at this assignment
      nextBlocks.push({ ...block, data: candidate } as BlockDraft);
    } else {
      nextBlocks.push(block);
    }
  }
  return changed ? { ...document, blocks: nextBlocks } : document;
}

export function updateBlockVisibility(
  document: PageDocumentV1Draft,
  blockId: string,
  patch: Partial<BlockVisibility>,
): VisibilityUpdateResult {
  const blocks = document.blocks ?? [];
  const target = blocks.find((block) => block.id === blockId);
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

  if (
    patch.pinned === true &&
    !target.visibility.pinned &&
    countPinnedBlocks(document) >= limits.pinnedBlocks
  ) {
    return { ok: false, document, reason: "pin-limit" };
  }

  const scheduleError = validateBlockSchedule(nextVisibility);
  if (scheduleError !== null) {
    return { ok: false, document, reason: scheduleError };
  }

  return {
    ok: true,
    document: {
      ...document,
      blocks: blocks.map((block) =>
        block.id === blockId ? { ...block, visibility: nextVisibility } : block,
      ),
    },
  };
}

export function reorderBlock(
  document: PageDocumentV1Draft,
  fromIndex: number,
  toIndex: number,
): PageDocumentV1Draft {
  const blocks = document.blocks ?? [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length ||
    fromIndex === toIndex
  ) {
    return document;
  }
  const nextBlocks = [...blocks];
  const [moved] = nextBlocks.splice(fromIndex, 1);
  if (moved === undefined) {
    return document;
  }
  nextBlocks.splice(toIndex, 0, moved);
  return { ...document, blocks: nextBlocks };
}

export function moveBlock(
  document: PageDocumentV1Draft,
  blockId: string,
  direction: "up" | "down",
): PageDocumentV1Draft {
  const blocks = document.blocks ?? [];
  const index = blocks.findIndex((block) => block.id === blockId);
  if (index === -1) {
    return document;
  }
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  return reorderBlock(document, index, targetIndex);
}

export function duplicateBlock(
  document: PageDocumentV1Draft,
  blockId: string,
  newId: string = globalThis.crypto.randomUUID(),
): DuplicateBlockResult {
  const blocks = document.blocks ?? [];
  if (blocks.length >= limits.blocksPerPage) {
    return { ok: false, document, reason: "block-limit" };
  }
  const index = blocks.findIndex((block) => block.id === blockId);
  const source = blocks[index];
  if (index === -1 || source === undefined) {
    return { ok: false, document, reason: "not-found" };
  }
  const copy: BlockDraft = structuredClone(source);
  copy.id = newId;
  copy.visibility = { ...copy.visibility, pinned: false };
  const nextBlocks = [
    ...blocks.slice(0, index + 1),
    copy,
    ...blocks.slice(index + 1),
  ];
  return {
    ok: true,
    blockId: copy.id,
    document: { ...document, blocks: nextBlocks },
  };
}

export function removeBlock(
  document: PageDocumentV1Draft,
  blockId: string,
): PageDocumentV1Draft {
  const blocks = document.blocks ?? [];
  const nextBlocks = blocks.filter((block) => block.id !== blockId);
  return nextBlocks.length === blocks.length
    ? document
    : { ...document, blocks: nextBlocks };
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
