import {
  blockPublishSchema,
  sectionPublishSchema,
  type BlockPublish,
  type DocumentItemDraft,
  type DocumentItemPublish,
  type SectionPublish,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

/**
 * The D237 visibility rules (T06.10) plus the T08.06 section containers:
 * manual-hide and one-off window filtering, the stable pinned partition over
 * the shared top-level budget (sections and ungrouped blocks), joint
 * ancestor-and-child visibility, and the cache-transition bounds that include
 * section boundaries. Spec 7 bounds public HTML caching by the next
 * visibility transition.
 */

/** A block in either shape the hosts may hold (draft or publish-complete). */
export type RenderableBlock = DocumentItemDraft | DocumentItemPublish;

/** One top-level document item: a block or a section container (T08.06). */
export type RenderableItem = BlockPublish | SectionPublish;

/** Any item shape a host may hold before completeness filtering. */
export type RenderableItemInput = DocumentItemDraft | DocumentItemPublish;

/**
 * A published snapshot item list the public host evaluates for visibility.
 * Draft documents are deliberately not accepted: draft edits never schedule
 * public work (D237).
 */
export interface VisibilityDocument {
  readonly blocks: readonly RenderableItem[];
}

/**
 * Filters draft items down to publish-complete ones: preview renders
 * validated content only (D231/D232), so an incomplete block is skipped and
 * an unfinished section (missing name, or with no publish-complete child) is
 * skipped, never guessed at. Publish items pass through unchanged.
 */
export function renderableItems(
  blocks: readonly RenderableItemInput[] | undefined,
): readonly RenderableItem[] {
  if (blocks === undefined) {
    return [];
  }
  const complete: RenderableItem[] = [];
  for (const item of blocks) {
    if (item.type !== "section") {
      const parsed = blockPublishSchema.safeParse(item);
      if (parsed.success) {
        complete.push(parsed.data);
      }
      continue;
    }
    const children = item.blocks ?? [];
    const completeChildren = children
      .map((child) => blockPublishSchema.safeParse(child))
      .filter((parsed) => parsed.success)
      .map((parsed) => parsed.data);
    const candidate = { ...item, blocks: completeChildren };
    const parsed = sectionPublishSchema.safeParse(candidate);
    if (parsed.success) {
      complete.push(parsed.data);
    }
  }
  return complete;
}

/**
 * Backwards-compatible seam: the publish-complete blocks of a flat item list
 * (T06.04). Section containers are not flat blocks and are skipped; section
 * hosts use `renderableItems`.
 */
export function renderableBlocks(
  blocks:
    readonly RenderableBlock[] | readonly RenderableItemInput[] | undefined,
): readonly BlockPublish[] {
  if (blocks === undefined) {
    return [];
  }
  const complete: BlockPublish[] = [];
  for (const block of blocks) {
    const parsed = blockPublishSchema.safeParse(block);
    if (parsed.success) {
      complete.push(parsed.data);
    }
  }
  return complete;
}

function instantOf(now: Date | string): number {
  return now instanceof Date ? now.getTime() : Date.parse(now);
}

function windowInstant(value: string): number {
  return Date.parse(value);
}

/**
 * A start is inclusive and an end is exclusive (D237); either may be omitted.
 */
function isWithinWindow(visibility: BlockVisibility, instant: number): boolean {
  const started =
    visibility.startsAt === undefined ||
    instant >= windowInstant(visibility.startsAt);
  const notEnded =
    visibility.endsAt === undefined ||
    instant < windowInstant(visibility.endsAt);
  return started && notEnded;
}

type BlockVisibility = BlockPublish["visibility"];

function isItemVisible(visibility: BlockVisibility, instant: number): boolean {
  if (visibility.hidden) {
    return false;
  }
  return isWithinWindow(visibility, instant);
}

/**
 * The visible top-level items at `now` under joint ancestor-and-child
 * visibility (T08.06): a hidden or out-of-window section hides its whole
 * group; a hidden child is dropped inside a visible section; a section left
 * with no visible child is dropped; and the first
 * `limits.pinnedBlocks` visible pinned items — sections and ungrouped blocks
 * sharing one budget — are stably promoted to the front while the tail keeps
 * its saved order (D237). A child is never promoted: pins are a top-level
 * budget the contract enforces by refusing pinned children. The saved
 * document is never mutated.
 */
export function visibleTopLevelItems(
  items: readonly RenderableItem[],
  now: Date | string,
): readonly RenderableItem[] {
  const instant = instantOf(now);
  const visible: RenderableItem[] = [];
  for (const item of items) {
    if (!isItemVisible(item.visibility, instant)) {
      continue;
    }
    if (item.type !== "section") {
      visible.push(item);
      continue;
    }
    const children = item.blocks.filter((child) =>
      isItemVisible(child.visibility, instant),
    );
    if (children.length === 0) {
      continue;
    }
    visible.push({ ...item, blocks: children });
  }
  const pinned = visible
    .filter((item) => item.visibility.pinned)
    .slice(0, limits.pinnedBlocks);
  const promoted = new Set(pinned.map((item) => item.id));
  const tail = visible.filter((item) => !promoted.has(item.id));
  return [...pinned, ...tail];
}

/**
 * The visible blocks at `now`: hidden and out-of-window blocks are removed
 * first, then the first `limits.pinnedBlocks` visible pinned blocks are
 * stably promoted to the front and the tail keeps its saved order (D237).
 */
export function visibleBlocks(
  blocks: readonly BlockPublish[],
  now: Date | string,
): readonly BlockPublish[] {
  const instant = instantOf(now);
  const visible = blocks.filter((block) =>
    isItemVisible(block.visibility, instant),
  );
  const pinned = visible
    .filter((block) => block.visibility.pinned)
    .slice(0, limits.pinnedBlocks);
  const promoted = new Set(pinned.map((block) => block.id));
  const tail = visible.filter((block) => !promoted.has(block.id));
  return [...pinned, ...tail];
}

function transitionBoundary(
  value: string | undefined,
  nowMs: number,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const boundary = Date.parse(value);
  if (!Number.isFinite(boundary) || !(boundary > nowMs)) {
    return undefined;
  }
  return boundary;
}

function boundariesOf(
  visibility: BlockVisibility,
  nowMs: number,
): readonly number[] {
  const boundaries: number[] = [];
  for (const value of [visibility.startsAt, visibility.endsAt]) {
    const boundary = transitionBoundary(value, nowMs);
    if (boundary !== undefined) {
      boundaries.push(boundary);
    }
  }
  return boundaries;
}

function isVisibilityDocument(
  input: VisibilityDocument | readonly RenderableItem[],
): input is VisibilityDocument {
  return !Array.isArray(input);
}

/**
 * The earliest schedule boundary strictly after `now`, as a canonical UTC ISO
 * instant, or `null` when no boundary remains (D237). Manual hide wins, so a
 * hidden block never contributes a transition, and a hidden section hides its
 * children's transitions too (T08.06); boundaries equal to `now` have already
 * taken effect. Spec 8 page publication time is not a block schedule boundary.
 *
 * Spec 7's public host bounds its HTML cache lifetime by this instant so
 * cached HTML expires by the next visibility transition.
 */
export function nextVisibilityTransition(
  input: VisibilityDocument | readonly RenderableItem[],
  now: Date | string,
): string | null {
  const items = isVisibilityDocument(input) ? input.blocks : input;
  const nowMs = instantOf(now);
  let earliest = Number.POSITIVE_INFINITY;
  for (const item of items) {
    if (item.type === "section") {
      earliest = earliestSectionBoundary(item, nowMs, earliest);
      continue;
    }
    if (item.visibility.hidden) {
      continue;
    }
    earliest = earliestBoundary(item.visibility, nowMs, earliest);
  }
  return Number.isFinite(earliest) ? new Date(earliest).toISOString() : null;
}

function earliestBoundary(
  visibility: BlockVisibility,
  nowMs: number,
  earliest: number,
): number {
  let result = earliest;
  for (const boundary of boundariesOf(visibility, nowMs)) {
    if (boundary < result) {
      result = boundary;
    }
  }
  return result;
}

function earliestSectionBoundary(
  section: SectionPublish,
  nowMs: number,
  earliest: number,
): number {
  if (section.visibility.hidden) {
    return earliest;
  }
  let result = earliestBoundary(section.visibility, nowMs, earliest);
  for (const child of section.blocks) {
    if (child.visibility.hidden) {
      continue;
    }
    result = earliestBoundary(child.visibility, nowMs, result);
  }
  return result;
}
