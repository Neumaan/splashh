import {
  blockAssetIdSchema,
  type BlockDraft,
  type BlockType,
  type BlockVisibility,
  type PageDocumentV1Draft,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

import type { WebTranslator } from "../lib/i18n";
import {
  addBlock,
  addSection,
  deleteSection,
  duplicateBlock,
  moveBlock,
  moveBlockIntoSection,
  moveSection,
  moveSectionChildOut,
  removeBlock,
  renameSection,
  reorderBlock,
  setSectionLayout,
  setSectionNavigation,
  updateBlockData,
  updateBlockVisibility,
  updateProfile,
  type DeleteSectionMode,
  type ScheduleValidationError,
} from "./block-commands";
import {
  sectionNameMaxChars,
  sectionNavLabelMaxChars,
  sectionsMax,
  type SectionLayoutKind,
} from "@saas/config/sections";
import { getBlockRegistryEntry } from "./block-registry";
import type { SocialItemDraft } from "./content-blocks";
import type { PendingInputEntry } from "./working-copy";
import type { UseEditorStateResult } from "./use-editor-state";

/**
 * Pure workspace command handlers shared by the desktop and narrow editor
 * layouts (D229–D232, D237, T06.03): block add/move/reorder/duplicate/remove,
 * field and visibility edits, profile validation and undo/redo with live
 * announcements.
 */

function announceSectionLimit(ctx: CommandContext): void {
  ctx.announce(
    ctx.translator.format("editor.sections.announcedSectionLimitReached", {
      max: sectionsMax,
    }),
  );
}

export function addSectionCommand(
  ctx: CommandContext,
  name: string,
): "invalid-name" | "limit" | null {
  if (ctx.readOnly) return null;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > sectionNameMaxChars) {
    return "invalid-name";
  }
  const result = addSection(ctx.editor.pageState, trimmed);
  if (!result.ok) {
    announceSectionLimit(ctx);
    return "limit";
  }
  ctx.editor.applyPageState(result.document);
  ctx.announce(
    ctx.translator.format("editor.sections.announcedAdded", {
      label: trimmed,
    }),
  );
  return null;
}

export function renameSectionCommand(
  ctx: CommandContext,
  sectionId: string,
  name: string,
): "invalid-name" | "not-found" | null {
  if (ctx.readOnly) return null;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > sectionNameMaxChars) {
    return "invalid-name";
  }
  const result = renameSection(ctx.editor.pageState, sectionId, trimmed);
  if (!result.ok) {
    return "not-found";
  }
  ctx.editor.applyPageState(result.document);
  ctx.announce(
    ctx.translator.format("editor.sections.announcedRenamed", {
      label: trimmed,
    }),
  );
  return null;
}

export function setSectionNavigationCommand(
  ctx: CommandContext,
  sectionId: string,
  enabled: boolean,
  label: string,
): "invalid-label" | "not-found" | null {
  if (ctx.readOnly) return null;
  const trimmed = label.trim();
  if (
    enabled &&
    (trimmed.length === 0 || trimmed.length > sectionNavLabelMaxChars)
  ) {
    return "invalid-label";
  }
  const result = setSectionNavigation(
    ctx.editor.pageState,
    sectionId,
    enabled ? { label: trimmed } : undefined,
  );
  if (!result.ok) {
    return "not-found";
  }
  ctx.editor.applyPageState(result.document);
  const sectionName = sectionNameOf(ctx, sectionId);
  ctx.announce(
    ctx.translator.format(
      enabled
        ? "editor.sections.announcedNavigationOn"
        : "editor.sections.announcedNavigationOff",
      { label: sectionName },
    ),
  );
  return null;
}

/**
 * Sets a section's layout kind and its grid/cards column count (T08.04).
 * An incompatible switch is refused with the document unchanged — rejection,
 * never content loss — and announced as such.
 */
export function setSectionLayoutCommand(
  ctx: CommandContext,
  sectionId: string,
  layout: SectionLayoutKind | undefined,
  columns?: number,
): "incompatible" | "columns" | "not-found" | null {
  if (ctx.readOnly) return null;
  const result = setSectionLayout(
    ctx.editor.pageState,
    sectionId,
    layout,
    columns === undefined ? undefined : { columns },
  );
  if (!result.ok) {
    if (result.reason === "incompatible-children") {
      ctx.announce(
        ctx.translator.format("editor.sections.layoutIncompatible", {
          label: sectionNameOf(ctx, sectionId),
        }),
      );
      return "incompatible";
    }
    if (result.reason === "columns") {
      return "columns";
    }
    return "not-found";
  }
  ctx.editor.applyPageState(result.document);
  const layoutLabel = layout
    ? ctx.translator.format(SECTION_LAYOUT_LABEL_KEYS[layout])
    : ctx.translator.format("editor.sections.layoutValueList");
  ctx.announce(
    ctx.translator.format("editor.sections.announcedLayout", {
      label: sectionNameOf(ctx, sectionId),
      layout: layoutLabel,
    }),
  );
  return null;
}

const SECTION_LAYOUT_LABEL_KEYS = {
  list: "editor.sections.layoutValueList",
  grid: "editor.sections.layoutValueGrid",
  cards: "editor.sections.layoutValueCards",
  carousel: "editor.sections.layoutValueCarousel",
  banner: "editor.sections.layoutValueBanner",
} as const satisfies Record<SectionLayoutKind, string>;

function sectionNameOf(ctx: CommandContext, sectionId: string): string {
  const item = (ctx.editor.pageState.blocks ?? []).find(
    (entry) => entry.type === "section" && entry.id === sectionId,
  );
  return item !== undefined &&
    item.type === "section" &&
    item.name !== undefined
    ? item.name
    : "";
}

export function moveSectionCommand(
  ctx: CommandContext,
  sectionId: string,
  direction: "up" | "down",
): void {
  if (ctx.readOnly) return;
  const result = moveSection(ctx.editor.pageState, sectionId, direction);
  if (!result.ok) return;
  ctx.editor.applyPageState(result.document);
  ctx.announce(
    ctx.translator.format(
      direction === "up"
        ? "editor.sections.announcedMovedUp"
        : "editor.sections.announcedMovedDown",
      { label: sectionNameOf(ctx, sectionId) },
    ),
  );
}

export function moveBlockIntoSectionCommand(
  ctx: CommandContext,
  blockId: string,
  sectionId: string,
  confirmPinClear: boolean,
): "pin-clear-required" | "incompatible-child" | "not-found" | "limit" | null {
  if (ctx.readOnly) return null;
  const result = moveBlockIntoSection(
    ctx.editor.pageState,
    blockId,
    sectionId,
    {
      confirmPinClear,
    },
  );
  if (!result.ok) {
    if (result.reason === "section-limit" || result.reason === "block-limit") {
      announceSectionLimit(ctx);
      return "limit";
    }
    if (result.reason === "incompatible-child") {
      ctx.announce(
        ctx.translator.format("editor.sections.moveInIncompatible", {
          section: sectionNameOf(ctx, sectionId),
        }),
      );
      return "incompatible-child";
    }
    return result.reason;
  }
  ctx.editor.applyPageState(result.document);
  const blockLabel = blockSummaryOf(ctx, blockId);
  ctx.announce(
    ctx.translator.format("editor.sections.announcedMovedIn", {
      label: blockLabel,
      section: sectionNameOf(ctx, sectionId),
    }),
  );
  return null;
}

export function moveSectionChildOutCommand(
  ctx: CommandContext,
  blockId: string,
): "not-found" | null {
  if (ctx.readOnly) return null;
  const sectionName = sectionOfChild(ctx, blockId);
  const result = moveSectionChildOut(ctx.editor.pageState, blockId);
  if (!result.ok) {
    return "not-found";
  }
  ctx.editor.applyPageState(result.document);
  ctx.announce(
    ctx.translator.format("editor.sections.announcedMovedOut", {
      label: blockSummaryOf(ctx, blockId),
      section: sectionName,
    }),
  );
  return null;
}

function sectionOfChild(ctx: CommandContext, blockId: string): string {
  for (const item of ctx.editor.pageState.blocks ?? []) {
    if (item.type === "section") {
      if ((item.blocks ?? []).some((child) => child.id === blockId)) {
        return item.name ?? "";
      }
    }
  }
  return "";
}

function blockSummaryOf(ctx: CommandContext, blockId: string): string {
  const block = findBlock(ctx.editor.pageState, blockId);
  if (block === undefined) {
    return "";
  }
  return labelFor(ctx, blockTypeOf(block));
}

export function deleteSectionCommand(
  ctx: CommandContext,
  sectionId: string,
  mode: DeleteSectionMode,
): void {
  if (ctx.readOnly) return;
  const label = sectionNameOf(ctx, sectionId);
  const result = deleteSection(ctx.editor.pageState, sectionId, mode);
  if (!result.ok) return;
  ctx.editor.applyPageState(result.document);
  ctx.announce(
    ctx.translator.format(
      mode === "keep-blocks"
        ? "editor.sections.announcedKeptBlocks"
        : "editor.sections.announcedDeletedBlocks",
      { label },
    ),
  );
}

export type VisibilityError = "pin-limit" | ScheduleValidationError | null;

export const PROFILE_BLOCK_ID = "profile";

export interface CommandContext {
  readonly editor: UseEditorStateResult<PageDocumentV1Draft>;
  readonly readOnly: boolean;
  readonly translator: WebTranslator;
  readonly announce: (message: string) => void;
  readonly selectBlock: (blockId: string | null) => void;
  readonly focusBlock: (blockId: string | null) => void;
  readonly setVisibilityError: (error: VisibilityError) => void;
}

function labelFor(ctx: CommandContext, type: BlockType): string {
  return ctx.translator.format(getBlockRegistryEntry(type).labelKey);
}

function blockTypeOf(block: BlockDraft): BlockType {
  return block.type;
}

function findBlock(
  document: PageDocumentV1Draft,
  blockId: string,
): BlockDraft | undefined {
  for (const item of document.blocks ?? []) {
    if (item.type === "section") {
      const found = (item.blocks ?? []).find((block) => block.id === blockId);
      if (found !== undefined) {
        return found;
      }
    } else if (item.id === blockId) {
      return item;
    }
  }
  return undefined;
}

function announceLimit(ctx: CommandContext): void {
  ctx.announce(
    ctx.translator.format("editor.list.announcedLimitReached", {
      max: limits.blocksPerPage,
    }),
  );
}

export function addBlockCommand(ctx: CommandContext, type: BlockType): void {
  if (ctx.readOnly) return;
  const result = addBlock(ctx.editor.pageState, type);
  if (!result.ok) {
    announceLimit(ctx);
    return;
  }
  ctx.editor.applyPageState(result.document);
  ctx.selectBlock(result.blockId);
  ctx.focusBlock(result.blockId);
  ctx.setVisibilityError(null);
  ctx.announce(
    ctx.translator.format("editor.list.announcedAdded", {
      label: labelFor(ctx, type),
    }),
  );
}

export function moveBlockCommand(
  ctx: CommandContext,
  blockId: string,
  direction: "up" | "down",
): void {
  if (ctx.readOnly) return;
  const blocks = ctx.editor.pageState.blocks ?? [];
  const fromIndex = blocks.findIndex((block) => block.id === blockId);
  const target = blocks[fromIndex];
  if (fromIndex === -1 || target === undefined || target.type === "section") {
    return;
  }
  const next = moveBlock(ctx.editor.pageState, blockId, direction);
  if (next === ctx.editor.pageState) return;
  ctx.editor.applyPageState(next);
  const toIndex = direction === "up" ? fromIndex - 1 : fromIndex + 1;
  ctx.focusBlock(blockId);
  ctx.announce(
    ctx.translator.format("editor.list.announcedMoved", {
      label: labelFor(ctx, blockTypeOf(target)),
      position: toIndex + 1,
      total: blocks.length,
    }),
  );
}

export function reorderBlockCommand(
  ctx: CommandContext,
  fromIndex: number,
  toIndex: number,
): void {
  if (ctx.readOnly) return;
  const blocks = ctx.editor.pageState.blocks ?? [];
  const target = blocks[fromIndex];
  if (target === undefined || target.type === "section") return;
  const next = reorderBlock(ctx.editor.pageState, fromIndex, toIndex);
  if (next === ctx.editor.pageState) return;
  ctx.editor.applyPageState(next);
  ctx.focusBlock(target.id);
  ctx.announce(
    ctx.translator.format("editor.list.announcedMoved", {
      label: labelFor(ctx, blockTypeOf(target)),
      position: toIndex + 1,
      total: blocks.length,
    }),
  );
}

export function updateBlockDataCommand(
  ctx: CommandContext,
  blockId: string,
  target: string,
  nextData: BlockDraft["data"],
): void {
  if (ctx.readOnly) return;
  const next = updateBlockData(ctx.editor.pageState, blockId, () => nextData);
  if (next !== ctx.editor.pageState) {
    ctx.editor.applyTyping(target, next);
  }
}

export function updateVisibilityCommand(
  ctx: CommandContext,
  blockId: string,
  patch: Partial<BlockVisibility>,
): VisibilityError {
  if (ctx.readOnly) return null;
  const target = findBlock(ctx.editor.pageState, blockId);
  const result = updateBlockVisibility(ctx.editor.pageState, blockId, patch);
  if (!result.ok) {
    const reason = result.reason === "not-found" ? null : result.reason;
    ctx.setVisibilityError(reason);
    return reason;
  }
  ctx.setVisibilityError(null);
  ctx.editor.applyPageState(result.document);
  if (target !== undefined) {
    announceVisibility(ctx, target, patch);
  }
  return null;
}

function announceVisibility(
  ctx: CommandContext,
  target: BlockDraft,
  patch: Partial<BlockVisibility>,
): void {
  const label = labelFor(ctx, blockTypeOf(target));
  if (patch.hidden !== undefined) {
    ctx.announce(
      ctx.translator.format(
        patch.hidden
          ? "editor.list.announcedHidden"
          : "editor.list.announcedShown",
        { label },
      ),
    );
    return;
  }
  if (patch.pinned !== undefined) {
    ctx.announce(
      ctx.translator.format(
        patch.pinned
          ? "editor.list.announcedPinned"
          : "editor.list.announcedUnpinned",
        { label },
      ),
    );
  }
}

export function duplicateBlockCommand(
  ctx: CommandContext,
  blockId: string,
): void {
  if (ctx.readOnly) return;
  const source = findBlock(ctx.editor.pageState, blockId);
  const result = duplicateBlock(ctx.editor.pageState, blockId);
  if (!result.ok) {
    if (result.reason === "block-limit") announceLimit(ctx);
    return;
  }
  ctx.editor.applyPageState(result.document);
  ctx.selectBlock(result.blockId);
  ctx.focusBlock(result.blockId);
  if (source !== undefined) {
    ctx.announce(
      ctx.translator.format("editor.list.announcedDuplicated", {
        label: labelFor(ctx, blockTypeOf(source)),
      }),
    );
  }
}

export function removeBlockCommand(ctx: CommandContext, blockId: string): void {
  if (ctx.readOnly) return;
  const source = findBlock(ctx.editor.pageState, blockId);
  const next = removeBlock(ctx.editor.pageState, blockId);
  if (next === ctx.editor.pageState) return;
  ctx.editor.applyPageState(next);
  const nextSelected = next.blocks?.[0]?.id ?? null;
  ctx.selectBlock(nextSelected);
  ctx.focusBlock(nextSelected);
  ctx.setVisibilityError(null);
  if (source !== undefined) {
    ctx.announce(
      ctx.translator.format("editor.list.announcedRemoved", {
        label: labelFor(ctx, blockTypeOf(source)),
      }),
    );
  }
}

export function undoCommand(ctx: CommandContext): void {
  if (ctx.readOnly || !ctx.editor.canUndo) return;
  ctx.editor.undo();
  ctx.announce(ctx.translator.format("editor.list.announcedUndo"));
}

export function redoCommand(ctx: CommandContext): void {
  if (ctx.readOnly || !ctx.editor.canRedo) return;
  ctx.editor.redo();
  ctx.announce(ctx.translator.format("editor.list.announcedRedo"));
}

export type ProfileField = "displayName" | "bio" | "avatarAssetId";

function profilePendingEntry(
  field: Exclude<ProfileField, "avatarAssetId">,
  raw: string,
  translator: WebTranslator,
): PendingInputEntry {
  const max =
    field === "displayName" ? limits.content.displayName : limits.text.bio;
  return {
    blockId: PROFILE_BLOCK_ID,
    field,
    value: raw,
    error: translator.format(
      field === "displayName"
        ? "editor.profile.displayNameMaxError"
        : "editor.profile.bioMaxError",
      { max },
    ),
  };
}

function profileValueFor(
  field: Exclude<ProfileField, "avatarAssetId">,
  raw: string,
): string | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  const max =
    field === "displayName" ? limits.content.displayName : limits.text.bio;
  if (trimmed.length > max) return undefined;
  return raw;
}

function changeProfileAvatar(ctx: CommandContext, raw: string): void {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    ctx.editor.applyTyping(
      "profile:avatarAssetId",
      updateProfile(ctx.editor.pageState, { avatarAssetId: undefined }),
    );
    ctx.editor.clearPendingInput(PROFILE_BLOCK_ID, "avatarAssetId");
    return;
  }
  if (!blockAssetIdSchema.safeParse(trimmed).success) {
    ctx.editor.stagePendingInput({
      blockId: PROFILE_BLOCK_ID,
      field: "avatarAssetId",
      value: raw,
    });
    return;
  }
  ctx.editor.applyTyping(
    "profile:avatarAssetId",
    updateProfile(ctx.editor.pageState, { avatarAssetId: trimmed }),
  );
  ctx.editor.clearPendingInput(PROFILE_BLOCK_ID, "avatarAssetId");
}

export function changeProfileField(
  ctx: CommandContext,
  field: ProfileField,
  raw: string,
): void {
  if (ctx.readOnly) return;
  if (field === "avatarAssetId") {
    changeProfileAvatar(ctx, raw);
    return;
  }
  const max =
    field === "displayName" ? limits.content.displayName : limits.text.bio;
  if (raw.trim().length > max) {
    ctx.editor.stagePendingInput(
      profilePendingEntry(field, raw, ctx.translator),
    );
    return;
  }
  const value = profileValueFor(field, raw);
  const next =
    field === "displayName"
      ? updateProfile(ctx.editor.pageState, { displayName: value })
      : updateProfile(ctx.editor.pageState, { bio: value });
  ctx.editor.applyTyping(`profile:${field}`, next);
  ctx.editor.clearPendingInput(PROFILE_BLOCK_ID, field);
}

function profileLinks(ctx: CommandContext): readonly SocialItemDraft[] {
  return ctx.editor.pageState.profile?.links ?? [];
}

function clearProfileLinkPending(ctx: CommandContext): void {
  for (const entry of ctx.editor.pending) {
    if (
      entry.blockId === PROFILE_BLOCK_ID &&
      entry.field.startsWith("links.")
    ) {
      ctx.editor.clearPendingInput(PROFILE_BLOCK_ID, entry.field);
    }
  }
}

export function replaceProfileLink(
  ctx: CommandContext,
  index: number,
  nextItem: SocialItemDraft,
  target: string,
): void {
  if (ctx.readOnly) return;
  const links = profileLinks(ctx);
  if (links[index] === undefined) return;
  const nextLinks = links.map((item, current) =>
    current === index ? nextItem : item,
  );
  ctx.editor.applyTyping(
    `profile:${target}`,
    updateProfile(ctx.editor.pageState, { links: nextLinks }),
  );
}

export function addProfileLink(ctx: CommandContext, target: string): void {
  if (ctx.readOnly) return;
  const links = profileLinks(ctx);
  if (links.length >= limits.content.linksPerPlacement) return;
  clearProfileLinkPending(ctx);
  const nextLinks: SocialItemDraft[] = [...links, { network: "website" }];
  ctx.editor.applyTyping(
    `profile:${target}`,
    updateProfile(ctx.editor.pageState, { links: nextLinks }),
  );
}

export function moveProfileLink(
  ctx: CommandContext,
  from: number,
  to: number,
  target: string,
): void {
  if (ctx.readOnly) return;
  const links = profileLinks(ctx);
  const source = links[from];
  const destination = links[to];
  if (source === undefined || destination === undefined) return;
  const nextLinks = [...links];
  nextLinks[from] = destination;
  nextLinks[to] = source;
  clearProfileLinkPending(ctx);
  ctx.editor.applyTyping(
    `profile:${target}`,
    updateProfile(ctx.editor.pageState, { links: nextLinks }),
  );
}

export function removeProfileLink(
  ctx: CommandContext,
  index: number,
  target: string,
): void {
  if (ctx.readOnly) return;
  const links = profileLinks(ctx);
  if (links[index] === undefined) return;
  clearProfileLinkPending(ctx);
  const nextLinks = links.filter((_, current) => current !== index);
  ctx.editor.applyTyping(
    `profile:${target}`,
    updateProfile(ctx.editor.pageState, { links: nextLinks }),
  );
}
